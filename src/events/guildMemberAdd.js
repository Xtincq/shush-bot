
import { Events, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { getColor, botConfig } from '../config/bot.js';
import { getGuildConfig } from '../services/config/guildConfig.js';
import { getWelcomeConfig, setBirthday as dbSetBirthday } from '../utils/database.js';
import { formatWelcomeMessage } from '../utils/welcome.js';
import { logEvent, EVENT_TYPES } from '../services/loggingService.js';
import { getServerCounters, updateCounter } from '../services/serverstatsService.js';
import { logger } from '../utils/logger.js';

const WELCOME_CHANNEL_ID = '1580451047086751877';

export default {
    name: Events.GuildMemberAdd,
    once: false,

    async execute(member) {
        try {
            const { guild, user } = member;

            const config = await getGuildConfig(member.client, guild.id);
            const welcomeConfig = await getWelcomeConfig(member.client, guild.id);

            // Send welcome message to #general.
            const channel = guild.channels.cache.get(WELCOME_CHANNEL_ID);
            const me = guild.members.me;

            const permissions =
                channel?.isTextBased?.() && me
                    ? channel.permissionsFor(me)
                    : null;

            if (
                permissions?.has([
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.EmbedLinks
                ])
            ) {
                const formatData = { user, guild, member };

                const description = formatWelcomeMessage(
                    `* *         𓂃 ࣪⋆[💌](https://discord.com/assets/a8dd5c5c9f5ecbd9.svg)₊˚ ༘   welcome   to   ノ  **cure**  :0_winter*pxl2:*
* *         \`🍒\`  .°  ： {guild.count}   ◞   [guide](https://discord.com/channels/1565529813417205840/1565584141175619644)   ◞   [help](https://discord.com/channels/1565529813417205840/1571390089525723146) ⠀⠀ **invite**   your   friends   and   say   hi   to  **us!**`,
                    formatData
                );

                const embed = new EmbedBuilder()
                    .setColor('#ffffff')
                    .setDescription(description);

                try {
                    const welcomeMessage = await channel.send({
                        content: user.toString(),
                        embeds: [embed],
                        allowedMentions: {
                            users: [user.id]
                        }
                    });

                    // Delete the welcome message after 10 seconds.
                    const timeout = setTimeout(async () => {
                        try {
                            await welcomeMessage.delete();
                        } catch (error) {
                            logger.debug('Could not delete welcome message:', error);
                        }
                    }, 10_000);

                    if (typeof timeout.unref === 'function') {
                        timeout.unref();
                    }

                } catch (error) {
                    logger.error('Failed to send welcome message:', error);
                }
            } else {
                logger.warn(
                    `Cannot send welcome message in channel ${WELCOME_CHANNEL_ID}: missing permissions or channel unavailable.`
                );
            }

            // Automatic role assignment.
            if (welcomeConfig?.roleIds && welcomeConfig.roleIds.length > 0) {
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
                        thumbnail: user.displayAvatarURL({ dynamic: true }),
                        userId: user.id,
                    }
                });
            } catch (error) {
                logger.debug('Error logging member join:', error);
            }

            // Update server counters.
            try {
                const counters = await getServerCounters(member.client, guild.id);

                for (const counter of counters) {
                    if (
                        counter &&
                        counter.type &&
                        counter.channelId &&
                        counter.enabled !== false
                    ) {
                        await updateCounter(member.client, guild, counter);
                    }
                }
            } catch (error) {
                logger.debug('Error updating counters on member join:', error);
            }

            // Restore birthday data.
            try {
                const backupKey = `guild:${guild.id}:birthdays:left`;
                const backup = (await member.client.db.get(backupKey)) || {};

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
                    await member.client.db.set(backupKey, backup);

                    logger.debug(
                        `Birthday restored for user ${user.id} in guild ${guild.id}`
                    );
                }
            } catch (error) {
                logger.debug('Error restoring birthday on member join:', error);
            }

        } catch (error) {
            logger.error('Error in guildMemberAdd event:', error);
        }
    }
};

async function handleVerification(member, guild, verificationConfig, client) {
    const { autoVerifyOnJoin } = await import('../services/verificationService.js');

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
                criteria: result.criteria
            });
        } else {
            logger.debug('User not auto-verified on join', {
                guildId: guild.id,
                userId: member.id,
                reason: result.reason
            });
        }

    } catch (error) {
        logger.error('Error in auto-verification for member', {
            guildId: guild.id,
            userId: member.id,
            userTag: member.user.tag,
            error: error.message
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
