import { SlashCommandBuilder } from 'discord.js';

const CHRISTINA = '<:ohdeer:1582530412675072011>';

export default {
    data: new SlashCommandBuilder()
        .setName('christina')
        .setDescription('Send Christina.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(CHRISTINA);
    },

    async prefixExecute(message) {
        await message.reply(CHRISTINA);
    },
};
