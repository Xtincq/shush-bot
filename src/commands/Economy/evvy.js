import { SlashCommandBuilder } from 'discord.js';

const GIF_URL = 'https://cdn.discordapp.com/attachments/1565588477678985327/1581775768243929230/bleedIMG5yX9XxxvQnPLA.gif?ex=6b22f9fb&is=6b21a87b&hm=f9f42e029395eceb7608e8b81473bb451d08021c5630d58ac9bcd55f5f6163bd';

export default {
    data: new SlashCommandBuilder()
        .setName('evvy')
        .setDescription('Send the Evvy GIF.'),

    category: 'General',

    async execute(interaction) {
        await interaction.reply(GIF_URL);
    },

    async prefixExecute(message) {
        await message.reply(GIF_URL);
    },
};
