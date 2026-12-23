import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
} from 'discord.js';

import { withErrorHandling } from '../utils/errorHandler.js';
import { InteractionHelper } from '../utils/interactionHelper.js';
import { getOrbsData } from '../services/orbsService.js';

const SHOP_EMOJI = '<:curecoin:1583781818950221895>';
const SHOP_COLOR = 0x4B0000;
const THUMBNAIL_URL =
    'https://raw.githubusercontent.com/Xtincq/shush-bot/main/assets/cherries.webp';

const PAGE_SIZE = 10;

function createLeaderboardEmbed(entries, type) {
    const isLifetime = type === 'lifetime';

    const description = entries.length
        ? entries.map((entry, index) => {
            const amount = isLifetime
                ? entry.lifetimeEarned
                : entry.balance;

            return `**${index + 1}.** ${entry.name} — **${amount}** ${SHOP_EMOJI}`;
        }).join('\n')
        : 'No one has earned any cherries yet!';

    return new EmbedBuilder()
        .setColor(SHOP_COLOR)
        .setTitle(
            isLifetime
                ? 'all-time net worth leaderboard'
                : 'cherries leaderboard'
        )
        .setDescription(description)
        .setThumbnail(THUMBNAIL_URL)
        .setFooter({
            text: isLifetime
                ? 'page 2/2 • all-time net worth'
                : 'page 1/2 • current cherries',
        });
}

function createButtons(type) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cleaderboard_switch')
            .setEmoji(type === 'balance' ? '▶️' : '◀️')
            .setStyle(ButtonStyle.Secondary)
    );
}

export default {
    data: new SlashCommandBuilder()
        .setName('cleaderboard')
        .setDescription('View the cherries and all-time net worth leaderboards.'),

    execute: withErrorHandling(async (interaction, config, client) => {
        if (!interaction.guild) {
            return interaction.reply({
                content: 'This command can only be used inside a server.',
                ephemeral: true,
            });
        }

        await InteractionHelper.safeDefer(interaction);

        const members = await interaction.guild.members.fetch();

        const entries = await Promise.all(
            members
                .filter(member => !member.user.bot)
                .map(async member => {
                    const data = await getOrbsData(
                        client,
                        interaction.guildId,
                        member.id
                    );

                    return {
                        id: member.id,
                        name: member.displayName,
                        balance: data.balance || 0,
                        lifetimeEarned: data.lifetimeEarned || 0,
                    };
                })
        );

        const currentEntries = entries
            .filter(entry => entry.balance > 0)
            .sort((a, b) => b.balance - a.balance)
            .slice(0, PAGE_SIZE);

        const lifetimeEntries = entries
            .filter(entry => entry.lifetimeEarned > 0)
            .sort((a, b) => b.lifetimeEarned - a.lifetimeEarned)
            .slice(0, PAGE_SIZE);

        let currentType = 'balance';

        await InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createLeaderboardEmbed(currentEntries, currentType),
                ],
                components: [createButtons(currentType)],
            });
            
            const message = await interaction.fetchReply();
            
            const collector = message.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: 120000,
        });

        collector.on('collect', async button => {
            if (button.user.id !== interaction.user.id) {
                return button.reply({
                    content: 'These leaderboard buttons are not for you.',
                    ephemeral: true,
                });
            }

            await button.deferUpdate();

            currentType = currentType === 'balance'
                ? 'lifetime'
                : 'balance';

            const selectedEntries = currentType === 'lifetime'
                ? lifetimeEntries
                : currentEntries;

            await InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createLeaderboardEmbed(selectedEntries, currentType),
                ],
                components: [createButtons(currentType)],
            });
        });

        collector.on('end', async () => {
            await InteractionHelper.safeEditReply(interaction, {
                components: [],
            }).catch(() => {});
        });
    }, { command: 'cleaderboard' }),
};
