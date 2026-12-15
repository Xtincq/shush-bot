
import { randomUUID } from 'node:crypto';
import { spendOrbs } from './orbsService.js';
import { logger } from '../utils/logger.js';

const SHOP_ORDER_PREFIX = (guildId) =>
    `guild:${guildId}:shop:purchase:`;

export const SHOP_ITEMS = [
    { id: 'pic_perms', name: 'pic perms', price: 100 },
    { id: 'custom_role', name: 'custom role', price: 350 },
    { id: 'decor', name: 'decor', price: 700 },
    { id: 'bundle', name: 'bundle', price: 1000 },
    { id: 'robux_1000', name: '1000 robux', price: 1200 },
    { id: 'nitro_10', name: '$10 nitro', price: 1500 },
    { id: 'gift_card_10', name: '$10 gift card', price: 1800 },
    { id: 'gift_card_20', name: '$20 gift card', price: 3000 },
    { id: 'gift_card_30', name: '$30 gift card', price: 4500 },
];

function getOrderKey(guildId, purchaseId) {
    return `${SHOP_ORDER_PREFIX(guildId)}${purchaseId}`;
}

function unwrapData(data) {
    if (
        data &&
        typeof data === 'object' &&
        data.ok !== undefined &&
        data.value !== undefined
    ) {
        return unwrapData(data.value);
    }

    return data;
}

function requirePersistentDatabase(client) {
    if (
        !client?.db ||
        typeof client.db.get !== 'function' ||
        typeof client.db.set !== 'function' ||
        typeof client.db.isAvailable !== 'function' ||
        !client.db.isAvailable()
    ) {
        throw new Error(
            'The shop is temporarily unavailable because persistent PostgreSQL storage is not connected.'
        );
    }
}

export function getShopCatalog() {
    return SHOP_ITEMS.map((item) => ({ ...item }));
}

export function getShopItem(itemId) {
    return SHOP_ITEMS.find((item) => item.id === itemId) ?? null;
}

/**
 * Creates an order and deducts its price.
 *
 * The initial processing record is saved before Orbs are deducted.
 * This ensures there is always a persistent record to investigate
 * if the bot stops during a purchase.
 */
export async function createShopPurchase(
    client,
    guildId,
    userId,
    itemId,
    username = null
) {
    requirePersistentDatabase(client);

    if (!guildId || !userId) {
        throw new Error('A server and user are required to make a purchase.');
    }

    const item = getShopItem(itemId);

    if (!item) {
        throw new Error('That shop item does not exist.');
    }

    const purchaseId = randomUUID();
    const now = Date.now();
    const key = getOrderKey(guildId, purchaseId);

    const order = {
        id: purchaseId,
        guildId,
        userId,
        username,
        itemId: item.id,
        itemName: item.name,
        price: item.price,
        status: 'processing',
        createdAt: now,
        updatedAt: now,
        fulfilledAt: null,
        fulfilledBy: null,
    };

    // Save the order before deducting currency.
    const initialSave = await client.db.set(key, order);

    if (initialSave === false) {
        throw new Error('Could not save your purchase record. No Orbs were deducted.');
    }

    let spendingResult;

    try {
        spendingResult = await spendOrbs(
            client,
            guildId,
            userId,
            item.price
        );
    } catch (error) {
        // The order remains available for staff to investigate.
        try {
            await client.db.set(key, {
                ...order,
                status: 'failed',
                failureReason: error.message,
                updatedAt: Date.now(),
            });
        } catch (updateError) {
            logger.error(
                `Could not mark failed shop order ${purchaseId}:`,
                updateError
            );
        }

        throw error;
    }

    if (!spendingResult.success) {
        try {
            await client.db.delete(key);
        } catch (error) {
            logger.error(
                `Could not remove unpaid shop order ${purchaseId}:`,
                error
            );

            try {
                await client.db.set(key, {
                    ...order,
                    status: 'failed',
                    failureReason: 'Insufficient balance',
                    updatedAt: Date.now(),
                });
            } catch (updateError) {
                logger.error(
                    `Could not update unpaid shop order ${purchaseId}:`,
                    updateError
                );
            }
        }

        return {
            success: false,
            reason: 'insufficient_balance',
            balance: spendingResult.balance,
            required: item.price,
        };
    }

    const pendingOrder = {
        ...order,
        status: 'pending',
        updatedAt: Date.now(),
    };

    try {
        const updateResult = await client.db.set(key, pendingOrder);

        if (updateResult === false) {
            throw new Error('Order status update returned false.');
        }
    } catch (error) {
        // The original processing record still exists.
        // The Orbs have been deducted, so this order must be reviewed.
        logger.error(
            `Shop order ${purchaseId} was paid but could not be marked pending:`,
            error
        );

        return {
            success: true,
            status: 'processing',
            order: pendingOrder,
            balance: spendingResult.balance,
            needsReview: true,
        };
    }

    return {
        success: true,
        status: 'pending',
        order: pendingOrder,
        balance: spendingResult.balance,
        needsReview: false,
    };
}

export async function getShopPurchase(client, guildId, purchaseId) {
    requirePersistentDatabase(client);

    const key = getOrderKey(guildId, purchaseId);
    const result = await client.db.get(key, null);

    return unwrapData(result);
}

export async function getShopPurchases(client, guildId, filters = {}) {
    requirePersistentDatabase(client);

    const prefix = SHOP_ORDER_PREFIX(guildId);
    const keys = await client.db.list(prefix);

    if (!Array.isArray(keys)) {
        return [];
    }

    const orders = [];

    for (const key of keys) {
        if (!key.startsWith(prefix)) {
            continue;
        }

        const rawOrder = await client.db.get(key, null);
        const order = unwrapData(rawOrder);

        if (!order) {
            continue;
        }

        if (filters.userId && order.userId !== filters.userId) {
            continue;
        }

        if (filters.status && order.status !== filters.status) {
            continue;
        }

        orders.push(order);
    }

    return orders.sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateShopPurchase(client, guildId, purchaseId, updates) {
    requirePersistentDatabase(client);

    const key = getOrderKey(guildId, purchaseId);
    const existing = unwrapData(await client.db.get(key, null));

    if (!existing) {
        throw new Error('Shop purchase not found.');
    }

    const updated = {
        ...existing,
        ...updates,
        id: existing.id,
        guildId: existing.guildId,
        userId: existing.userId,
        itemId: existing.itemId,
        itemName: existing.itemName,
        price: existing.price,
        updatedAt: Date.now(),
    };

    const result = await client.db.set(key, updated);

    if (result === false) {
        throw new Error('Could not update the shop purchase.');
    }

    return updated;
}
