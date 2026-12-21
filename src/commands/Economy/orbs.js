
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

const SHOP_EMOJI = '<:curecoin:1583781818950221895>';

const ACTIVE_VOICE_INTERVAL_MS = 60 * 60 * 1000;
const INACTIVE_VOICE_INTERVAL_MS = 4 * 60 * 60 * 1000;

const PAGE_NAMES = [
    'main page',
    'messages',
    'active voice',
    'inactive voice'
];

function formatVoiceTime(milliseconds) {
    const totalMinutes = Math.floor(milliseconds / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return `${hours}h ${minutes}m`;
}

function createNavigationRow(page) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cherries_previous')
            .setLabel('Previous')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === 0),

        new ButtonBuilder()
            .setCustomId('cherries_next')
            .setLabel('Next')
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === PAGE_NAMES.length - 1)
    );
}

function createPageEmbed(targetUser, orbsData, page) {
    const embed = createEmbed({
        description: ''
    });

    embed.setColor(0x4B0000);

    embed.setThumbnail(
        'https://raw.githubusercontent.com/Xtincq/shush-bot/main/assets/cherries.webp'
    );

    embed.setAuthor({
        name: `${targetUser.username}'s cherries`
    });

    const cherries = `${orbsData.balance} ${SHOP_EMOJI}`;

    if (page === 0) {
        embed.addFields(
            {
                name: '**cherries**:',
                value: cherries
            },
            {
                name: 'message progress:',
                value: `${orbsData.messages % 100} / 100`
            },
            {
                name: 'active voice progress:',
                value: `${formatVoiceTime(orbsData.activeVoiceMs)} / 1h`
            },
            {
                name: 'inactive voice progress:',
                value: `${formatVoiceTime(orbsData.inactiveVoiceMs)} / 4h`
            }
        );
    }

    if (page === 1) {
        embed.addFields(
            {
                name: '**cherries**:',
                value: cherries
            },
            {
                name: '**message progress**:',
                value: `${orbsData.messages % 100} / 100`,
                inline: true
            },
            {
                name: '**reward**:',
                value: `10 ${SHOP_EMOJI}`
            }
        );
    }

    if (page === 2) {
        embed.addFields(
            {
                name: '**cherries**:',
                value: cherries
            },
            {
                name: '**active voice progress**:',
                value: `${formatVoiceTime(orbsData.activeVoiceMs)} / 1h`,
                inline: true
            },
            {
                name: '**reward**:',
                value: `50 ${SHOP_EMOJI}`
            }
        );
    }

    if (page === 3) {
        embed.addFields(
            {
                name: '**cherries**:',
                value: cherries
            },
            {
                name: '**inactive voice progress**:',
                value: `${formatVoiceTime(orbsData.inactiveVoiceMs)} / 4h`,
                inline: true
            },
            {
                name: '**reward**:',
                value: `75 ${SHOP_EMOJI}`
            }
        );
    }

    embed.setFooter({
        text: `page ${page + 1}/4  ⋅⋅ ${PAGE_NAMES[page]} ⋅⋅ /cures`
    });

    return embed;
}

export default {
    data: new SlashCommandBuilder()
        .setName('cherries')
        .setDescription('Check your Cherries balance')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('User to check Cherries for')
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
                'Cherries command used outside a server',
                ErrorTypes.VALIDATION,
                'The Cherries command can only be used inside a server.'
            );
        }

        if (targetUser.bot) {
            throw createError(
                'Bot user queried for Cherries',
                ErrorTypes.VALIDATION,
                "Bots don't have a Cherries balance."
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
                createPageEmbed(targetUser, orbsData, currentPage)
            ],
            components: [createNavigationRow(currentPage)]
        });

        const reply = await interaction.fetchReply();

        const collector = reply.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: 120000
        });

        collector.on('collect', async buttonInteraction => {
            if (buttonInteraction.user.id !== interaction.user.id) {
                await buttonInteraction.reply({
                    content: 'Only the person who ran /cherries can use these buttons.',
                    ephemeral: true
                });
                return;
            }

            if (buttonInteraction.customId === 'cherries_previous') {
                currentPage = Math.max(0, currentPage - 1);
            } else if (buttonInteraction.customId === 'cherries_next') {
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
                    createPageEmbed(targetUser, orbsData, currentPage)
                ],
                components: [createNavigationRow(currentPage)]
            });
        });

        collector.on('end', async () => {
            try {
                await interaction.editReply({
                    components: []
                });
            } catch (error) {
                // The original reply may no longer be available.
            }
        });
    }, { command: 'cherries' })
};
