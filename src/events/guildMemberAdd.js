
import {
    Events,
    EmbedBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { getGuildConfig } from '../services/config/guildConfig.js';

import {
    getWelcomeConfig,
    setBirthday as dbSetBirthday,
} from '../utils/database.js';

import { formatWelcomeMessage } from '../utils/welcome.js';

import {
    logEvent,
    EVENT_TYPES,
} from '../services/loggingService.js';

import {
    getServerCounters,
    updateCounter,
} from '../services/serverstatsService.js';

import { openWelcomeRewardWindow } from '../services/welcomeRewardService.js';
import { logger } from '../utils/logger.js';

const DEFAULT_WELCOME_CHANNEL_ID = '1583654890129850418';

const DEFAULT_WELCOME_MESSAGE =
    '𓂃 ࣪⋆:love_letter:₊˚ ༘   welcome   to   ノ  **cure**  <a:0_winter_pxl2:1581844609172986502>\n\n<:emoji_225:1581856273022980256>  .°  ： {guild.count}   ◞   [guide](https://discord.com/channels/1565529813417205840/1565584141175619644) ◞ [help](https://discord.com/channels/1565529813417205840/1571390089525723146)\n\n> **invite**   your   friends   and   say   hi   to  **__us!__**';

function isValidHttpUrl(value) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol);
    } catch {
        return false;
    }
}


function buildWelcomeEmbed(welcomeConfig, user, guild) {
    const embedConfig = welcomeConfig?.welcomeEmbed || {};

    const description = formatWelcomeMessage(
        welcomeConfig?.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
        { user, guild }
    );

    const embed = new EmbedBuilder()
        .setColor(embedConfig.color || '#ffffff')
        .setDescription(description);

    if (embedConfig.title?.trim()) {
        embed.setTitle(
            formatWelcomeMessage(embedConfig.title, { user, guild })
        );
    }

    const footerText = embedConfig.footer?.trim() || '';
    const footerIcon = embedConfig.footerIcon?.trim() || '';

    if (footerText || (footerIcon && isValidHttpUrl(footerIcon))) {
        embed.setFooter({
            text: footerText
                ? formatWelcomeMessage(footerText, { user, guild })
                : '\u200B',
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
                })
            );
        }
    }

    if (
        welcomeConfig?.welcomeImage &&
        isValidHttpUrl(welcomeConfig.welcomeImage)
    ) {
        embed.setImage(welcomeConfig.welcomeImage);
    }

    return embed;
}

