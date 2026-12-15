import { SlashCommandBuilder } from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('evvy')
        .setDescription('Send an orange.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply('🍊');
    },

    async prefixExecute(message) {
        await message.reply('🍊');
    },
};
