
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
} from 'discord.js';

import {
    getShopPurchase,
    updateShopPurchase,
} from '../../services/shopService.js';

import { logger } from '../../utils/logger.js';

const shopCompleteCommand = {
    data: new SlashCommandBuilder()
        .setName('corder')
        .setDescription('Mark a shop purchase as completed.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption((option) =>
            option
                .setName('order_id')
                .setDescription('The order ID from the shop purchase log.')
                .setRequired(true)
        ),

    async execute(interaction) {
        await completeShopOrder(interaction);
    },

    async prefixExecute(interaction) {
        await completeShopOrder(interaction);
    },
};

async function completeShopOrder(interaction) {
    try {
        if (!interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.reply({
                content: 'You need Administrator permissions to use this command.',
                ephemeral: true,
            });
        }

        if (!interaction.guildId) {
            return interaction.reply({
                content: 'This command can only be used inside a server.',
                ephemeral: true,
            });
        }

        const orderId = interaction.options.getString('order_id')?.trim();

        if (!/^\d{17,20}$/.test(orderId || '')) {
            return interaction.reply({
                content: 'Please provide a valid order ID.',
                ephemeral: true,
            });
        }

        const order = await getShopPurchase(
            interaction.client,
            interaction.guildId,
            orderId
        );

        if (!order) {
            return interaction.reply({
                content: 'No shop order with that ID could be found.',
                ephemeral: true,
            });
        }

        if (order.status === 'completed') {
            // Allow a retry if the database was updated but the log edit failed.
            await updateLogMessage(interaction, order);

            return interaction.reply({
                content: 'That order is already marked as completed.',
                ephemeral: true,
            });
        }

        if (order.status !== 'pending') {
            return interaction.reply({
                content: `This order cannot be completed because its current status is **${order.status}**.`,
                ephemeral: true,
            });
        }

        const completedOrder = await updateShopPurchase(
            interaction.client,
            interaction.guildId,
            orderId,
            {
                status: 'completed',
                completedAt: Date.now(),
                completedBy: interaction.user.id,
            }
        );

        let logUpdated = false;

        try {
            logUpdated = await updateLogMessage(
                interaction,
                completedOrder
            );
        } catch (error) {
            logger.error('Could not update completed shop order log:', error);
        }

        return interaction.reply({
            content: logUpdated
                ? `Order **${orderId}** has been marked as **completed**.`
                : `Order **${orderId}** was marked as completed in the database, but its Discord log could not be updated. You can run this command again to retry the log update.`,
            ephemeral: true,
        });
    } catch (error) {
        logger.error('Shop complete command error:', error);

        const payload = {
            content: 'Something went wrong while completing that shop order.',
            ephemeral: true,
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(payload);
        }

        return interaction.reply(payload);
    }
}

async function updateLogMessage(interaction, order) {
    if (!order.logChannelId || !order.logMessageId) {
        return false;
    }

    const channel = await interaction.client.channels.fetch(
        order.logChannelId
    );

    if (!channel?.isTextBased() || !channel.messages) {
        return false;
    }

    const logMessage = await channel.messages.fetch(
        order.logMessageId
    );

    const originalEmbed = logMessage.embeds[0];

    if (!originalEmbed) {
        return false;
    }

    const updatedEmbed = EmbedBuilder.from(originalEmbed);

    const fields = originalEmbed.fields.map((field) => {
        if (field.name.toLowerCase() === 'status') {
            return {
                ...field,
                value: 'completed',
            };
        }

        return {
            ...field,
        };
    });

    updatedEmbed.setFields(fields);

    await logMessage.edit({
        embeds: [updatedEmbed],
    });

    return true;
}

export default shopCompleteCommand;
