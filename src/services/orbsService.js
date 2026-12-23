import { logger } from '../utils/logger.js';

const MESSAGE_MILESTONE = 100;
const ORBS_PER_MILESTONE = 5;

const ACTIVE_VOICE_INTERVAL_MS = 60 * 60 * 1000;
const ACTIVE_VOICE_REWARD = 15;

const INACTIVE_VOICE_INTERVAL_MS = 4 * 60 * 60 * 1000;
const INACTIVE_VOICE_REWARD = 10;

const WELCOME_REWARD = 5;
const BOOST_REWARD = 75;

const VOICE_CHECK_INTERVAL_MS = 60 * 1000;

const userQueues = new Map();
const voiceSessions = new Map();
const trackerIntervals = new WeakMap();

function getOrbsKey(guildId, userId) {
    return `temp:orbs:${guildId}:${userId}`;
}

function getCherryBlacklistKey(guildId, userId) {
    return `temp:cherries:blacklist:${guildId}:${userId}`;
}

export async function isCherryBlacklisted(client, guildId, userId) {
    const result = await client.db.get(
        getCherryBlacklistKey(guildId, userId),
        false
    );

    return result === true;
}

export async function setCherryBlacklist(
    client,
    guildId,
    userId,
    blacklisted
) {
    const saved = await client.db.set(
        getCherryBlacklistKey(guildId, userId),
        Boolean(blacklisted)
    );

    if (saved === false) {
        throw new Error('Could not update cherry blacklist.');
    }

    return Boolean(blacklisted);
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

    const balance = Math.max(0, Number(data?.balance) || 0);
    const hasLifetimeEarned =
        data &&
        Object.prototype.hasOwnProperty.call(data, 'lifetimeEarned') &&
        Number.isFinite(Number(data.lifetimeEarned)) &&
        Number(data.lifetimeEarned) >= 0;

    return {
        messages: Math.max(0, Number(data?.messages) || 0),
        balance,
        // Existing users start with their current balance as their initial
        // lifetime total. Future rewards are added permanently.
        lifetimeEarned: hasLifetimeEarned
            ? Math.floor(Number(data.lifetimeEarned))
            : balance,
        voiceMinutes: Math.max(0, Number(data?.voiceMinutes) || 0),
        activeVoiceMs: Math.max(0, Number(data?.activeVoiceMs) || 0),
        inactiveVoiceMs: Math.max(0, Number(data?.inactiveVoiceMs) || 0),
        welcomes: Math.max(0, Number(data?.welcomes) || 0),
        welcomeRewardClaims: Array.isArray(data?.welcomeRewardClaims)
            ? data.welcomeRewardClaims.filter(
                (id) => typeof id === 'string'
            )
            : [],
        boostRewardClaims: Array.isArray(data?.boostRewardClaims)
            ? data.boostRewardClaims.filter(
                (id) => typeof id === 'string'
            )
            : [],
    };
}

/**
 * Awards cherries once for each individual server boost notification.
 */
export async function awardBoostOrbs(
    client,
    guildId,
    userId,
    boostMessageId
) {
    if (!guildId || !userId || !boostMessageId) {
        throw new Error('Missing information for boost reward.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        if (data.boostRewardClaims.includes(boostMessageId)) {
            return {
                awarded: 0,
                balance: data.balance,
                alreadyClaimed: true,
            };
        }

        if (await isCherryBlacklisted(client, guildId, userId)) {
            data.boostRewardClaims.push(boostMessageId);
            await saveOrbsData(client, guildId, userId, data);

            return {
                awarded: 0,
                balance: data.balance,
                alreadyClaimed: true,
                blacklisted: true,
            };
        }

        data.balance += BOOST_REWARD;
        data.lifetimeEarned += BOOST_REWARD;
        data.boostRewardClaims.push(boostMessageId);

        await saveOrbsData(client, guildId, userId, data);

        logger.info(
            `User ${userId} earned ${BOOST_REWARD} cherries for a server boost.`
        );

        return {
            awarded: BOOST_REWARD,
            balance: data.balance,
            alreadyClaimed: false,
        };
    });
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

export async function resetOrbs(client, guildId, userId) {
    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        data.balance = 0;
        data.lifetimeEarned = 0;

        await saveOrbsData(client, guildId, userId, data);

        return true;
    });
}

