
import { SlashCommandBuilder } from 'discord.js';

const EMOJI = '-# <:pinkflower:1582536978576965766>';

export default {
    data: new SlashCommandBuilder()
        .setName('evvy')
        .setDescription('Send the pink flower emoji.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(EMOJI);
    },

    async prefixExecute(message) {
        await message.reply(EMOJI);
    },
};
