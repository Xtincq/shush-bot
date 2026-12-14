
import { logger } from '../utils/logger.js';
import { awardWelcomeOrbs } from './orbsService.js';

const WELCOME_CHANNEL_ID = '1580451047086751877';
const WELCOME_WINDOW_MS = 10_000;

const welcomeWindows = new Map();

function getWindowKey(guildId, newcomerId) {
    return `${guildId}:${newcomerId}`;
}

export function openWelcomeRewardWindow(guildId, newcomerId, channelId) {
    if (channelId !== WELCOME_CHANNEL_ID) {
        return;
    }

    const key = getWindowKey(guildId, newcomerId);
    const openedAt = Date.now();

    const welcomeWindow = {
        guildId,
        newcomerId,
        channelId,
        openedAt,
        expiresAt: openedAt + WELCOME_WINDOW_MS,
    };

    welcomeWindows.set(key, welcomeWindow);

    logger.info(
        `Welcome reward window opened for newcomer ${newcomerId}.`
    );

    setTimeout(() => {
        if (welcomeWindows.get(key) === welcomeWindow) {
            welcomeWindows.delete(key);

            logger.debug(
                `Welcome reward window closed for newcomer ${newcomerId}.`
            );
        }
    }, WELCOME_WINDOW_MS);
}

export async function checkWelcomeReward(message, client) {
    if (
        !message.guild ||
        message.author.bot ||
        message.channel.id !== WELCOME_CHANNEL_ID
    ) {
        return;
    }

    const content = message.content.trim().toLowerCase();

    if (content !== 'welcome' && content !== 'welc') {
        return;
    }

    const messageTime = message.createdTimestamp;

    const activeWindows = [...welcomeWindows.values()].filter(window =>
        window.guildId === message.guild.id &&
        window.channelId === message.channel.id &&
        messageTime >= window.openedAt &&
        messageTime < window.expiresAt
    );

    for (const window of activeWindows) {
        try {
            const result = await awardWelcomeOrbs(
                client,
                message.guild.id,
                message.author.id,
                window.newcomerId
            );

            if (result.awarded > 0) {
                logger.info(
                    `User ${message.author.id} silently received ${result.awarded} welcome Orbs.`
                );
            }
        } catch (error) {
            logger.error(
                `Failed to award welcome Orbs to ${message.author.id}:`,
                error
            );
        }
    }
}
