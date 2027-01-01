
import {
    SlashCommandBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
} from 'discord.js';

import { logger } from '../../utils/logger.js';

// ==========================================
// CONFESSION SETTINGS
// ==========================================

const CONFESSION_CHANNEL_ID = '1588391680481038539';
const CONFESSION_LOG_CHANNEL_ID = '1588391695190458501';

const CONFESSION_COLOR = 0x4B0000;

const COUNTER_KEY = (guildId) =>
    `temp:confession:${guildId}:counter`;

const REPORT_KEY = (guildId, confessionNumber, userId) =>
    `temp:confession:report:${guildId}:${confessionNumber}:${userId}`;

const activeReports = new Set();

// ==========================================
// COMMAND
// ==========================================

const confessionCommand = {
    data: new SlashCommandBuilder()
        .setName('confession')
        .setDescription('Submit an anonymous confession.'),

    async execute(interaction) {
        if (!interaction.guildId) {
            return interaction.reply({
                content: 'Confessions can only be submitted inside a server.',
                ephemeral: true,
            });
        }

        const modal = new ModalBuilder()
            .setCustomId('confession:submit')
            .setTitle('submit an anonymous confession');

        const confessionInput = new TextInputBuilder()
            .setCustomId('confession_text')
            .setLabel('your confession')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('write your confession here...')
            .setMinLength(1)
            .setMaxLength(1900)
            .setRequired(true);

        modal.addComponents(
            new ActionRowBuilder().addComponents(confessionInput)
        );

        await interaction.showModal(modal);
    },
};

// ==========================================
// SUBMIT CONFESSION
// ==========================================

async function submitConfession(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
        if (!interaction.guildId) {
            return interaction.editReply({
                content: 'Confessions can only be submitted inside a server.',
            });
        }

        const database = interaction.client.db;

        if (!database?.isAvailable?.()) {
            return interaction.editReply({
                content:
                    'The confession system is temporarily unavailable because persistent storage is offline. Please try again later.',
            });
        }

        const confessionText = interaction.fields
            .getTextInputValue('confession_text')
            .trim();

        if (!confessionText) {
            return interaction.editReply({
                content: 'Your confession cannot be empty.',
            });
        }

        // PostgreSQL performs this increment atomically.
        const confessionNumber = await database.increment(
            COUNTER_KEY(interaction.guildId),
            1
        );

        if (!Number.isSafeInteger(confessionNumber) || confessionNumber < 1) {
            throw new Error('Invalid confession number returned by database.');
        }

        const publicChannel = await interaction.client.channels.fetch(
            CONFESSION_CHANNEL_ID
        );

        if (!publicChannel?.isTextBased() || !publicChannel.guild) {
            throw new Error('The confession channel is unavailable.');
        }

        if (publicChannel.guild.id !== interaction.guildId) {
            throw new Error('The confession channel belongs to another server.');
        }

        const publicEmbed = new EmbedBuilder()
            .setColor(CONFESSION_COLOR)
            .setTitle(`confession #${confessionNumber}`)
            .setDescription(confessionText)
            .setFooter({ text: 'submitted anonymously' })
            .setTimestamp();

        const reportButton = new ButtonBuilder()
            .setCustomId(
                `confession:report:${confessionNumber}:${interaction.id}`
            )
            .setLabel('report confession')
            .setStyle(ButtonStyle.Secondary);

        const publicMessage = await publicChannel.send({
            embeds: [publicEmbed],
            components: [
                new ActionRowBuilder().addComponents(reportButton),
            ],
            allowedMentions: { parse: [] },
        });

        // Staff-only submission log.
        const logChannel = await interaction.client.channels.fetch(
            CONFESSION_LOG_CHANNEL_ID
        );

        if (!logChannel?.isTextBased()) {
            throw new Error('The confession staff log channel is unavailable.');
        }

        const staffEmbed = new EmbedBuilder()
            .setColor(CONFESSION_COLOR)
            .setTitle(`new confession #${confessionNumber}`)
            .setDescription(confessionText)
            .addFields(
                {
                    name: 'submitted by',
                    value: interaction.user.username,
                    inline: true,
                },
                {
                    name: 'user ID',
                    value: interaction.user.id,
                    inline: true,
                },
                {
                    name: 'public message',
                    value: `[view confession](https://discord.com/channels/${interaction.guildId}/${publicChannel.id}/${publicMessage.id})`,
                    inline: false,
                }
            )
            .setTimestamp();

        await logChannel.send({
            embeds: [staffEmbed],
            allowedMentions: { parse: [] },
        });

        return interaction.editReply({
            content: `Your confession has been submitted anonymously as **confession #${confessionNumber}**.`,
        });
    } catch (error) {
        logger.error('Confession submission error:', error);

        return interaction.editReply({
            content:
                'Something went wrong while submitting your confession. Please contact a server administrator.',
        }).catch((replyError) => {
            logger.error('Could not respond to confession submission:', replyError);
        });
    }
}

