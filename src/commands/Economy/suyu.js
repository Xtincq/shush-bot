import { SlashCommandBuilder } from 'discord.js';

const SUYU_IMAGE =
    'https://cdn.discordapp.com/emojis/1555689019973836911.webp?size=44';

export default {
    data: new SlashCommandBuilder()
        .setName('suyu')
        .setDescription('Send the Suyu emoji.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(SUYU_IMAGE);
    },

    async prefixExecute(message) {
        await message.reply(SUYU_IMAGE);
    },
};
