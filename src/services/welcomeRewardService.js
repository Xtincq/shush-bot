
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

    const welcomeWindow = {
        guildId,
        newcomerId,
        channelId,
        expiresAt: Date.now() + WELCOME_WINDOW_MS,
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

    const now = Date.now();

    const activeWindows = [...welcomeWindows.entries()].filter(
        ([, window]) =>
            window.guildId === message.guild.id &&
            window.channelId === message.channel.id &&
            window.expiresAt > now
    );

    for (const [key, window] of activeWindows) {
        // Check again immediately before awarding.
        if (
            welcomeWindows.get(key) !== window ||
            window.expiresAt <= Date.now()
        ) {
            continue;
        }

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
