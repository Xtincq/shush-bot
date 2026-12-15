
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelSelectMenuBuilder,
    ChannelType,
    EmbedBuilder,
    MessageFlags,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    StringSelectMenuBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import {
    getWelcomeConfig,
    saveWelcomeConfig,
} from '../../../utils/database.js';

import { formatWelcomeMessage } from '../../../utils/welcome.js';
import { logger } from '../../../utils/logger.js';

const TIMEOUT = 600_000;

const WELCOME_DEFAULT =
    '𓂃 ࣪⋆:love_letter:₊˚ ༘   welcome   to   ノ  **cure**  <a:0_winter_pxl2:1581844609175396502>\n\n<:emoji_225:1581856273022980256>  .°  ： {guild.count}   ◞   [guide](https://discord.com/channels/1565529813417205840/1565584141175619644) ◞ [help](https://discord.com/channels/1565529813417205840/1571390089525723146)\n\n> **invite**   your   friends   and   say   hi   to  **__us!__**';

function isValidHttpUrl(value) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol);
    } catch {
        return false;
    }
}



function buildWelcomeEmbed(cfg, guild, user) {
    const embedConfig = cfg.welcomeEmbed || {};

    const description = formatWelcomeMessage(
        cfg.welcomeMessage || WELCOME_DEFAULT,
        { user, guild },
    );

    const embed = new EmbedBuilder()
        .setColor(embedConfig.color || '#ffffff')
        .setDescription(description);

    if (embedConfig.title?.trim()) {
        embed.setTitle(
            formatWelcomeMessage(embedConfig.title, { user, guild }),
        );
    }

    const footerText = embedConfig.footer?.trim() || '';
    const footerIcon = embedConfig.footerIcon?.trim() || '';

    if (footerText || footerIcon) {
        embed.setFooter({
            text: footerText || '\u200B',
            ...(footerIcon && isValidHttpUrl(footerIcon)
                ? { iconURL: footerIcon }
                : {}),
        });
    }

    if (embedConfig.thumbnail !== false) {
        if (
            embedConfig.thumbnailUrl &&
            isValidHttpUrl(embedConfig.thumbnailUrl)
        ) {
            embed.setThumbnail(embedConfig.thumbnailUrl);
        } else {
            embed.setThumbnail(
                user.displayAvatarURL({
                    extension: 'png',
                    size: 256,
                }),
            );
        }
    }

    if (cfg.welcomeImage && isValidHttpUrl(cfg.welcomeImage)) {
        embed.setImage(cfg.welcomeImage);
    }

    return embed;
}

    console.log('[FOOTER BUILDER CHECK]', {
    footer: embed.footer,
    data: embed.data,
    json: embed.toJSON(),
});
    
console.log(
    '[FOOTER AFTER SET]',
    JSON.stringify(embed.toJSON().footer, null, 2)
);

    if (embedConfig.thumbnail !== false) {
        if (
            embedConfig.thumbnailUrl &&
            isValidHttpUrl(embedConfig.thumbnailUrl)
        ) {
            embed.setThumbnail(embedConfig.thumbnailUrl);
        } else {
            embed.setThumbnail(
                user.displayAvatarURL({ extension: 'png', size: 256 }),
            );
        }
    }

    if (cfg.welcomeImage && isValidHttpUrl(cfg.welcomeImage)) {
        embed.setImage(cfg.welcomeImage);
    }

    return embed;
}



function buildDashboard(cfg, guild) {
    const channel = cfg.channelId
        ? `<#${cfg.channelId}>`
        : '`Not selected`';

    const embedConfig = cfg.welcomeEmbed || {};

    return new EmbedBuilder()
        .setTitle('Welcome Setup')
        .setColor('#ffffff')
        .setDescription(
            `Customize the welcome message for **${guild.name}**.\n\n` +
            `**Channel:** ${channel}\n` +
            `**Message above embed:** ${cfg.welcomeContent ? 'Configured' : 'None'}\n` +
            `**Embed description:** Configured\n` +
            `**Ping member:** ${cfg.welcomePing ? 'Enabled' : 'Disabled'}\n` +
            `**Thumbnail:** ${embedConfig.thumbnail === false ? 'Disabled' : embedConfig.thumbnailUrl ? 'Custom image' : 'Member avatar'}\n` +
            `**Footer icon:** ${embedConfig.footerIcon ? 'Configured' : 'None'}\n` +
            `**Embed color:** ${embedConfig.color || '#ffffff'}\n` +
            `**Large image:** ${cfg.welcomeImage ? 'Configured' : 'None'}\n` +
            `**Delete delay:** 10 seconds`,
        )
        .setFooter({
            text: 'Changes are saved when you press Save.',
        });
}

