
import {
    SlashCommandBuilder,
    EmbedBuilder,
    PermissionFlagsBits,
} from 'discord.js';

function isAdminOnly(commandData) {
    const permissions = commandData.default_member_permissions;

    if (!permissions) return false;

    return (
        (BigInt(permissions) & PermissionFlagsBits.Administrator) !== 0n
    );
}

async function handleHelp(client, target, isAdmin) {
    const commands = [...client.commands.values()]
        .filter(command => command.data && command.prefixExecute)
        .map(command => ({
            name: command.data.toJSON().name,
            description:
                command.data.toJSON().description || 'No description available.',
            adminOnly: isAdminOnly(command.data.toJSON()),
        }))
        .filter(command => isAdmin || !command.adminOnly)
        .sort((a, b) => a.name.localeCompare(b.name));

    const description = commands.map(command => {
        return [
            `◦  \`/${command.name}\`  \`,${command.name}\``,
            `*${command.description}*`,
        ].join('\n');
    }).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle('commands')
        .setDescription(
            description || '*No commands are currently available.*'
        );

    if (client.user) {
        embed.setThumbnail(client.user.displayAvatarURL());
    }

    if (target.isChatInputCommand) {
        await target.reply({
            embeds: [embed],
            ephemeral: true,
        });
    } else {
        await target.reply({
            embeds: [embed],
        });
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('View the available bot commands.'),

    category: 'General',

    async execute(interaction, client) {
        const isAdmin = interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
        ) ?? false;

        await handleHelp(client, interaction, isAdmin);
    },

    async prefixExecute(message, client) {
        const isAdmin = message.member?.permissions.has(
            PermissionFlagsBits.Administrator
        ) ?? false;

        await handleHelp(client, message, isAdmin);
    },
};
