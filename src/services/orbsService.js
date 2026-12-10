
const MESSAGE_MILESTONE = 500;
const ORBS_PER_MILESTONE = 30;

// Prevent simultaneous messages from overwriting each other's progress.
const userQueues = new Map();

function getOrbsKey(guildId, userId) {
    return `temp:orbs:${guildId}:${userId}`;
}

export async function getOrbsData(client, guildId, userId) {
    const key = getOrbsKey(guildId, userId);

    const data = await client.db.get(key, null);

    return {
        messages: Math.max(0, Number(data?.messages) || 0),
        balance: Math.max(0, Number(data?.balance) || 0),
        voiceMinutes: Math.max(0, Number(data?.voiceMinutes) || 0),
        welcomes: Math.max(0, Number(data?.welcomes) || 0),
    };
}

export async function recordOrbsMessage(client, guildId, userId) {
    const key = getOrbsKey(guildId, userId);

    const previousTask = userQueues.get(key) || Promise.resolve();

    let result;

    const currentTask = previousTask.catch(() => {}).then(async () => {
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

        const saved = await client.db.set(key, data);

        if (saved === false) {
            throw new Error('Could not save Orbs data.');
        }

        result = {
            messages: data.messages,
            balance: data.balance,
            awarded,
        };
    });

    userQueues.set(key, currentTask);

    try {
        await currentTask;
        return result;
    } finally {
        if (userQueues.get(key) === currentTask) {
            userQueues.delete(key);
        }
    }
}
