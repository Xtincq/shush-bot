
import {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType
} from 'discord.js';

import { createEmbed } from '../../utils/embeds.js';
import {
    withErrorHandling,
    createError,
    ErrorTypes
} from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getOrbsData } from '../../services/orbsService.js';

const ACTIVE_VOICE_INTERVAL_MS = 60 * 60 * 1000;
const INACTIVE_VOICE_INTERVAL_MS = 4 * 60 * 60 * 1000;

const PAGE_NAMES = [
    'Messages',
    'Active Voice',
    'Inactive Voice'
];

function formatVoiceTime(milliseconds) {
    const totalMinutes = Math.floor(milliseconds / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return `${hours}h ${minutes}m`;
}

function getProgressBar(progress, total) {
    const percentage = Math.min(
        100,
        Math.floor((progress / total) * 100)
    );

    const filled = Math.floor(percentage / 10);

    return `${'🟩'.repeat(filled)}${'⬛'.repeat(10 - filled)} ${percentage}%`;
}

function createNavigationRow(page) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('orbs_previous')
            .setLabel('Previous')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === 0),

        new ButtonBuilder()
            .setCustomId('orbs_next')
            .setLabel('Next')
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === PAGE_NAMES.length - 1)
    );
}

function createPageEmbed(targetUser, requestingUser, orbsData, page) {
    const embed = createEmbed({
        title: `${targetUser.username}'s Orbs`,
        description: `Orbs balance: **${orbsData.balance.toLocaleString()}**`,
    });

    if (page === 0) {
        const messageProgress = orbsData.messages % 100;
        const messagesUntilReward = 100 - messageProgress;

        embed.addFields(
            {
                name: '💬 Total Messages',
                value: orbsData.messages.toLocaleString(),
                inline: true,
            },
            {
                name: '🎯 Next Message Reward',
                value:
                    `${messageProgress}/100 messages\n` +
                    `${messagesUntilReward} messages remaining\n` +
                    '**10 Orbs**',
                inline: false,
            },
            {
                name: '📊 Message Progress',
                value: getProgressBar(messageProgress, 100),
                inline: false,
            }
        );
    }

    if (page === 1) {
        const activeVoiceMs = orbsData.activeVoiceMs;

        const activeVoiceRemaining = Math.max(
            0,
            ACTIVE_VOICE_INTERVAL_MS - activeVoiceMs
        );

        embed.addFields(
            {
                name: '🎙️ Active Voice Time',
                value:
                    `${formatVoiceTime(activeVoiceMs)} / 1h`,
                inline: true,
            },
            {
                name: '⏳ Time Remaining',
                value: formatVoiceTime(activeVoiceRemaining),
                inline: true,
            },
            {
                name: '✨ Voice Reward',
                value: '**50 Orbs every 60 minutes**',
                inline: false,
            },
            {
                name: '📊 Active Voice Progress',
                value: getProgressBar(
                    activeVoiceMs,
                    ACTIVE_VOICE_INTERVAL_MS
                ),
                inline: false,
            },
            {
                name: 'ℹ️ Requirements',
                value:
                    'You must be connected to a voice channel, ' +
                    'unmuted and undeafened.',
                inline: false,
            }
        );
    }

    if (page === 2) {
        const inactiveVoiceMs = orbsData.inactiveVoiceMs;

        const inactiveVoiceRemaining = Math.max(
            0,
            INACTIVE_VOICE_INTERVAL_MS - inactiveVoiceMs
        );

        embed.addFields(
            {
                name: '🔇 Inactive Voice Time',
                value:
                    `${formatVoiceTime(inactiveVoiceMs)} / 4h`,
                inline: true,
            },
            {
                name: '⏳ Time Remaining',
                value: formatVoiceTime(inactiveVoiceRemaining),
                inline: true,
            },
            {
                name: '✨ Voice Reward',
                value: '**75 Orbs every 4 hours**',
                inline: false,
            },
            {
                name: '📊 Inactive Voice Progress',
                value: getProgressBar(
                    inactiveVoiceMs,
                    INACTIVE_VOICE_INTERVAL_MS
                ),
                inline: false,
            },
            {
                name: 'ℹ️ Requirements',
                value:
                    'You must be connected to a voice channel and ' +
                    'muted OR deafened. Self-muted, server-muted, ' +
                    'self-deafened and server-deafened all count.',
                inline: false,
            }
        );
    }

    embed.setFooter({
        text:
            `Page ${page + 1} of ${PAGE_NAMES.length} • ` +
            `${PAGE_NAMES[page]} • Requested by ${requestingUser.tag}`,
        iconURL: requestingUser.displayAvatarURL(),
    });

    return embed;
}

export default {
    data: new SlashCommandBuilder()
        .setName('orbs')
        .setDescription('Check your Orbs balance')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('User to check Orbs for')
                .setRequired(false)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

        const userOption = interaction.options.getUser('user');
        const targetUser = userOption || interaction.user;
        const guildId = interaction.guildId;

        if (!guildId) {
            throw createError(
                'Orbs command used outside a server',
                ErrorTypes.VALIDATION,
                'The Orbs command can only be used inside a server.'
            );
        }

        if (targetUser.bot) {
            throw createError(
                'Bot user queried for Orbs',
                ErrorTypes.VALIDATION,
                "Bots don't have an Orbs balance."
            );
        }

        const orbsData = await getOrbsData(
            client,
            guildId,
            targetUser.id
        );

        let currentPage = 0;

        await InteractionHelper.safeEditReply(interaction, {
            embeds: [
                createPageEmbed(
                    targetUser,
                    interaction.user,
                    orbsData,
                    currentPage
                )
            ],
            components: [createNavigationRow(currentPage)],
        });

        const reply = await interaction.fetchReply();

        const collector = reply.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: 120000,
        });

                collector.on('collect', async buttonInteraction => {
            if (buttonInteraction.user.id !== interaction.user.id) {
                await buttonInteraction.reply({
                    content: 'Only the person who ran /orbs can use these buttons.',
                    ephemeral: true,
                });
                return;
            }

            if (buttonInteraction.customId === 'orbs_previous') {
                currentPage = Math.max(0, currentPage - 1);
            } else if (buttonInteraction.customId === 'orbs_next') {
                currentPage = Math.min(
                    PAGE_NAMES.length - 1,
                    currentPage + 1
                );
            } else {
                return;
            }

            await buttonInteraction.deferUpdate();

            await interaction.editReply({
                embeds: [
                    createPageEmbed(
                        targetUser,
                        interaction.user,
                        orbsData,
                        currentPage
                    )
                ],
                components: [createNavigationRow(currentPage)],
            });
        });

        collector.on('end', async () => {
            try {
                await interaction.editReply({
                    components: [],
                });
            } catch (error) {
                // The original reply may no longer be available.
            }
        });
    }, { command: 'orbs' })
};
