
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder
} from 'discord.js';

import { withErrorHandling } from '../../utils/errorHandler.js';

async function handleHelp(interaction, client) {
    const isAdmin = interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
    ) ?? false;

    const isSlash = typeof interaction.isChatInputCommand === 'function' &&
        interaction.isChatInputCommand();

    const commands = [...client.commands.values()]
        .filter(command => command.data && command.data.name !== 'help')
        .map(command => {
            const data = command.data.toJSON();

            return {
                name: data.name,
                description: data.description,
                adminOnly:
                    data.default_member_permissions !== null &&
                    data.default_member_permissions !== undefined &&
                    (
                        BigInt(data.default_member_permissions) &
                        PermissionFlagsBits.Administrator
                    ) === PermissionFlagsBits.Administrator,
                supportsPrefix: typeof command.prefixExecute === 'function'
            };
        })
        .filter(command =>
            (isAdmin || !command.adminOnly) &&
            (isSlash || command.supportsPrefix)
        )
        .sort((a, b) => a.name.localeCompare(b.name));

    const prefix = ',';

    const description = commands.length
        ? commands.map(command =>
            `**${isSlash ? '/' : prefix}${command.name}**\n${command.description}`
        ).join('\n\n')
        : 'No commands are currently available to you.';

    const embed = new EmbedBuilder()
        .setColor('#ffffff')
        .setTitle('Available Commands')
        .setDescription(description)
        .setFooter({
            text: isSlash
                ? 'Use /command to run a command.'
                : 'Use ,command to run a command.'
        });

    await interaction.reply({
        embeds: [embed],
        ephemeral: true
    });
}

export default {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('View the available bot commands'),

    execute: withErrorHandling(async (interaction, config, client) => {
        await handleHelp(interaction, client);
    }, { command: 'help' }),

    prefixExecute: withErrorHandling(async (interaction, config, client) => {
        await handleHelp(interaction, client);
    }, { command: 'help' })
};