export default {
    name: Events.GuildMemberAdd,
    once: false,

    async execute(member) {
        try {
            const { guild, user } = member;

            const config = await getGuildConfig(
                member.client,
                guild.id
            );

            const welcomeConfig = await getWelcomeConfig(
                member.client,
                guild.id
            );

            logger.info(
                `guildMemberAdd triggered for ${user.tag} (${user.id})`
            );

            // Send the configured welcome message.
            try {
                const welcomeChannelId =
                    welcomeConfig?.channelId ||
                    DEFAULT_WELCOME_CHANNEL_ID;

                const channel = await guild.channels.fetch(
                    welcomeChannelId
                );

                const me = guild.members.me ??
                    await guild.members.fetchMe();

                if (!channel || !channel.isTextBased() || !channel.send) {
                    logger.warn(
                        `Welcome channel ${welcomeChannelId} was not found or is not text-based.`
                    );
                } else {
                    const permissions = channel.permissionsFor(me);

                    if (
                        !permissions?.has([
                            PermissionFlagsBits.ViewChannel,
                            PermissionFlagsBits.SendMessages,
                            PermissionFlagsBits.EmbedLinks,
                        ])
                    ) {
                        logger.warn(
                            `Bot is missing permissions in welcome channel ${welcomeChannelId}.`
                        );
                    } else {
                        const embed = buildWelcomeEmbed(
                            welcomeConfig,
                            user,
                            guild
                        );

                        const shouldPing =
                            welcomeConfig?.welcomeSetupComplete === true
                                ? welcomeConfig.welcomePing === true
                                : true;

                        const customContent = welcomeConfig?.welcomeContent
                            ? formatWelcomeMessage(
                                welcomeConfig.welcomeContent,
                                { user, guild }
                            )
                            : '';

                        // Always include the new member's mention when ping is enabled.
                        const messageContent = [
                            shouldPing ? user.toString() : '',
                            customContent,
                        ]
                            .filter(Boolean)
                            .join('\n');

                        const welcomeMessage = await channel.send({
                            content: messageContent || undefined,
                            embeds: [embed],
                            allowedMentions: {
                                users: shouldPing ? [user.id] : [],
                            },
                        });

                        openWelcomeRewardWindow(
                            guild.id,
                            user.id,
                            channel.id
                        );

                        logger.info(
                            `Welcome message sent for ${user.tag}.`
                        );

                        // Always delete the welcome message after 10 seconds.
                        setTimeout(async () => {
                            try {
                                await welcomeMessage.delete();

                                logger.info(
                                    `Welcome message deleted for ${user.tag}.`
                                );
                            } catch (error) {
                                logger.warn(
                                    'Could not delete welcome message:',
                                    error
                                );
                            }
                        }, 10_000);
                    }
                }
            } catch (error) {
                logger.error(
                    'Welcome message failed:',
                    error
                );
            }

            // Automatic role assignment.
            if (
                welcomeConfig?.roleIds &&
                welcomeConfig.roleIds.length > 0
            ) {
                const delay = welcomeConfig.autoRoleDelay || 0;
                const singleRoleId = welcomeConfig.roleIds[0];

                if (delay > 0) {
                    const timeout = setTimeout(async () => {
                        const role = guild.roles.cache.get(singleRoleId);

                        if (role) {
                            await assignRoleSafely(member, role);
                        }
                    }, delay * 1000);

                    if (typeof timeout.unref === 'function') {
                        timeout.unref();
                    }
                } else {
                    const role = guild.roles.cache.get(singleRoleId);

                    if (role) {
                        await assignRoleSafely(member, role);
                    }
                }
            }

            // Verification.
            if (
                config?.verification?.enabled ||
                config?.verification?.autoVerify?.enabled
            ) {
                await handleVerification(
                    member,
                    guild,
                    config.verification,
                    member.client
                );
            }

            // Member join logging.
            try {
                await logEvent({
                    client: member.client,
                    guildId: guild.id,
                    eventType: EVENT_TYPES.MEMBER_JOIN,
                    data: {
                        title: 'User joined',
                        lines: [
                            `**User:** ${user.toString()} (${user.displayName !== user.username ? `@${user.displayName}` : user.tag})`,
                            `**ID:** \`${user.id}\``,
                            `**Created:** <t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
                            `**Members:** ${guild.memberCount}`,
                        ],
                        quoted: false,
                        thumbnail: user.displayAvatarURL({
                            dynamic: true,
                        }),
                        userId: user.id,
                    },
                });
            } catch (error) {
                logger.debug(
                    'Error logging member join:',
                    error
                );
            }

            // Update server counters.
            try {
                const counters = await getServerCounters(
                    member.client,
                    guild.id
                );

                for (const counter of counters) {
                    if (
                        counter &&
                        counter.type &&
                        counter.channelId &&
                        counter.enabled !== false
                    ) {
                        await updateCounter(
                            member.client,
                            guild,
                            counter
                        );
                    }
                }
            } catch (error) {
                logger.debug(
                    'Error updating counters on member join:',
                    error
                );
            }

            // Restore birthday data.
            try {
                const backupKey = `guild:${guild.id}:birthdays:left`;

                const backup =
                    (await member.client.db.get(backupKey)) || {};

                if (backup[user.id]) {
                    const { month, day } = backup[user.id];

                    await dbSetBirthday(
                        member.client,
                        guild.id,
                        user.id,
                        month,
                        day
                    );

                    delete backup[user.id];

                    await member.client.db.set(
                        backupKey,
                        backup
                    );

                    logger.debug(
                        `Birthday restored for user ${user.id} in guild ${guild.id}`
                    );
                }
            } catch (error) {
                logger.debug(
                    'Error restoring birthday on member join:',
                    error
                );
            }

        } catch (error) {
            logger.error(
                'Error in guildMemberAdd event:',
                error
            );
        }
    },
};

async function handleVerification(
    member,
    guild,
    verificationConfig,
    client
) {
    const { autoVerifyOnJoin } = await import(
        '../services/verificationService.js'
    );

    try {
        const result = await autoVerifyOnJoin(
            client,
            guild,
            member,
            verificationConfig
        );

        if (result.autoVerified) {
            logger.info('User auto-verified on join', {
                guildId: guild.id,
                userId: member.id,
                userTag: member.user.tag,
                roleName: result.roleName,
                criteria: result.criteria,
            });
        } else {
            logger.debug('User not auto-verified on join', {
                guildId: guild.id,
                userId: member.id,
                reason: result.reason,
            });
        }

    } catch (error) {
        logger.error('Error in auto-verification for member', {
            guildId: guild.id,
            userId: member.id,
            userTag: member.user.tag,
            error: error.message,
        });
    }
}

async function assignRoleSafely(member, role) {
    try {
        await member.roles.add(role);
    } catch (error) {
        logger.warn(
            `Failed to assign role ${role.id} to member ${member.id}:`,
            error
        );
    }
}