// ==========================================
// REPORT CONFESSION
// ==========================================

async function reportConfession(interaction, confessionNumber, publicMessageId) {
    const database = interaction.client.db;

    if (!database?.isAvailable?.()) {
        return interaction.reply({
            content: 'The report system is temporarily unavailable. Please try again later.',
            ephemeral: true,
        });
    }

    const reportLockKey =
        `${interaction.guildId}:${confessionNumber}:${interaction.user.id}`;

    if (activeReports.has(reportLockKey)) {
        return interaction.reply({
            content: 'Your report is already being processed.',
            ephemeral: true,
        });
    }

    activeReports.add(reportLockKey);

    try {
        const reportKey = REPORT_KEY(
            interaction.guildId,
            confessionNumber,
            interaction.user.id
        );

        if (await database.exists(reportKey)) {
            return interaction.reply({
                content: 'You have already reported this confession.',
                ephemeral: true,
            });
        }

        const publicChannel = await interaction.client.channels.fetch(
            CONFESSION_CHANNEL_ID
        );

        if (!publicChannel?.isTextBased()) {
            throw new Error('The confession channel is unavailable.');
        }

        const publicMessage = await publicChannel.messages.fetch(
            publicMessageId
        );

        const confessionEmbed = publicMessage.embeds[0];

        if (
            !confessionEmbed ||
            confessionEmbed.title !== `confession #${confessionNumber}`
        ) {
            return interaction.reply({
                content: 'That confession could not be verified.',
                ephemeral: true,
            });
        }

        const logChannel = await interaction.client.channels.fetch(
            CONFESSION_LOG_CHANNEL_ID
        );

        if (!logChannel?.isTextBased()) {
            throw new Error('The confession staff log channel is unavailable.');
        }

        const reportEmbed = new EmbedBuilder()
            .setColor(0xB45309)
            .setTitle(`reported confession #${confessionNumber}`)
            .setDescription(confessionEmbed.description || 'No confession text available.')
            .addFields(
                {
                    name: 'reported by',
                    value: interaction.user.username,
                    inline: true,
                },
                {
                    name: 'reporter user ID',
                    value: interaction.user.id,
                    inline: true,
                },
                {
                    name: 'original confession',
                    value: `[view confession](https://discord.com/channels/${interaction.guildId}/${publicChannel.id}/${publicMessage.id})`,
                    inline: false,
                }
            )
            .setTimestamp();

        await logChannel.send({
            embeds: [reportEmbed],
            allowedMentions: { parse: [] },
        });

        await database.set(reportKey, true);

        return interaction.reply({
            content: 'Thank you. Your report has been sent to the staff team.',
            ephemeral: true,
        });
    } catch (error) {
        logger.error('Confession report error:', error);

        if (!interaction.replied && !interaction.deferred) {
            return interaction.reply({
                content: 'Something went wrong while reporting this confession.',
                ephemeral: true,
            });
        }
    } finally {
        activeReports.delete(reportLockKey);
    }
}

// ==========================================
// INTERACTION HANDLER
// ==========================================

export async function handleConfessionInteraction(interaction) {
    if (
        interaction.isModalSubmit() &&
        interaction.customId === 'confession:submit'
    ) {
        await submitConfession(interaction);
        return true;
    }

    if (
        interaction.isButton() &&
        interaction.customId?.startsWith('confession:report:')
    ) {
        const parts = interaction.customId.split(':');
        const confessionNumber = Number(parts[2]);
        const publicMessageId = parts[3];

        if (
            !Number.isSafeInteger(confessionNumber) ||
            confessionNumber < 1 ||
            !/^\d{17,20}$/.test(publicMessageId || '') ||
            !interaction.guildId
        ) {
            await interaction.reply({
                content: 'That report button is invalid.',
                ephemeral: true,
            });
            return true;
        }

        await reportConfession(
            interaction,
            confessionNumber,
            publicMessageId
        );

        return true;
    }

    return false;
}

export default confessionCommand;
