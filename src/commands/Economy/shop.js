
import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
} from 'discord.js';

import { getOrbsData } from '../../services/orbsService.js';

import {
    getShopCatalog,
    getShopItem,
    createShopPurchase,
    updateShopPurchase,
} from '../../services/shopService.js';

import { logger } from '../../utils/logger.js';

// ==========================================
// SHOP SETTINGS
// ==========================================

const SHOP_COLOR = 0x4B0000;

const CHERRY = '<:cherry:1583780998292963378>';
const SPARKLES1 = '<a:sparkles1:1583781195412410419>';
const WHITE_HEART = '<:whiteheart:1583781044338040933>';
const SHOP_EMOJI = '<:curecoin:1583781818950221895>';
const WHITE_DOT = '<:whitedot:1583781793146994840>';
const BLANK = '<:blank:1583782925176934571>';

const SHOP_LOG_CHANNEL_ID = '1582315439600701520';

const activePurchases = new Set();

// ==========================================
// SHOP COMMAND
// ==========================================

const shopCommand = {
    data: new SlashCommandBuilder()
        .setName('shop')
        .setDescription('View the cure shop and purchase items.'),

    async execute(interaction) {
        await showShop(interaction);
    },

    async prefixExecute(interaction) {
        await showShop(interaction);
    },
};

// ==========================================
// DISPLAY SHOP
// ==========================================

async function showShop(interaction) {
    try {
        if (!interaction.guild) {
            return interaction.reply({
                content: 'The shop can only be used inside a server.',
                ephemeral: true,
            });
        }

        const balanceData = await getOrbsData(
            interaction.client,
            interaction.guild.id,
            interaction.user.id
        );

        const items = getShopCatalog();

        // Build the screenshot-inspired shop layout.
        const shopLines = [
            `⠀ ⠀    　　　${CHERRY}   **cure shop**   ${SPARKLES1}　⠀⠀⠀⠀⠀　  　  　`,
            '',
            `⠀⠀⠀**your cherries:** ${balanceData.balance} ${SHOP_EMOJI}`,
            `⠀⠀⠀use your ${SHOP_EMOJI} *to redeem prizes!*`,
            '',
            ...items.map((item) =>
                `${BLANK}   　　 ${WHITE_HEART}     ${BLANK} ${WHITE_DOT}${BLANK} **${item.name.toLowerCase()}**﹒${item.price}　੭`
            ),
        ];

        const embed = new EmbedBuilder()
            .setColor(SHOP_COLOR)
            .setDescription(shopLines.join('\n'));

        // Purchase dropdown.
        const selectMenu = new StringSelectMenuBuilder()
            .setCustomId(`shop:select:${interaction.user.id}`)
            .setPlaceholder('select an item to purchase')
            .addOptions(
                items.map((item) => ({
                    label: item.name,
                    description: `${item.price} cherries`,
                    value: item.id,
                }))
            );

        const row = new ActionRowBuilder().addComponents(selectMenu);

        return interaction.reply({
            embeds: [embed],
            components: [row],
            ephemeral: true,
        });

    } catch (error) {
        logger.error('Shop command error:', error);

        const payload = {
            content: 'Something went wrong while opening the shop.',
            ephemeral: true,
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(payload);
        }

        return interaction.reply(payload);
    }
}

// ==========================================
// NOTIFY STAFF ABOUT PURCHASE
// ==========================================

