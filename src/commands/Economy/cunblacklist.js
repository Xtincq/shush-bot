
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import {
    isCherryBlacklisted,
    setCherryBlacklist
} from '../../services/orbsService.js';

import { withErrorHandling } from '../../utils/errorHandler.js';

async function handleUnblacklist(interaction, client) {
    if (!interaction.guildId) {
        await interaction.reply({
            content: 'This command can only be used inside a server.',
            ephemeral: true,
        });
        return;
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
            content: 'You need Administrator permissions to use this command.',
            ephemeral: true,
        });
        return;
    }

    const targetUser = interaction.options.getUser('user');

    if (!targetUser || targetUser.bot) {
        await interaction.reply({
            content: 'Please select a valid server member. Bots cannot be unblacklisted.',
            ephemeral: true,
        });
        return;
    }

    if (!await isCherryBlacklisted(client, interaction.guildId, targetUser.id)) {
        await interaction.reply({
            content: `${targetUser} is not currently blacklisted from earning cherries.`,
            ephemeral: true,
        });
        return;
    }

    await setCherryBlacklist(
        client,
        interaction.guildId,
        targetUser.id,
        false
    );

    await interaction.reply({
        content: `${targetUser} has been unblacklisted and can earn cherries again.`,
    });
}

export default {
    prefixOnly: true,

    data: new SlashCommandBuilder()
        .setName('cunblacklist')
        .setDescription('Allow a member to earn cherries again')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Member to unblacklist')
                .setRequired(true)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        await handleUnblacklist(interaction, client);
    }, { command: 'cunblacklist' }),

    prefixExecute: withErrorHandling(async (interaction, config, client) => {
        await handleUnblacklist(interaction, client);
    }, { command: 'cunblacklist' })
};
