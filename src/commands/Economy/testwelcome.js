
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder
} from 'discord.js';

import { formatWelcomeMessage } from '../../utils/welcome.js';

const WELCOME_CHANNEL_ID = '1580451047086751877';

async function handleTestWelcome(interaction) {
    try {
        // Acknowledge the command immediately.
        await interaction.deferReply({
            ephemeral: true
        });

        if (!interaction.guild) {
            return interaction.editReply(
                'This command can only be used in a server.'
            );
        }

        if (!interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.editReply(
                'You need Administrator permissions to use this command.'
            );
        }

        const channel = await interaction.guild.channels.fetch(
            WELCOME_CHANNEL_ID
        );

        if (!channel || !channel.isTextBased()) {
            return interaction.editReply(
                'The welcome channel could not be found.'
            );
        }

        const me = interaction.guild.members.me ??
            await interaction.guild.members.fetchMe();

        const permissions = channel.permissionsFor(me);

        if (!permissions?.has([
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks
        ])) {
            return interaction.editReply(
                'The bot is missing permissions in the welcome channel.'
            );
        }

        const description = formatWelcomeMessage(
    '𓂃 ࣪⋆:love_letter:₊˚ ༘   welcome   to   ノ  **cure**  <a:0_winter_pxl2:1581844609175396502>\n\n`  :cherries:  `  .°  ： {guild.count}   ◞   [guide](https://discord.com/channels/1565529813417205840/1565584141175619644 "guide")    ◞   [help](https://discord.com/channels/1565529813417205840/1571390089525723146 "help")\n\n⠀⠀ **invite**   your   friends   and   say   hi   to  **__us!__**',
    {
        user: interaction.user,
        guild: interaction.guild
    }
);

        const embed = new EmbedBuilder()
            .setColor('#ffffff')
            .setDescription(description);

        const welcomeMessage = await channel.send({
            content: interaction.user.toString(),
            embeds: [embed],
            allowedMentions: {
                users: [interaction.user.id]
            }
        });

        await interaction.editReply(
            'Test welcome message sent successfully!'
        );

        setTimeout(async () => {
            try {
                await welcomeMessage.delete();
            } catch (error) {
                console.error(
                    'Could not delete test welcome message:',
                    error
                );
            }
        }, 10_000);

    } catch (error) {
        console.error('Test welcome command failed:', error);

        if (interaction.deferred || interaction.replied) {
            await interaction.editReply(
                'Something went wrong while sending the test welcome message. Check the Railway logs for details.'
            ).catch(console.error);
        }
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('testwelcome')
        .setDescription('Test the server welcome message.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        await handleTestWelcome(interaction);
    }
};
