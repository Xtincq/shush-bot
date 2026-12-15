
import { SlashCommandBuilder } from 'discord.js';

const EMOJI = '-# <:ohdeer:1582530412675072011>';

export default {
    data: new SlashCommandBuilder()
        .setName('christina')
        .setDescription('Send the Christina emoji.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(EMOJI);
    },

    async prefixExecute(message) {
        await message.reply(EMOJI);
    },
};
