
import { logger } from '../utils/logger.js';

const MESSAGE_MILESTONE = 100;
const ORBS_PER_MILESTONE = 10;

const ACTIVE_VOICE_INTERVAL_MS = 60 * 60 * 1000;
const ACTIVE_VOICE_REWARD = 50;

const INACTIVE_VOICE_INTERVAL_MS = 4 * 60 * 60 * 1000;
const INACTIVE_VOICE_REWARD = 75;

const WELCOME_REWARD = 12;

const VOICE_CHECK_INTERVAL_MS = 60 * 1000;

const userQueues = new Map();
const voiceSessions = new Map();
const trackerIntervals = new WeakMap();

function getOrbsKey(guildId, userId) {
    return `temp:orbs:${guildId}:${userId}`;
}

function getSessionKey(guildId, userId) {
    return `${guildId}:${userId}`;
}

async function runForUser(guildId, userId, task) {
    const key = getSessionKey(guildId, userId);
    const previousTask = userQueues.get(key) || Promise.resolve();

    const currentTask = previousTask
        .catch(() => {})
        .then(task);

    userQueues.set(key, currentTask);

    try {
        return await currentTask;
    } finally {
        if (userQueues.get(key) === currentTask) {
            userQueues.delete(key);
        }
    }
}

export async function getOrbsData(client, guildId, userId) {
    const data = await client.db.get(
        getOrbsKey(guildId, userId),
        null
    );

    return {
        messages: Math.max(0, Number(data?.messages) || 0),
        balance: Math.max(0, Number(data?.balance) || 0),
        voiceMinutes: Math.max(0, Number(data?.voiceMinutes) || 0),
        activeVoiceMs: Math.max(0, Number(data?.activeVoiceMs) || 0),
        inactiveVoiceMs: Math.max(0, Number(data?.inactiveVoiceMs) || 0),
        welcomes: Math.max(0, Number(data?.welcomes) || 0),
        welcomeRewardClaims: Array.isArray(data?.welcomeRewardClaims)
            ? data.welcomeRewardClaims.filter(id => typeof id === 'string')
            : [],
    };
}

async function saveOrbsData(client, guildId, userId, data) {
    const saved = await client.db.set(
        getOrbsKey(guildId, userId),
        data
    );

    if (saved === false) {
        throw new Error('Could not save Orbs data.');
    }
}

export async function giveOrbs(client, guildId, userId, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Amount must be a positive whole number.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        data.balance += amount;

        await saveOrbsData(client, guildId, userId, data);

        return {
            awarded: amount,
            balance: data.balance,
        };
    });
}

export async function removeOrbs(client, guildId, userId, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Amount must be a positive whole number.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        const removed = Math.min(data.balance, amount);
        data.balance = Math.max(0, data.balance - amount);

        await saveOrbsData(client, guildId, userId, data);

        return {
            removed,
            balance: data.balance,
        };
    });
}

export async function spendOrbs(client, guildId, userId, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Amount must be a positive whole number.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        if (data.balance < amount) {
            return {
                success: false,
                spent: 0,
                balance: data.balance,
            };
        }

        data.balance -= amount;

        await saveOrbsData(client, guildId, userId, data);

        return {
            success: true,
            spent: amount,
            balance: data.balance,
        };
    });
}
/**
 * Awards the welcome reward once per newcomer for each member.
 */
export async function awardWelcomeOrbs(client, guildId, userId, newcomerId) {
    if (!guildId || !userId || !newcomerId) {
        throw new Error('Missing information for welcome reward.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        if (data.welcomeRewardClaims.includes(newcomerId)) {
            return {
                awarded: 0,
                balance: data.balance,
                alreadyClaimed: true,
            };
        }

        data.balance += WELCOME_REWARD;
        data.welcomeRewardClaims.push(newcomerId);

        await saveOrbsData(client, guildId, userId, data);

        logger.info(
            `User ${userId} earned ${WELCOME_REWARD} welcome Orbs for welcoming ${newcomerId}.`
        );

        return {
            awarded: WELCOME_REWARD,
            balance: data.balance,
            alreadyClaimed: false,
        };
    });
}

