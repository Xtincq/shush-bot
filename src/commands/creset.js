import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits,
    ComponentType,
} from 'discord.js';

import { withErrorHandling } from '../utils/errorHandler.js';
import { InteractionHelper } from '../utils/interactionHelper.js';
import { resetAllOrbs } from '../services/orbsService.js';

export default {
    data: new SlashCommandBuilder()
        .setName('creset')
        .setDescription('Reset everyone’s cherries and both leaderboards.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        return withErrorHandling(interaction, async () => {
            if (
                !interaction.memberPermissions?.has(
                    PermissionFlagsBits.Administrator
                )
            ) {
                return InteractionHelper.safeReply(interaction, {
                    content: 'You need Administrator permission to use this command.',
                    ephemeral: true,
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0x4B0000)
                .setTitle('reset all cherries?')
                .setDescription(
                    'This will set **everyone’s current cherries and lifetime net worth to 0**.\n\n' +
                    'This action cannot be undone.'
                );

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('creset_confirm')
                    .setLabel('Confirm reset')
                    .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                    .setCustomId('creset_cancel')
                    .setLabel('Cancel')
                    .setStyle(ButtonStyle.Secondary)
            );

            await InteractionHelper.safeReply(interaction, {
                embeds: [embed],
                components: [row],
                ephemeral: true,
            });

            const message = await interaction.fetchReply();

            const collector = message.createMessageComponentCollector({
                componentType: ComponentType.Button,
                time: 30000,
                filter: (button) => button.user.id === interaction.user.id,
            });

            collector.on('collect', async (button) => {
                if (button.customId === 'creset_cancel') {
                    collector.stop('cancelled');

                    return button.update({
                        content: 'Cherry reset cancelled.',
                        embeds: [],
                        components: [],
                    });
                }

                if (button.customId === 'creset_confirm') {
                    collector.stop('confirmed');

                    await button.update({
                        content: 'Resetting everyone’s cherries...',
                        embeds: [],
                        components: [],
                    });

                    try {
                        const resetCount = await resetAllOrbs(
                            interaction.client,
                            interaction.guildId
                        );

                        await interaction.editReply({
                            content:
                                `Successfully reset cherries and both leaderboards for **${resetCount} users**.`,
                            embeds: [],
                            components: [],
                        });
                    } catch (error) {
                        console.error('Cherry reset failed:', error);

                        await interaction.editReply({
                            content: 'The cherry reset failed. Check the bot logs.',
                            embeds: [],
                            components: [],
                        });
                    }
                }
            });

            collector.on('end', async (_, reason) => {
                if (reason === 'time') {
                    await interaction.editReply({
                        content: 'Cherry reset confirmation expired.',
                        embeds: [],
                        components: [],
                    }).catch(() => {});
                }
            });
        });
    },
};