function buildComponents(guildId, cfg) {
    const menu = new StringSelectMenuBuilder()
        .setCustomId(`setupwelcome_menu_${guildId}`)
        .setPlaceholder('Choose something to customize')
        .addOptions(
            {
                label: 'Welcome Channel',
                value: 'channel',
                description: 'Choose where welcome messages are sent',
                emoji: '📢',
            },
            {
                label: 'Message Content',
                value: 'content',
                description: 'Text displayed above the embed',
                emoji: '💬',
            },
            {
                label: 'Embed Description',
                value: 'message',
                description: 'Edit the main embed text',
                emoji: '📝',
            },
            {
                label: 'Embed Title',
                value: 'title',
                description: 'Change the embed title',
                emoji: '📋',
            },
            {
                label: 'Embed Color',
                value: 'color',
                description: 'Change the embed color',
                emoji: '🎨',
            },
            {
                label: 'Footer Text',
                value: 'footer',
                description: 'Edit the footer text',
                emoji: '🔻',
            },
            {
                label: 'Footer Icon',
                value: 'footericon',
                description: 'Set or remove the small footer image',
                emoji: '🍒',
            },
            {
                label: 'Thumbnail Image',
                value: 'thumbnailurl',
                description: 'Set a custom thumbnail GIF or image',
                emoji: '🖼️',
            },
            {
                label: 'Thumbnail Toggle',
                value: 'thumbnail',
                description: 'Toggle the thumbnail image',
                emoji: '👤',
            },
            {
                label: 'Large Welcome Image',
                value: 'image',
                description: 'Set or remove the large embed image',
                emoji: '🌄',
            },
        );

    const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`setupwelcome_ping_${guildId}`)
            .setLabel(`Ping: ${cfg.welcomePing ? 'ON' : 'OFF'}`)
            .setStyle(
                cfg.welcomePing
                    ? ButtonStyle.Success
                    : ButtonStyle.Secondary,
            ),
        new ButtonBuilder()
            .setCustomId(`setupwelcome_preview_${guildId}`)
            .setLabel('Preview')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('👀'),
        new ButtonBuilder()
            .setCustomId(`setupwelcome_save_${guildId}`)
            .setLabel('Save')
            .setStyle(ButtonStyle.Success)
            .setEmoji('💾'),
        new ButtonBuilder()
            .setCustomId(`setupwelcome_reset_${guildId}`)
            .setLabel('Reset')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('♻️'),
    );

    return [
        new ActionRowBuilder().addComponents(menu),
        buttons,
    ];
}

async function editDashboard(interaction, cfg, guild) {
    await interaction.editReply({
        embeds: [buildDashboard(cfg, guild)],
        components: buildComponents(guild.id, cfg),
    });
}

async function showSettingModal(
    component,
    customId,
    title,
    label,
    value,
    maxLength,
) {
    const modal = new ModalBuilder()
        .setCustomId(customId)
        .setTitle(title)
        .addComponents(
            new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                    .setCustomId('value')
                    .setLabel(label)
                    .setStyle(TextInputStyle.Paragraph)
                    .setValue(value || '')
                    .setMaxLength(maxLength)
                    .setRequired(false),
            ),
        );

    await component.showModal(modal);

    return component.awaitModalSubmit({
        filter: submitted =>
            submitted.customId === customId &&
            submitted.user.id === component.user.id,
        time: 120_000,
    }).catch(() => null);
}

