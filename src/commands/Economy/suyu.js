import { SlashCommandBuilder } from 'discord.js';

const SUYU_IMAGES = [
    'https://cdn.discordapp.com/emojis/1577899094142353522.webp?size=44',
    'https://cdn.discordapp.com/emojis/1577899157488795688.webp?size=44',
    'https://cdn.discordapp.com/emojis/1577899241907683348.webp?size=44',
    'https://cdn.discordapp.com/emojis/1577899157488795688.webp?size=44',
];

export default {
    data: new SlashCommandBuilder()
        .setName('suyu')
        .setDescription('Spell out Suyu with images.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(SUYU_IMAGES.join(''));
    },

    async prefixExecute(message) {
        await message.reply(SUYU_IMAGES.join(''));
    },
};
