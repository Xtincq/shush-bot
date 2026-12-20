
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import {
    isUwuifyEnabled,
    setUwuifyEnabled,
} from '../../services/uwuifyService.js';

import { withErrorHandling } from '../../utils/errorHandler.js';

async function handleUwuify(interaction, client) {
    if (!interaction.guildId) {
        return interaction.reply({
            content: 'This command can only be used inside a server.',
            ephemeral: true,
        });
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
            content: 'You need Administrator permissions to use this command.',
            ephemeral: true,
        });
    }

    const targetUser = interaction.options.getUser('user');

    if (!targetUser || targetUser.bot) {
        return interaction.reply({
            content: 'Please select a valid server member. Bots cannot be uwuified.',
            ephemeral: true,
        });
    }

    const currentlyEnabled = await isUwuifyEnabled(
        client,
        interaction.guildId,
        targetUser.id
    );

    const newState = !currentlyEnabled;

    await setUwuifyEnabled(
        client,
        interaction.guildId,
        targetUser.id,
        newState
    );

    return interaction.reply({
        content: newState
            ? `Enabled uwu mode for ${targetUser}! Their future messages will be uwuified.`
            : `Disabled uwu mode for ${targetUser}. Their messages will return to normal.`,
    });
}

export default {
    data: new SlashCommandBuilder()
        .setName('uwuify')
        .setDescription('Toggle uwu mode for a server member.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('The member to toggle uwu mode for.')
                .setRequired(true)
        ),

    execute: withErrorHandling(
        async (interaction, config, client) => {
            await handleUwuify(interaction, client);
        },
        { command: 'uwuify' }
    ),
};
