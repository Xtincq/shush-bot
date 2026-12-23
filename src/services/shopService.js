
import { randomUUID } from 'node:crypto';
import { purchaseOrbsWithOrder } from './orbsService.js';

const SHOP_ORDER_PREFIX = (guildId) =>
    `guild:${guildId}:shop:purchase:`;

const BOOSTER_DISCOUNT = 0.05;

export const SHOP_ITEMS = [
    { id: 'pic_perms', name: 'pic perms', price: 250 },
    { id: 'custom_role', name: 'custom role', price: 500 },
    { id: 'decor', name: 'decor', price: 1000 },
    { id: 'bundle', name: 'bundle', price: 3000 },
    { id: 'robux_1000', name: '1000 robux', price: 2700 },
    { id: 'nitro_10', name: '$10 nitro', price: 5000 },
    { id: 'gift_card_10', name: '$10 gift card', price: 7000 },
    { id: 'gift_card_20', name: '$20 gift card', price: 8000 },
    { id: 'gift_card_30', name: '$30 gift card', price: 10000 },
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
        typeof client.db.list !== 'function' ||
        typeof client.db.isAvailable !== 'function' ||
        !client.db.isAvailable()
    ) {
        throw new Error(
            'The shop is temporarily unavailable because persistent PostgreSQL storage is not connected.'
        );
    }
}

export async function isServerBooster(client, guildId, userId) {
    const guild =
        client.guilds.cache.get(guildId) ||
        await client.guilds.fetch(guildId);

    const member = await guild.members.fetch(userId);

    return Boolean(member.premiumSince);
}

export function getShopPrice(item, isBooster = false) {
    if (!item) return 0;

    if (!isBooster) {
        return item.price;
    }

    return Math.floor(item.price * (1 - BOOSTER_DISCOUNT));
}

export function getShopCatalog(isBooster = false) {
    return SHOP_ITEMS.map((item) => ({
        ...item,
        originalPrice: item.price,
        price: getShopPrice(item, isBooster),
    }));
}

export function getShopItem(itemId) {
    return SHOP_ITEMS.find((item) => item.id === itemId) ?? null;
}

export async function createShopPurchase(
    client,
    guildId,
    userId,
    itemId,
    username = null,
    idempotencyKey = null
) {
    requirePersistentDatabase(client);

    if (!guildId || !userId) {
        throw new Error(
            'A server and user are required to make a purchase.'
        );
    }

    const item = getShopItem(itemId);

    if (!item) {
        throw new Error('That shop item does not exist.');
    }

    if (
        idempotencyKey !== null &&
        (
            typeof idempotencyKey !== 'string' ||
            !/^\d{17,20}$/.test(idempotencyKey)
        )
    ) {
        throw new Error('Invalid purchase confirmation ID.');
    }

    const isBooster = await isServerBooster(
        client,
        guildId,
        userId
    );

    const purchasePrice = getShopPrice(item, isBooster);

    const purchaseId = idempotencyKey || randomUUID();
    const key = getOrderKey(guildId, purchaseId);
    const now = Date.now();

    const order = {
        id: purchaseId,
        guildId,
        userId,
        username,
        itemId: item.id,
        itemName: item.name,
        originalPrice: item.price,
        price: purchasePrice,
        boosterDiscount: isBooster ? 5 : 0,
        status: 'processing',
        createdAt: now,
        updatedAt: now,
        fulfilledAt: null,
        fulfilledBy: null,
        completedAt: null,
        completedBy: null,
        logChannelId: null,
        logMessageId: null,
    };

    return purchaseOrbsWithOrder(
        client,
        guildId,
        userId,
        purchasePrice,

        async () => {
            const saved = await client.db.set(key, order);

            if (saved === false) {
                throw new Error('Could not save the purchase order.');
            }

            return order;
        },

        async (createdOrder) => {
            const pendingOrder = {
                ...createdOrder,
                status: 'pending',
                updatedAt: Date.now(),
            };

            const saved = await client.db.set(key, pendingOrder);

            if (saved === false) {
                throw new Error('Could not update the purchase status.');
            }

            return pendingOrder;
        },

        async () => {
            const existing = unwrapData(
                await client.db.get(key, null)
            );

            if (!existing) {
                return null;
            }

            if (
                existing.userId !== userId ||
                existing.itemId !== item.id ||
                existing.guildId !== guildId
            ) {
                throw new Error('Purchase confirmation ID conflict.');
            }

            return existing;
        }
    );
}

export async function getShopPurchase(
    client,
    guildId,
    purchaseId
) {
    requirePersistentDatabase(client);

    const result = await client.db.get(
        getOrderKey(guildId, purchaseId),
        null
    );

    return unwrapData(result);
}

export async function getShopPurchases(
    client,
    guildId,
    filters = {}
) {
    requirePersistentDatabase(client);

    const prefix = SHOP_ORDER_PREFIX(guildId);
    const keys = await client.db.list(prefix);

    if (!Array.isArray(keys)) {
        return [];
    }

    const orders = [];

    for (const key of keys) {
        if (
            typeof key !== 'string' ||
            !key.startsWith(prefix)
        ) {
            continue;
        }

        const rawOrder = await client.db.get(key, null);
        const order = unwrapData(rawOrder);

        if (!order) continue;

        if (filters.userId && order.userId !== filters.userId) {
            continue;
        }

        if (filters.status && order.status !== filters.status) {
            continue;
        }

        orders.push(order);
    }

    return orders.sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );
}

export async function updateShopPurchase(
    client,
    guildId,
    purchaseId,
    updates
) {
    requirePersistentDatabase(client);

    const key = getOrderKey(guildId, purchaseId);

    const existing = unwrapData(
        await client.db.get(key, null)
    );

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

    const saved = await client.db.set(key, updated);

    if (saved === false) {
        throw new Error('Could not update the shop purchase.');
    }

    return updated;
}