export async function recordOrbsMessage(client, guildId, userId) {
    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        const oldMilestones = Math.floor(
            data.messages / MESSAGE_MILESTONE
        );

        data.messages += 1;

        const newMilestones = Math.floor(
            data.messages / MESSAGE_MILESTONE
        );

        const awarded = (newMilestones - oldMilestones)
            * ORBS_PER_MILESTONE;

        data.balance += awarded;

        await saveOrbsData(client, guildId, userId, data);

        return {
            messages: data.messages,
            balance: data.balance,
            awarded,
        };
    });
}

function getVoiceMode(state) {
    if (
        state.selfMute ||
        state.serverMute ||
        state.selfDeaf ||
        state.serverDeaf
    ) {
        return 'inactive';
    }

    return 'active';
}

function isEligibleVoiceState(state) {
    return Boolean(
        state.channel &&
        state.channel.id !== state.guild.afkChannelId &&
        state.member &&
        !state.member.user.bot
    );
}

async function addVoiceTime(client, guildId, userId, session, now) {
    const elapsed = Math.max(0, now - session.lastUpdated);

    if (elapsed === 0) return null;

    const data = await getOrbsData(client, guildId, userId);

    let awarded = 0;

    if (session.mode === 'active') {
        data.activeVoiceMs += elapsed;

        const rewards = Math.floor(
            data.activeVoiceMs / ACTIVE_VOICE_INTERVAL_MS
        );

        if (rewards > 0) {
            awarded += rewards * ACTIVE_VOICE_REWARD;
            data.activeVoiceMs %= ACTIVE_VOICE_INTERVAL_MS;
        }
    } else {
        data.inactiveVoiceMs += elapsed;

        const rewards = Math.floor(
            data.inactiveVoiceMs / INACTIVE_VOICE_INTERVAL_MS
        );

        if (rewards > 0) {
            awarded += rewards * INACTIVE_VOICE_REWARD;
            data.inactiveVoiceMs %= INACTIVE_VOICE_INTERVAL_MS;
        }
    }

    data.balance += awarded;

    await saveOrbsData(client, guildId, userId, data);

    return {
        balance: data.balance,
        awarded,
    };
}

export async function updateOrbsVoiceState(oldState, newState, client) {
    const member = newState.member || oldState.member;

    if (!member || member.user.bot) return null;

    const guildId = newState.guild.id;
    const userId = member.id;
    const sessionKey = getSessionKey(guildId, userId);

    return runForUser(guildId, userId, async () => {
        const now = Date.now();
        const previousSession = voiceSessions.get(sessionKey);

        let result = null;

        if (previousSession) {
            result = await addVoiceTime(
                client,
                guildId,
                userId,
                previousSession,
                now
            );
        }

        if (isEligibleVoiceState(newState)) {
            voiceSessions.set(sessionKey, {
                mode: getVoiceMode(newState),
                lastUpdated: now,
            });
        } else {
            voiceSessions.delete(sessionKey);
        }

        return result;
    });
}

async function checkpointVoiceSessions(client) {
    const sessions = [...voiceSessions.entries()];

    for (const [sessionKey, session] of sessions) {
        const [guildId, userId] = sessionKey.split(':');

        try {
            await runForUser(guildId, userId, async () => {
                const currentSession = voiceSessions.get(sessionKey);

                if (currentSession !== session) return;

                const now = Date.now();

                const result = await addVoiceTime(
                    client,
                    guildId,
                    userId,
                    currentSession,
                    now
                );

                currentSession.lastUpdated = now;

                if (result?.awarded > 0) {
                    logger.info(
                        `User ${userId} earned ${result.awarded} voice Orbs. Balance: ${result.balance}`
                    );
                }
            });
        } catch (error) {
            logger.error(
                `Failed to update voice Orbs for ${userId}:`,
                error
            );
        }
    }
}

export function startOrbsVoiceTracker(client) {
    if (trackerIntervals.has(client)) return;

    const now = Date.now();

    for (const guild of client.guilds.cache.values()) {
        for (const state of guild.voiceStates.cache.values()) {
            if (!isEligibleVoiceState(state)) continue;

            const sessionKey = getSessionKey(
                guild.id,
                state.id
            );

            voiceSessions.set(sessionKey, {
                mode: getVoiceMode(state),
                lastUpdated: now,
            });
        }
    }

    const interval = setInterval(() => {
        checkpointVoiceSessions(client);
    }, VOICE_CHECK_INTERVAL_MS);

    trackerIntervals.set(client, interval);

    logger.info('Orbs voice tracker started.');
}
