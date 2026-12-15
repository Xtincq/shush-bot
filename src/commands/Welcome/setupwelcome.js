
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { setupWelcomeWizard } from './modules/setup_welcome.js';

export default {
    data: new SlashCommandBuilder()
        .setName('setupwelcome')
        .setDescription('Set up and customize your server welcome message.')
        .setDefaultMemberPermissions(
            PermissionFlagsBits.ManageGuild
        ),

    category: 'Welcome',
    slashOnly: true,

    async execute(interaction, guildConfig, client) {
        if (!interaction.guild) {
            return interaction.reply({
                content: 'This command can only be used inside a server.',
                ephemeral: true,
            });
        }

        if (
            !interaction.memberPermissions?.has(
                PermissionFlagsBits.ManageGuild
            )
        ) {
            return interaction.reply({
                content: 'You need Manage Server permission to use this command.',
                ephemeral: true,
            });
        }

        await setupWelcomeWizard(interaction, client);
    },
};
