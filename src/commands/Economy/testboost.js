
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { awardBoostOrbs } from '../../services/orbsService.js';

export default {
    data: new SlashCommandBuilder()
        .setName('testboost')
        .setDescription('Temporarily test the server boost cherry reward.'),

    category: 'Economy',

    async execute(interaction, guildConfig, client) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: 'You need Administrator permissions to run this test.',
                ephemeral: true,
            });
        }

        const testId = 'cure-boost-reward-test-1';

        try {
            const result = await awardBoostOrbs(
                client,
                interaction.guildId,
                interaction.user.id,
                testId
            );

            if (result.alreadyClaimed) {
                return interaction.reply({
                    content: 'This test boost was already claimed. No extra cherries were awarded.',
                    ephemeral: true,
                });
            }

            return interaction.reply({
                content: `Boost test successful! You received ${result.awarded} cherries. Your balance is now ${result.balance}.`,
                ephemeral: true,
            });
        } catch (error) {
            console.error('Boost test failed:', error);

            return interaction.reply({
                content: 'The boost test failed. Check the Railway logs.',
                ephemeral: true,
            });
        }
    },

    async prefixExecute(interaction, guildConfig, client) {
        if (!interaction.guild) return;

        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: 'You need Administrator permissions to run this test.',
            });
        }

        const testId = 'cure-boost-reward-test-1';

        try {
            const result = await awardBoostOrbs(
                client,
                interaction.guildId,
                interaction.user.id,
                testId
            );

            if (result.alreadyClaimed) {
                return interaction.reply({
                    content: 'This test boost was already claimed. No extra cherries were awarded.',
                });
            }

            return interaction.reply({
                content: `Boost test successful! You received ${result.awarded} cherries. Your balance is now ${result.balance}.`,
            });
        } catch (error) {
            console.error('Boost test failed:', error);

            return interaction.reply({
                content: 'The boost test failed. Check the Railway logs.',
            });
        }
    },
};
