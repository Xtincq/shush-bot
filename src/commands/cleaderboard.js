import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
} from 'discord.js';

import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getOrbsData } from '../../services/orbsService.js';

const SHOP_EMOJI = '<:curecoin:1583781818950221895>';
const SHOP_COLOR = 0x4B0000;
const THUMBNAIL_URL =
    'https://raw.githubusercontent.com/Xtincq/shush-bot/main/assets/cherries.webp';

const PAGE_SIZE = 10;

function createLeaderboardEmbed(entries, page, totalPages, type) {
    const isLifetime = type === 'lifetime';

    const description = entries.length
        ? entries.map((entry, index) => {
            const rank = (page * PAGE_SIZE) + index + 1;
            const amount = isLifetime
                ? entry.lifetimeEarned
                : entry.balance;

            return `**${rank}.** ${entry.name} — **${amount}** ${SHOP_EMOJI}`;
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
            text: `page ${page + 1}/${totalPages} • ${isLifetime ? 'all-time net worth' : 'current cherries'}`,
        });
}

function createButtons(page, totalPages) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cleaderboard_previous')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === 0),

        new ButtonBuilder()
            .setCustomId('cleaderboard_next')
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === totalPages - 1)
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
            .sort((a, b) => b.balance - a.balance);

        const lifetimeEntries = entries
            .filter(entry => entry.lifetimeEarned > 0)
            .sort((a, b) => b.lifetimeEarned - a.lifetimeEarned);

        let currentPage = 0;
        let currentType = 'balance';

        function getPageEntries() {
            const list = currentType === 'lifetime'
                ? lifetimeEntries
                : currentEntries;

            return list.slice(
                currentPage * PAGE_SIZE,
                (currentPage + 1) * PAGE_SIZE
            );
        }

        function getTotalPages() {
            const list = currentType === 'lifetime'
                ? lifetimeEntries
                : currentEntries;

            return Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        }

        const message = await InteractionHelper.safeEditReply(interaction, {
            embeds: [
                createLeaderboardEmbed(
                    getPageEntries(),
                    currentPage,
                    getTotalPages(),
                    currentType
                ),
            ],
            components: [createButtons(currentPage, getTotalPages())],
        });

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

            const totalPages = getTotalPages();

            if (button.customId === 'cleaderboard_next') {
                if (currentPage < totalPages - 1) {
                    currentPage++;
                }
            }

            if (button.customId === 'cleaderboard_previous') {
                if (currentPage > 0) {
                    currentPage--;
                }
            }

            await InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createLeaderboardEmbed(
                        getPageEntries(),
                        currentPage,
                        getTotalPages(),
                        currentType
                    ),
                ],
                components: [createButtons(currentPage, getTotalPages())],
            });
        });

        collector.on('end', async () => {
            await InteractionHelper.safeEditReply(interaction, {
                components: [],
            }).catch(() => {});
        });
    }, { command: 'cleaderboard' }),
};