async function notifyShopStaff(interaction, item, result) {
    try {
        const logChannel = await interaction.client.channels.fetch(
            SHOP_LOG_CHANNEL_ID
        );

        if (!logChannel?.isTextBased()) {
            throw new Error('Shop log channel is unavailable.');
        }

        const orderEmbed = new EmbedBuilder()
            .setColor(SHOP_COLOR)
            .setTitle(
                result.needsReview
                    ? '⚠️ shop purchase needs review'
                    : 'new shop purchase'
            )
            .addFields(
                {
                    name: 'customer',
                    value: `<@${interaction.user.id}>`,
                    inline: true,
                },
                {
                    name: 'item',
                    value: item.name,
                    inline: true,
                },
                {
                    name: 'price',
                    value: `${item.price} ${SHOP_EMOJI}`,
                    inline: true,
                },
                {
                    name: 'order ID',
                    value: `\`${result.order?.id || 'Unavailable'}\``,
                    inline: false,
                },
                {
                    name: 'status',
                    value: result.status || 'processing',
                    inline: true,
                }
            )
            .setTimestamp();

        const logMessage = await logChannel.send({
            embeds: [orderEmbed],
            allowedMentions: {
                parse: [],
            },
        });

        if (result.order?.id && interaction.guildId) {
            await updateShopPurchase(
                interaction.client,
                interaction.guildId,
                result.order.id,
                {
                    logChannelId: logChannel.id,
                    logMessageId: logMessage.id,
                }
            );
        }

        return true;

    } catch (error) {
        logger.error(
            'Could not send shop purchase notification:',
            error
        );

        return false;
    }
}

// ==========================================
// PROCESS PURCHASE CONFIRMATION
// ==========================================

async function handlePurchaseConfirmation(
    interaction,
    ownerId,
    itemId,
    purchaseToken
) {
    const item = getShopItem(itemId);

    if (!item) {
        await interaction.reply({
            content: 'That shop item could not be found.',
            ephemeral: true,
        });

        return;
    }

    if (!interaction.guildId) {
        await interaction.reply({
            content: 'Purchases can only be made inside a server.',
            ephemeral: true,
        });

        return;
    }

    if (!/^\d{17,20}$/.test(purchaseToken || '')) {
        await interaction.reply({
            content:
                'This purchase confirmation is invalid. Please reopen the shop.',
            ephemeral: true,
        });

        return;
    }

    const purchaseKey =
        `${interaction.guildId}:${ownerId}:${purchaseToken}`;

    if (activePurchases.has(purchaseKey)) {
        await interaction.reply({
            content:
                'Your purchase is already being processed. Please wait.',
            ephemeral: true,
        });

        return;
    }

    activePurchases.add(purchaseKey);

    const disabledRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(
                `shop:confirm:${ownerId}:${itemId}:${purchaseToken}`
            )
            .setLabel('processing...')
            .setStyle(ButtonStyle.Success)
            .setDisabled(true),

        new ButtonBuilder()
            .setCustomId(`shop:cancel:${ownerId}`)
            .setLabel('cancel')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true)
    );

    try {
        await interaction.update({
            components: [disabledRow],
        });

        const result = await createShopPurchase(
            interaction.client,
            interaction.guildId,
            interaction.user.id,
            item.id,
            interaction.user.username,
            purchaseToken
        );

        // Duplicate purchase protection.
        if (result.duplicate) {
            if (result.status === 'pending') {
                await interaction.editReply({
                    content:
                        `Your purchase of **${item.name}** has already been submitted.\n` +
                        'Please wait for an admin to contact you.',
                    embeds: [],
                    components: [],
                });
            } else {
                await interaction.editReply({
                    content:
                        'This purchase confirmation already has an order that needs review. ' +
                        'Please contact an admin before trying again.',
                    embeds: [],
                    components: [],
                });
            }

            return;
        }

        // Insufficient balance.
        if (
            !result.success &&
            result.reason === 'insufficient_balance'
        ) {
            await interaction.editReply({
                content:
                    `You don't have enough cherries for **${item.name}**.\n` +
                    `You need ${item.price} ${SHOP_EMOJI}, ` +
                    `but you only have ${result.balance} ${SHOP_EMOJI}.`,
                embeds: [],
                components: [],
            });

            return;
        }

        // Payment verification issue.
        if (
            !result.success &&
            result.reason === 'needs_review'
        ) {
            await notifyShopStaff(interaction, item, {
                ...result,
                status: 'processing',
                needsReview: true,
            });

            await interaction.editReply({
                content:
                    'Your purchase encountered a payment verification issue. ' +
                    'Please contact an admin before trying again.',
                embeds: [],
                components: [],
            });

            return;
        }

        // General purchase failure.
        if (!result.success) {
            await interaction.editReply({
                content:
                    'Your purchase could not be confirmed. Please contact an admin before trying again.',
                embeds: [],
                components: [],
            });

            return;
        }

        // Notify staff.
        const notificationSent = await notifyShopStaff(
            interaction,
            item,
            result
        );

        let confirmation;

        if (result.needsReview) {
            confirmation =
                'Your payment was recorded, but your order needs staff review. ' +
                'Please contact an admin if you need assistance.';
        } else {
            confirmation =
                `Purchase successful! **${item.name}** has been ordered.\n` +
                '-# Please create a ticket with a __**screenshot**__ of your purchase.';
        }

        if (!notificationSent) {
            confirmation +=
                '\n\nYour order was saved, but staff could not be notified automatically. ' +
                'Please contact an admin.';
        }

        await interaction.editReply({
            content: confirmation,
            embeds: [],
            components: [],
        });

    } catch (error) {
        logger.error('Shop purchase error:', error);

        await interaction.editReply({
            content:
                'Something went wrong processing your purchase. ' +
                'Please contact an admin before trying again.',
            embeds: [],
            components: [],
        }).catch((replyError) => {
            logger.error(
                'Could not update shop purchase response:',
                replyError
            );
        });

    } finally {
        activePurchases.delete(purchaseKey);
    }
}

