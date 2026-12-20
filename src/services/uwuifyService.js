
const UWUIFY_PREFIX = (guildId) =>
    `guild:${guildId}:uwuify:`;

function getMemberKey(guildId, userId) {
    return `${UWUIFY_PREFIX(guildId)}${userId}`;
}

function requireDatabase(client) {
    if (
        !client?.db ||
        typeof client.db.get !== 'function' ||
        typeof client.db.set !== 'function' ||
        typeof client.db.delete !== 'function' ||
        typeof client.db.isAvailable !== 'function' ||
        !client.db.isAvailable()
    ) {
        throw new Error('Persistent database storage is unavailable.');
    }
}

export async function isUwuifyEnabled(client, guildId, userId) {
    requireDatabase(client);

    const result = await client.db.get(
        getMemberKey(guildId, userId),
        null
    );

    return result === true || result?.enabled === true;
}

export async function setUwuifyEnabled(
    client,
    guildId,
    userId,
    enabled
) {
    requireDatabase(client);

    const key = getMemberKey(guildId, userId);

    if (enabled) {
        const saved = await client.db.set(key, {
            enabled: true,
            updatedAt: Date.now(),
        });

        if (saved === false) {
            throw new Error('Could not enable uwu mode.');
        }

        return true;
    }

    if (typeof client.db.delete === 'function') {
        await client.db.delete(key);
    } else {
        await client.db.set(key, {
            enabled: false,
            updatedAt: Date.now(),
        });
    }

    return false;
}
