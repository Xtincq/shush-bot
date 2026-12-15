
import { SlashCommandBuilder } from 'discord.js';

const EMOJIS = '-# <:hks:1582530406173900820><:hellokittyu:1582530410771120198><:hky:1582530408921432085><:hellokittyu:1582530410771120198>';

export default {
    data: new SlashCommandBuilder()
        .setName('suyu')
        .setDescription('Send the Suyu emojis.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(EMOJIS);
    },

    async prefixExecute(message) {
        await message.reply(EMOJIS);
    },
};
