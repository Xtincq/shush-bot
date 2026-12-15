
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
} from 'discord.js';

import { getWelcomeConfig } from '../../utils/database.js';
import { formatWelcomeMessage } from '../../utils/welcome.js';

const DEFAULT_WELCOME_CHANNEL_ID = '1580451047086751877';

const DEFAULT_WELCOME_MESSAGE =
    '𓂃 ࣪⋆:love_letter:₊˚ ༘   welcome   to   ノ  **cure**  <a:0_winter_pxl2:1581844609175396502>\n\n<:emoji_225:1581856273022980256>  .°  ： {guild.count}   ◞   [guide](https://discord.com/channels/1565529813417205840/1565584141175619644) ◞ [help](https://discord.com/channels/1565529813417205840/1571390089525723146)\n\n> **invite**   your   friends   and   say   hi   to  **__us!__**';

async function handleTestWelcome(interaction) {
    try {
        await interaction.deferReply({
            ephemeral: true,
        });

        if (!interaction.guild) {
            return interaction.editReply(
                'This command can only be used in a server.'
            );
        }

        if (
            !interaction.memberPermissions?.has(
                PermissionFlagsBits.Administrator
            )
        ) {
            return interaction.editReply(
                'You need Administrator permissions to use this command.'
            );
        }

        // Load the saved welcome configuration.
        const welcomeConfig = await getWelcomeConfig(
            interaction.client,
            interaction.guild.id
        );

        // Use the configured channel, falling back to the old channel.
        const channelId =
            welcomeConfig?.channelId ||
            DEFAULT_WELCOME_CHANNEL_ID;

        const channel = await interaction.guild.channels.fetch(
            channelId
        );

        if (!channel || !channel.isTextBased() || !channel.send) {
            return interaction.editReply(
                'The configured welcome channel could not be found or cannot receive messages.'
            );
        }

        const me = interaction.guild.members.me ??
            await interaction.guild.members.fetchMe();

        const permissions = channel.permissionsFor(me);

        if (
            !permissions?.has([
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.EmbedLinks,
            ])
        ) {
            return interaction.editReply(
                'The bot is missing View Channel, Send Messages, or Embed Links permission in the welcome channel.'
            );
        }

        const embedConfig = welcomeConfig?.welcomeEmbed || {};

        // Use the saved welcome message.
        const description = formatWelcomeMessage(
            welcomeConfig?.welcomeMessage ||
                DEFAULT_WELCOME_MESSAGE,
            {
                user: interaction.user,
                guild: interaction.guild,
            }
        );

        const embed = new EmbedBuilder()
            .setColor(embedConfig.color || '#ffffff')
            .setDescription(description);

        // Optional title.
        if (embedConfig.title) {
            embed.setTitle(
                formatWelcomeMessage(
                    embedConfig.title,
                    {
                        user: interaction.user,
                        guild: interaction.guild,
                    }
                )
            );
        }

        // Optional footer.
        if (embedConfig.footer) {
            embed.setFooter({
                text: formatWelcomeMessage(
                    embedConfig.footer,
                    {
                        user: interaction.user,
                        guild: interaction.guild,
                    }
                ),
            });
        }

        // Member avatar thumbnail.
        if (embedConfig.thumbnail !== false) {
            embed.setThumbnail(
                interaction.user.displayAvatarURL({
                    extension: 'png',
                    size: 256,
                })
            );
        }

        // Optional large image.
        if (welcomeConfig?.welcomeImage) {
            embed.setImage(welcomeConfig.welcomeImage);
        }

        // Match the real welcome message's ping setting.
        const shouldPing =
            welcomeConfig?.welcomeSetupComplete === true
                ? welcomeConfig.welcomePing === true
                : true;

        await channel.send({
            content: shouldPing
                ? interaction.user.toString()
                : undefined,

            embeds: [embed],

            allowedMentions: {
                users: shouldPing
                    ? [interaction.user.id]
                    : [],
            },
        });

        await interaction.editReply(
            `Test welcome message sent successfully in <#${channel.id}>!`
        );

        // Test messages are intentionally NOT deleted automatically.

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
        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator
        ),

    async execute(interaction) {
        await handleTestWelcome(interaction);
    },
};
