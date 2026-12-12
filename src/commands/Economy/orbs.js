
import { SlashCommandBuilder } from 'discord.js';
import { createEmbed } from '../../utils/embeds.js';
import { withErrorHandling, createError, ErrorTypes } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getOrbsData } from '../../services/orbsService.js';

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

        const messagesUntilReward = 100 - (orbsData.messages % 100);
        const messageProgress = orbsData.messages % 100;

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
                    name: '🎯 Next Reward',
                    value: `${messageProgress}/100 messages\n${messagesUntilReward} messages remaining\n**10 Orbs**`,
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