// ==========================================
// SHOP BUTTONS AND SELECT MENU
// ==========================================

export async function handleShopComponentInteraction(interaction) {
    if (!interaction.customId?.startsWith('shop:')) {
        return false;
    }

    const parts = interaction.customId.split(':');

    const action = parts[1];
    const ownerId = parts[2];

    // Only the person who opened the shop can use it.
    if (interaction.user.id !== ownerId) {
        await interaction.reply({
            content:
                'This shop interaction belongs to someone else.',
            ephemeral: true,
        });

        return true;
    }

    // ======================================
    // ITEM SELECTION
    // ======================================

    if (
        action === 'select' &&
        interaction.isStringSelectMenu()
    ) {
        const item = getShopItem(interaction.values[0]);

        if (!item) {
            await interaction.reply({
                content: 'That shop item could not be found.',
                ephemeral: true,
            });

            return true;
        }

        const purchaseToken = interaction.id;

        const embed = new EmbedBuilder()
            .setColor(SHOP_COLOR)
            .setDescription(
                `${WHITE_HEART} **confirm your purchase**\n\n` +
                `You selected **${item.name}**.\n\n` +
                `**Price:** ${item.price} ${SHOP_EMOJI}\n\n` +
                'Would you like to confirm this purchase?'
            )
            .setFooter({
                text: '◞ cure shop ◞ /cures',
            });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(
                    `shop:confirm:${ownerId}:${item.id}:${purchaseToken}`
                )
                .setLabel('confirm purchase')
                .setStyle(ButtonStyle.Success),

            new ButtonBuilder()
                .setCustomId(`shop:cancel:${ownerId}`)
                .setLabel('cancel')
                .setStyle(ButtonStyle.Secondary)
        );

        await interaction.update({
            embeds: [embed],
            components: [row],
        });

        return true;
    }

    // ======================================
    // CANCEL PURCHASE
    // ======================================

    if (
        action === 'cancel' &&
        interaction.isButton()
    ) {
        await interaction.update({
            content: 'Purchase cancelled.',
            embeds: [],
            components: [],
        });

        return true;
    }

    // ======================================
    // CONFIRM PURCHASE
    // ======================================

    if (
        action === 'confirm' &&
        interaction.isButton()
    ) {
        await handlePurchaseConfirmation(
            interaction,
            ownerId,
            parts[3],
            parts[4]
        );

        return true;
    }

    return true;
}

export default shopCommand;
