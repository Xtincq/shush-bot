import { SlashCommandBuilder } from 'discord.js';

const CHRISTINA_IMAGE =
    'https://cdn.discordapp.com/emojis/1577845177488506880.webp?size=96';

export default {
    data: new SlashCommandBuilder()
        .setName('christina')
        .setDescription('Send Christina.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(CHRISTINA_IMAGE);
    },

    async prefixExecute(message) {
        await message.reply(CHRISTINA_IMAGE);
    },
};
