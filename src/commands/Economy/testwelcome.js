
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder
} from 'discord.js';

import { formatWelcomeMessage } from '../../utils/welcome.js';
import { withErrorHandling } from '../../utils/errorHandler.js';

const WELCOME_CHANNEL_ID = '1580451047086751877';

async function handleTestWelcome(interaction) {
    if (!interaction.guild) {
        return interaction.reply({
            content: 'This command can only be used in a server.',
            ephemeral: true
        });
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
            content: 'You need Administrator permissions to use this command.',
            ephemeral: true
        });
    }

    const channel = await interaction.guild.channels.fetch(
        WELCOME_CHANNEL_ID
    );

    if (!channel || !channel.isTextBased()) {
        return interaction.reply({
            content: 'The welcome channel could not be found.',
            ephemeral: true
        });
    }

    const description = formatWelcomeMessage(
        '💌 welcome to ノ **cure** <a:0_winter_pxl2:1581844609175396502>\n\n🍒 .° ： {guild.count} ◞ guide ◞ help\n\ninvite your friends and say hi to us!',
        {
            user: interaction.user,
            guild: interaction.guild
        }
    );

    const embed = new EmbedBuilder()
        .setColor('#ffffff')
        .setDescription(description);

    await interaction.reply({
        content: 'Sending welcome message...',
        ephemeral: true
    });

    const welcomeMessage = await channel.send({
        content: interaction.user.toString(),
        embeds: [embed],
        allowedMentions: {
            users: [interaction.user.id]
        }
    });

    setTimeout(async () => {
        try {
            await welcomeMessage.delete();
        } catch (error) {
            console.error('Could not delete test welcome message:', error);
        }
    }, 10_000);
}

export default {
    data: new SlashCommandBuilder()
        .setName('testwelcome')
        .setDescription('Test the server welcome message.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        await withErrorHandling(
            () => handleTestWelcome(interaction),
            interaction
        );
    }
};
