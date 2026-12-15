import { SlashCommandBuilder } from 'discord.js';

const SUYU = '-# <:hks:1577899094142353522><:hellokittyu:1577899157488795688><:hky:1577899241907683348><:hellokittyu:1577899157488795688>';

export default {
    data: new SlashCommandBuilder()
        .setName('suyu')
        .setDescription('Spell out Suyu with emojis.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(SUYU);
    },

    async prefixExecute(message) {
        await message.reply(SUYU);
    },
};
