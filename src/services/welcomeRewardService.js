
import { logger } from '../utils/logger.js';
import { awardWelcomeOrbs } from './orbsService.js';

const WELCOME_WINDOW_MS = 15_000;

const welcomeWindows = new Map();

function getWindowKey(guildId, newcomerId) {
    return `${guildId}:${newcomerId}`;
}

export function openWelcomeRewardWindow(
    guildId,
    newcomerId,
    channelId
) {
    if (!guildId || !newcomerId || !channelId) {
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
        `Welcome reward window opened for newcomer ${newcomerId} in channel ${channelId}.`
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
        !message.channel
    ) {
        return;
    }

    const content = message.content.trim().toLowerCase();

    if (content !== 'welcome' && content !== 'welc') {
        return;
    }

    const currentTime = Date.now();

    const activeWindows = [...welcomeWindows.values()].filter(window =>
        window.guildId === message.guild.id &&
        window.channelId === message.channel.id &&
        currentTime < window.expiresAt
    );

    logger.info(
        `Welcome reward check: ${message.author.id} said "${content}". Matching windows: ${activeWindows.length}.`
    );

    for (const window of activeWindows) {
        try {
            const result = await awardWelcomeOrbs(
                client,
                message.guild.id,
                message.author.id,
                window.newcomerId
            );

            logger.info(
                `Welcome reward result for ${message.author.id}: ${result.awarded} cherries awarded. Already claimed: ${Boolean(result.alreadyClaimed)}. Blacklisted: ${Boolean(result.blacklisted)}.`
            );
        } catch (error) {
            logger.error(
                `Failed to award welcome reward to ${message.author.id}:`,
                error
            );
        }
    }
}
