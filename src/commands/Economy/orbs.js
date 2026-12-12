
import { SlashCommandBuilder } from 'discord.js';
import { createEmbed } from '../../utils/embeds.js';
import { withErrorHandling, createError, ErrorTypes } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getOrbsData } from '../../services/orbsService.js';

const ACTIVE_VOICE_INTERVAL_MS = 60 * 60 * 1000;
const INACTIVE_VOICE_INTERVAL_MS = 4 * 60 * 60 * 1000;

function formatVoiceTime(milliseconds) {
    const totalMinutes = Math.floor(milliseconds / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return `${hours}h ${minutes}m`;
}

function getProgressBar(progress, total) {
    const percentage = Math.min(100, Math.floor((progress / total) * 100));
    const filled = Math.floor(percentage / 10);

    return `${'🟩'.repeat(filled)}${'⬛'.repeat(10 - filled)} ${percentage}%`;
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

        // Message progress
        const messageProgress = orbsData.messages % 100;
        const messagesUntilReward = 100 - messageProgress;

        // Active voice progress
        const activeVoiceMs = orbsData.activeVoiceMs;
        const activeVoiceRemaining = Math.max(
            0,
            ACTIVE_VOICE_INTERVAL_MS - activeVoiceMs
        );

        // Inactive voice progress
        const inactiveVoiceMs = orbsData.inactiveVoiceMs;
        const inactiveVoiceRemaining = Math.max(
            0,
            INACTIVE_VOICE_INTERVAL_MS - inactiveVoiceMs
        );

        const embed = createEmbed({
            title: `${targetUser.username}'s Orbs`,
            description: `Here is the Orbs progress for ${targetUser.username}.`,
        })
            .addFields(
                {
                    name: '✨ Orbs Balance',
                    value: `**${orbsData.balance.toLocaleString()} Orbs**`,
                    inline: true,
                },
                {
                    name: '💬 Total Messages',
                    value: orbsData.messages.toLocaleString(),
                    inline: true,
                },
                {
                    name: '🎯 Message Reward',
                    value:
                        `${messageProgress}/100 messages\n` +
                        `${messagesUntilReward} messages remaining\n` +
                        `**10 Orbs**\n` +
                        getProgressBar(messageProgress, 100),
                    inline: false,
                },
                {
                    name: '🎙️ Active Voice Progress',
                    value:
                        `${formatVoiceTime(activeVoiceMs)} / 1h\n` +
                        `${formatVoiceTime(activeVoiceRemaining)} remaining\n` +
                        `**50 Orbs**\n` +
                        getProgressBar(activeVoiceMs, ACTIVE_VOICE_INTERVAL_MS),
                    inline: false,
                },
                {
                    name: '🔇 Inactive Voice Progress',
                    value:
                        `${formatVoiceTime(inactiveVoiceMs)} / 4h\n` +
                        `${formatVoiceTime(inactiveVoiceRemaining)} remaining\n` +
                        `**75 Orbs**\n` +
                        getProgressBar(inactiveVoiceMs, INACTIVE_VOICE_INTERVAL_MS),
                    inline: false,
                }
            )
            .setFooter({
                text: `Requested by ${interaction.user.tag}`,
                iconURL: interaction.user.displayAvatarURL(),
            });

        await InteractionHelper.safeEditReply(interaction, {
            embeds: [embed],
        });
    }, { command: 'orbs' })
};
