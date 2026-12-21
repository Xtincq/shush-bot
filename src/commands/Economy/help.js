import {
    SlashCommandBuilder,
    EmbedBuilder,
    PermissionFlagsBits,
} from 'discord.js';

const HIDDEN_COMMANDS = new Set([
    'suyu',
    'evvy',
    'orange',
    'christina',
    'help',
    'uwuify',
    'setupwelcome',
    'testboost',
]);

const CUSTOM_DESCRIPTIONS = {
    cblacklist: 'Blacklists the user from earning Cherries.',
    cunblacklist: 'Unblacklists the user from earning Cherries.',
};

async function handleHelp(target) {
    const client = target.client;

    const isPrefix = typeof target.isChatInputCommand !== 'function';

    const isAdmin = isPrefix
        ? target.member?.permissions.has(PermissionFlagsBits.Administrator) ?? false
        : target.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;

    const commands = [...client.commands.values()]
        .filter(command => command.data)
        .filter(command => !HIDDEN_COMMANDS.has(command.data.toJSON().name))
        .filter(command => isPrefix
            ? typeof command.prefixExecute === 'function'
            : true
        )
        .map(command => {
            const data = command.data.toJSON();

            return {
                name: data.name,
                description: CUSTOM_DESCRIPTIONS[data.name] || data.description || 'No description available.',
                adminOnly: data.name === 'setupwelcome' || (
                    data.default_member_permissions
                        ? (
                            BigInt(data.default_member_permissions) &
                            PermissionFlagsBits.Administrator
                        ) !== 0n
                        : false
                ),
            };
        })
        .filter(command => isAdmin || !command.adminOnly)
        .sort((a, b) => a.name.localeCompare(b.name));

    const description = commands.map(command => {
        return [
            `<:circle:1583779394139324516>  \`/${command.name}\`  \`,${command.name}\``,
            `*${command.description}*`,
        ].join('\n');
    }).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle('commands')
        .setDescription(
            description || '*No commands are currently available.*'
        )
        .setThumbnail('https://cdn.discordapp.com/attachments/1574165910237872168/1582438157138530587/VideoToGif_GIF.gif?ex=6b275d20&is=6b260ba0&hm=56cd2b8f387f57556be4391c7ee588afdda95c91668cc1b79f034a05442d218b');

    if (isPrefix) {
        await target.reply({ embeds: [embed] });
    } else {
        await target.reply({
            embeds: [embed],
            ephemeral: true,
        });
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('View available bot commands.'),

    category: 'General',

    async execute(interaction) {
        await handleHelp(interaction);
    },

    async prefixExecute(message) {
        await handleHelp(message);
    },
};
