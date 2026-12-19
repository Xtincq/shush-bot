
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

const SHOP_COLOR = 0x4B0000;

const CHERRY = '<:cherry:1583780998292963378>';
const SPARKLE = '<:sparkle:1583781195412410419>';
const WHITE_HEART = '<:whiteheart:1583781044338040933>';
const SHOP_EMOJI = '<:curecoin:1583781818950221895>';
const WHITE_DOT = '<:whitedot:1583781793146994840>';

const SHOP_LOG_CHANNEL_ID = '1582315439600701520';

const activePurchases = new Set();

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

        const embed = new EmbedBuilder()
            .setColor(SHOP_COLOR)
            .setTitle(`${CHERRY} cure shop ${SPARKLE}`)
            .setDescription(
                `${WHITE_HEART} **your cherries:** ${balanceData.balance} ${SHOP_EMOJI}\n\n` +
                `__use your ${SHOP_EMOJI} to redeem prizes!__`
            )
            .addFields(
                {
                    name: '\u200b',
                    value: items
                        .map((item) => `${WHITE_HEART} **${item.name}**`)
                        .join('\n'),
                    inline: true,
                },
                {
                    name: '\u200b',
                    value: items
                        .map((item) => `${WHITE_DOT} __${item.price}__ ${SHOP_EMOJI}`)
                        .join('\n'),
                    inline: true,
                },
                {
                    name: '\u200b',
                    value:
                        `${WHITE_DOT} please wait for an admin to contact you after buying.\n\n` +
                        `${WHITE_DOT} create a ticket if you haven't been contacted after a week.`,
                    inline: false,
                }
            )
            .setFooter({
                text: 'please create a ticket after purchasing an item or if you have any questions • /cures',
            });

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
                    value: result.order?.id || 'Unavailable',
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
        logger.error('Could not send shop purchase notification:', error);
        return false;
    }
}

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
            content: 'This purchase confirmation is invalid. Please reopen the shop.',
            ephemeral: true,
        });
        return;
    }

    const purchaseKey = `${interaction.guildId}:${ownerId}:${purchaseToken}`;

    if (activePurchases.has(purchaseKey)) {
        await interaction.reply({
            content: 'Your purchase is already being processed. Please wait.',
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

        if (!result.success && result.reason === 'insufficient_balance') {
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

        if (!result.success && result.reason === 'needs_review') {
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

        if (!result.success) {
            await interaction.editReply({
                content:
                    'Your purchase could not be confirmed. Please contact an admin before trying again.',
                embeds: [],
                components: [],
            });
            return;
        }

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

export async function handleShopComponentInteraction(interaction) {
    if (!interaction.customId?.startsWith('shop:')) {
        return false;
    }

    const parts = interaction.customId.split(':');
    const action = parts[1];
    const ownerId = parts[2];

    if (interaction.user.id !== ownerId) {
        await interaction.reply({
            content: 'This shop interaction belongs to someone else.',
            ephemeral: true,
        });
        return true;
    }

    if (action === 'select' && interaction.isStringSelectMenu()) {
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
            .setTitle(`${WHITE_HEART} confirm your purchase`)
            .setDescription(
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

    if (action === 'cancel' && interaction.isButton()) {
        await interaction.update({
            content: 'Purchase cancelled.',
            embeds: [],
            components: [],
        });
        return true;
    }

    if (action === 'confirm' && interaction.isButton()) {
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