export async function setupWelcomeWizard(interaction, client) {
    const guild = interaction.guild;
    const guildId = guild.id;

    await interaction.deferReply({
        ephemeral: true,
    });

    const cfg = await getWelcomeConfig(client, guildId);

    cfg.welcomeEmbed = {
        title: cfg.welcomeEmbed?.title ?? '',
        description: cfg.welcomeEmbed?.description ?? '',
        color: cfg.welcomeEmbed?.color ?? '#ffffff',
        thumbnail: cfg.welcomeEmbed?.thumbnail ?? true,
        footer: cfg.welcomeEmbed?.footer ?? '',
        footerIcon: cfg.welcomeEmbed?.footerIcon ?? '',
        thumbnailUrl: cfg.welcomeEmbed?.thumbnailUrl ?? '',
        ...cfg.welcomeEmbed,
    };

    cfg.welcomeContent = cfg.welcomeContent ?? '';

    if (!cfg.welcomeMessage) {
        cfg.welcomeMessage = WELCOME_DEFAULT;
    }

    if (cfg.welcomeSetupComplete !== true) {
        cfg.welcomePing = true;
    }


    await editDashboard(interaction, cfg, guild);

    const dashboardMessage = await interaction.fetchReply();

    const filter = component =>
        component.user.id === interaction.user.id &&
        component.customId.startsWith('setupwelcome_');

    const collector = dashboardMessage.createMessageComponentCollector({
        filter,
        time: TIMEOUT,
    });

    collector.on('collect', async component => {
        try {
            if (
                component.isStringSelectMenu() &&
                component.customId === `setupwelcome_menu_${guildId}`
            ) {
                const selected = component.values[0];

                if (selected === 'channel') {
                    await component.update({
                        components: [
                            new ActionRowBuilder().addComponents(
                                new ChannelSelectMenuBuilder()
                                    .setCustomId(`setupwelcome_channel_${guildId}`)
                                    .setPlaceholder('Select a welcome channel')
                                    .addChannelTypes(ChannelType.GuildText)
                                    .setMaxValues(1),
                            ),
                            ...buildComponents(guildId, cfg).slice(1),
                        ],
                    });

                    return;
                }

                if (selected === 'thumbnail') {
                    await component.deferUpdate();

                    cfg.welcomeEmbed.thumbnail =
                        cfg.welcomeEmbed.thumbnail === false;

                    await editDashboard(interaction, cfg, guild);
                    return;
                }

                const settings = {
                    content: {
                        title: 'Edit Message Content',
                        label: 'Text displayed above the embed',
                        value: cfg.welcomeContent,
                        max: 2000,
                    },
                    message: {
                        title: 'Edit Embed Description',
                        label: 'Main embed description',
                        value: cfg.welcomeMessage,
                        max: 2000,
                    },
                    title: {
                        title: 'Edit Embed Title',
                        label: 'Embed title',
                        value: cfg.welcomeEmbed.title,
                        max: 256,
                    },
                    color: {
                        title: 'Edit Embed Color',
                        label: 'Hex color (example: #6d0000)',
                        value: cfg.welcomeEmbed.color,
                        max: 20,
                    },
                    footer: {
                        title: 'Edit Footer Text',
                        label: 'Footer text',
                        value: cfg.welcomeEmbed.footer,
                        max: 2048,
                    },
                    footericon: {
                        title: 'Edit Footer Icon',
                        label: 'Direct image URL (blank removes it)',
                        value: cfg.welcomeEmbed.footerIcon,
                        max: 1000,
                    },
                    thumbnailurl: {
                        title: 'Edit Thumbnail Image',
                        label: 'Direct image URL (blank removes it)',
                        value: cfg.welcomeEmbed.thumbnailUrl,
                        max: 1000,
                    },
                    image: {
                        title: 'Set Large Welcome Image',
                        label: 'Direct image URL (blank removes image)',
                        value: cfg.welcomeImage || '',
                        max: 1000,
                    },
                };

                const setting = settings[selected];

                if (!setting) {
                    await component.deferUpdate();
                    return;
                }

                const modalId =
                    `setupwelcome_${selected}_modal_${guildId}`;

                const submitted = await showSettingModal(
                    component,
                    modalId,
                    setting.title,
                    setting.label,
                    setting.value,
                    setting.max,
                );

                if (!submitted) return;

                const newValue = submitted.fields
                    .getTextInputValue('value')
                    .trim();

                if (selected === 'content') {
                    cfg.welcomeContent = newValue;
                }

                if (selected === 'message') {
                    cfg.welcomeMessage = newValue || WELCOME_DEFAULT;
                }

                if (selected === 'title') {
                    cfg.welcomeEmbed.title = newValue;
                }

                if (selected === 'color') {
                    if (
                        newValue &&
                        !/^#?[0-9a-fA-F]{6}$/.test(newValue)
                    ) {
                        await submitted.reply({
                            content: 'Please enter a valid hex color, such as `#6d0000`.',
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }

                    cfg.welcomeEmbed.color = newValue
                        ? (newValue.startsWith('#') ? newValue : `#${newValue}`)
                        : '#ffffff';
                }

                if (selected === 'footer') {
                    cfg.welcomeEmbed.footer = newValue;
                }

                if (
                    selected === 'footericon' ||
                    selected === 'thumbnailurl' ||
                    selected === 'image'
                ) {
                    if (newValue && !isValidHttpUrl(newValue)) {
                        await submitted.reply({
                            content: 'Please enter a valid HTTP or HTTPS image URL.',
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }

                    if (selected === 'footericon') {
                        cfg.welcomeEmbed.footerIcon = newValue;
                    }

                    if (selected === 'thumbnailurl') {
                        cfg.welcomeEmbed.thumbnailUrl = newValue;
                    }

                    if (selected === 'image') {
                        cfg.welcomeImage = newValue || null;
                    }
                }

                await submitted.reply({
                    content: 'Setting updated. Press **Save** to apply it.',
                    flags: MessageFlags.Ephemeral,
                });

                await editDashboard(interaction, cfg, guild);
                return;
            }

            if (
                component.isChannelSelectMenu() &&
                component.customId === `setupwelcome_channel_${guildId}`
            ) {
                await component.deferUpdate();

                const channel = component.channels.first();

                if (!channel) return;

                const me = await guild.members.fetchMe();
                const permissions = channel.permissionsFor(me);

                if (
                    !permissions?.has([
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.EmbedLinks,
                    ])
                ) {
                    await interaction.followUp({
                        content: 'I need View Channel, Send Messages, and Embed Links permissions in that channel.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                cfg.channelId = channel.id;

                await editDashboard(interaction, cfg, guild);
                return;
            }

            if (
                component.isButton() &&
                component.customId === `setupwelcome_ping_${guildId}`
            ) {
                await component.deferUpdate();

                cfg.welcomePing = !cfg.welcomePing;

                await editDashboard(interaction, cfg, guild);
                return;
            }

            if (
                component.isButton() &&
                component.customId === `setupwelcome_preview_${guildId}`
            ) {
                await component.deferUpdate();

                const customContent = cfg.welcomeContent
                    ? formatWelcomeMessage(
                        cfg.welcomeContent,
                        { user: interaction.user, guild },
                    )
                    : '';

                const previewContent = [
                    cfg.welcomePing ? interaction.user.toString() : '',
                    customContent,
                ].filter(Boolean).join('\n');
                console.log('[WELCOME PREVIEW FOOTER]', {
    footerText: cfg.welcomeEmbed?.footer,
    footerIconPresent: Boolean(cfg.welcomeEmbed?.footerIcon),
    footerIconValid: isValidHttpUrl(cfg.welcomeEmbed?.footerIcon || ''),
});
console.log(
    '[WELCOME EMBED CONFIG]',
    JSON.stringify(cfg.welcomeEmbed, null, 2)
);
                const previewEmbed = buildWelcomeEmbed(
    cfg,
    guild,
    interaction.user,
);

console.log(
    '[WELCOME PREVIEW EMBED JSON]',
    JSON.stringify(previewEmbed.toJSON(), null, 2),
);

await interaction.followUp({
    content: previewContent || undefined,
    embeds: [previewEmbed],
                    allowedMentions: {
                        users: cfg.welcomePing
                            ? [interaction.user.id]
                            : [],
                    },
                    flags: MessageFlags.Ephemeral,
                });

                return;
            }

            if (
                component.isButton() &&
                component.customId === `setupwelcome_save_${guildId}`
            ) {
                await component.deferUpdate();

                if (!cfg.channelId) {
                    await interaction.followUp({
                        content: 'Please select a welcome channel before saving.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                cfg.enabled = true;
                cfg.welcomeEmbed.description = cfg.welcomeMessage;
                cfg.welcomeSetupComplete = true;

                try {
                    await saveWelcomeConfig(client, guildId, cfg);

                    await interaction.followUp({
                        content:
                            `Welcome setup saved for <#${cfg.channelId}>.\n` +
                            'Welcome messages will still be deleted after **10 seconds**.',
                        flags: MessageFlags.Ephemeral,
                    });

                    collector.stop('saved');
                } catch (error) {
                    logger.error('Failed to save welcome setup:', error);

                    await interaction.followUp({
                        content: 'Failed to save your welcome settings. Please try again.',
                        flags: MessageFlags.Ephemeral,
                    });
                }

                return;
            }

            if (
                component.isButton() &&
                component.customId === `setupwelcome_reset_${guildId}`
            ) {
                await component.deferUpdate();

                cfg.welcomeContent = '';
                cfg.welcomeMessage = WELCOME_DEFAULT;
                cfg.welcomeEmbed = {
                    title: '',
                    description: WELCOME_DEFAULT,
                    color: '#ffffff',
                    thumbnail: true,
                    thumbnailUrl: '',
                    footer: '',
                    footerIcon: '',
                };
                cfg.welcomeImage = null;
                cfg.welcomePing = true;

                await editDashboard(interaction, cfg, guild);

                await interaction.followUp({
                    content: 'Settings reset in this editor. Press **Save** to apply the reset.',
                    flags: MessageFlags.Ephemeral,
                });
            }
        } catch (error) {
            logger.error('Setup welcome wizard component error:', error);

            if (!component.replied && !component.deferred) {
                await component.reply({
                    content: 'Something went wrong. Please try again.',
                    flags: MessageFlags.Ephemeral,
                }).catch(() => {});
            }
        }
    });

    collector.on('end', async () => {
        try {
            await interaction.editReply({
                components: [],
            });
        } catch {
            // The interaction may have expired.
        }
    });
}
