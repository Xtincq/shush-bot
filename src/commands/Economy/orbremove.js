
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { removeOrbs } from '../../services/orbsService.js';
import { withErrorHandling } from '../../utils/errorHandler.js';

async function handleRemoveOrbs(interaction, client) {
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
    const amount = interaction.options.getInteger('amount');

    if (!targetUser || targetUser.bot) {
        await interaction.reply({
            content: 'Please select a valid server member. Bots cannot have Orbs removed.',
            ephemeral: true,
        });
        return;
    }

    if (!Number.isSafeInteger(amount) || amount <= 0) {
        await interaction.reply({
            content: 'Please enter a positive whole number.',
            ephemeral: true,
        });
        return;
    }

    const result = await removeOrbs(
        client,
        interaction.guildId,
        targetUser.id,
        amount
    );

    await interaction.reply({
        content:
            `Removed **${result.removed.toLocaleString()} Cherries** from ${targetUser}.\n` +
            `Their new balance is **${result.balance.toLocaleString()} Cherries**.`,
    });
}

export default {
    data: new SlashCommandBuilder()
        .setName('cremove')
        .setDescription('Remove Orbs from a server member')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Member losing the Orbs')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option
                .setName('amount')
                .setDescription('Number of Orbs to remove')
                .setMinValue(1)
                .setRequired(true)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        await handleRemoveOrbs(interaction, client);
    }, { command: 'cremove' }),

    prefixExecute: withErrorHandling(async (interaction, config, client) => {
        await handleRemoveOrbs(interaction, client);
    }, { command: 'cremove' })
};
