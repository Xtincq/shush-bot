
import { SlashCommandBuilder } from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('orange')
        .setDescription('Send evvy.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply('evvy');
    },

    async prefixExecute(message) {
        await message.reply('evvy');
    },
};