export async function resetAllOrbs(client, guildId) {
    const prefix = `temp:orbs:${guildId}:`;
    const keys = await client.db.list(prefix);

    if (!Array.isArray(keys)) {
        throw new Error('Could not retrieve cherry records.');
    }

    let resetCount = 0;

    for (const key of keys) {
        const match = key.match(
            new RegExp(`^temp:orbs:${guildId}:(\\d+)$`)
        );

        if (!match) continue;

        const userId = match[1];

        await runForUser(guildId, userId, async () => {
            const data = await getOrbsData(client, guildId, userId);

            data.balance = 0;
            data.lifetimeEarned = 0;

            await saveOrbsData(client, guildId, userId, data);
        });

        resetCount++;
    }

    return resetCount;
}

export async function giveOrbs(client, guildId, userId, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Amount must be a positive whole number.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        data.balance += amount;
        data.lifetimeEarned += amount;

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
 * Creates a shop order and deducts Orbs inside the user's existing queue.
 * Checks for an existing order before charging to prevent duplicate
 * purchases using the same confirmation token.
 */
export async function purchaseOrbsWithOrder(
    client,
    guildId,
    userId,
    amount,
    createOrder,
    markPending,
    findExistingOrder = null
) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Amount must be a positive whole number.');
    }

    if (
        typeof createOrder !== 'function' ||
        typeof markPending !== 'function' ||
        (
            findExistingOrder !== null &&
            typeof findExistingOrder !== 'function'
        )
    ) {
        throw new Error('Shop purchase callbacks are invalid.');
    }

    return runForUser(guildId, userId, async () => {
        const data = await getOrbsData(client, guildId, userId);

        // Check for an existing order inside the user's queue.
        if (findExistingOrder) {
            const existingOrder = await findExistingOrder();

            if (existingOrder) {
                return {
                    success: existingOrder.status === 'pending',
                    status: existingOrder.status,
                    order: existingOrder,
                    spent: 0,
                    balance: data.balance,
                    duplicate: true,
                    needsReview: existingOrder.status !== 'pending',
                };
            }
        }

        if (data.balance < amount) {
            return {
                success: false,
                reason: 'insufficient_balance',
                spent: 0,
                balance: data.balance,
            };
        }

        // Create the persistent processing order first.
        const order = await createOrder();

        if (!order) {
            throw new Error('Could not create the shop order.');
        }

        const originalBalance = data.balance;
        data.balance -= amount;

        try {
            await saveOrbsData(client, guildId, userId, data);
        } catch (error) {
            // The database write may have succeeded despite the error.
            // Leave the order for staff review instead of retrying.
            logger.error(
                `Could not confirm Orbs deduction for shop order ${order.id}:`,
                error
            );

            return {
                success: false,
                reason: 'needs_review',
                order,
                balance: originalBalance,
                needsReview: true,
            };
        }

        // Deduction succeeded. Mark the order as pending.
        try {
            const updatedOrder = await markPending(order);

            return {
                success: true,
                status: 'pending',
                order: updatedOrder || order,
                spent: amount,
                balance: data.balance,
                needsReview: false,
            };
        } catch (error) {
            // Payment succeeded, but the order needs staff review.
            logger.error(
                `Shop order ${order.id} was paid but could not be marked pending:`,
                error
            );

            return {
                success: true,
                status: 'processing',
                order,
                spent: amount,
                balance: data.balance,
                needsReview: true,
            };
        }
    });
}

/**
 * Awards the welcome reward once per newcomer for each member.
 */
export async function awardWelcomeOrbs(
    client,
    guildId,
    userId,
    newcomerId
) {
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

        if (await isCherryBlacklisted(client, guildId, userId)) {
            data.welcomeRewardClaims.push(newcomerId);
            await saveOrbsData(client, guildId, userId, data);

            return {
                awarded: 0,
                balance: data.balance,
                alreadyClaimed: true,
                blacklisted: true,
            };
        }

        data.balance += WELCOME_REWARD;
        data.lifetimeEarned += WELCOME_REWARD;
        data.welcomeRewardClaims.push(newcomerId);

        await saveOrbsData(client, guildId, userId, data);

        logger.info(
            `User ${userId} earned ${WELCOME_REWARD} welcome cherries for welcoming ${newcomerId}.`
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

        let awarded = (newMilestones - oldMilestones)
            * ORBS_PER_MILESTONE;

        if (await isCherryBlacklisted(client, guildId, userId)) {
            awarded = 0;
        }

        data.balance += awarded;
        data.lifetimeEarned += awarded;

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

    // Do not count voice time earned while blacklisted.
    if (await isCherryBlacklisted(client, guildId, userId)) {
        return {
            awarded: 0,
            blacklisted: true,
        };
    }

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
    data.lifetimeEarned += awarded;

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
