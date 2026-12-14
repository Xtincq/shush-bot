
import { Events } from 'discord.js';
import { logger } from '../utils/logger.js';
import { parsePrefixCommand } from '../utils/prefixParser.js';
import {
    supportsPrefixExecution,
    executePrefixCommand,
    resolvePrefixAccessKey
} from '../utils/messageAdapter.js';
import { resolveCommandAlias } from '../config/commands/commandAliases.js';
import { getGuildConfig } from '../services/config/guildConfig.js';
import {
    getCommandPrefix,
    getBotMessage,
    isBotOwner,
    isCommandCategoryEnabled,
    isMaintenanceMode
} from '../config/bot.js';
import {
    enforceAbuseProtection,
    formatCooldownDuration
} from '../utils/abuseProtection.js';
import { createEmbed } from '../utils/embeds.js';
import { isCommandEnabled } from '../services/commandAccessService.js';
import { recordOrbsMessage } from '../services/orbsService.js';
import { checkWelcomeReward } from '../services/welcomeRewardService.js';

export default {
    name: Events.MessageCreate,

    async execute(message, client) {
        try {
            if (message.author.bot || !message.guild) {
                return;
            }

            // Record message activity for the Orbs system.
            try {
                const orbResult = await recordOrbsMessage(
                    client,
                    message.guild.id,
                    message.author.id
                );

                if (orbResult.awarded > 0) {
                    logger.info(
                        `${message.author.tag} earned ${orbResult.awarded} Orbs! Total: ${orbResult.balance}`
                    );
                }
            } catch (error) {
                logger.error('Error recording Orbs message:', error);
            }

            // Check for silent welcome rewards.
            try {
                await checkWelcomeReward(message, client);
            } catch (error) {
                logger.error('Error checking welcome reward:', error);
            }

            // Handle enabled prefix commands.
            await handlePrefixCommand(message, client);

        } catch (error) {
            logger.error('Error in messageCreate event:', error);
        }
    }
};


async function handlePrefixCommand(message, client) {
    try {
        const guildConfig = await getGuildConfig(client, message.guild.id);
        const prefix = guildConfig?.prefix || getCommandPrefix();

        const parsed = parsePrefixCommand(message.content, prefix);

        if (!parsed) {
            return;
        }

        const { commandName, args } = parsed;
        const resolvedCommandName = resolveCommandAlias(commandName);

        const command = client.commands.get(resolvedCommandName);

        if (!command) {
            return;
        }

        const isHelpCommand = resolvedCommandName === 'help';

        if (isMaintenanceMode() && !isBotOwner(message.author.id)) {
            await message.channel.send({
                embeds: [
                    createEmbed({
                        title: 'Maintenance Mode',
                        description: getBotMessage('maintenanceMode'),
                        color: 'warning',
                    })
                ],
            }).catch(() => {});

            return;
        }

        // Help is always available, regardless of category settings.
        if (
            !isHelpCommand &&
            !isCommandCategoryEnabled(command.category)
        ) {
            await message.channel.send({
                embeds: [
                    createEmbed({
                        title: 'Feature Disabled',
                        description: getBotMessage('commandDisabled'),
                        color: 'error',
                    })
                ],
            }).catch(() => {});

            return;
        }

        if (!supportsPrefixExecution(command)) {
            return;
        }

        // Help is also exempt from individual command restrictions.
        if (
            !isHelpCommand &&
            !(await isCommandEnabled(
                client,
                message.guild.id,
                resolvePrefixAccessKey(command.data, args),
                command.category
            ))
        ) {
            const embed = createEmbed({
                title: 'Command Disabled',
                description: 'This command has been disabled for this server.',
                color: 'error',
            });

            await message.channel.send({ embeds: [embed] }).catch(() => {});

            return;
        }

        const mockInteractionForProtection = {
            guildId: message.guild.id,
            user: message.author,
        };

        const abuseProtection = await enforceAbuseProtection(
            mockInteractionForProtection,
            command,
            resolvedCommandName
        );

        if (!abuseProtection.allowed) {
            const formattedCooldown = formatCooldownDuration(
                abuseProtection.remainingMs
            );

            const embed = createEmbed({
                title: 'Command Cooldown',
                description: `This command is on cooldown. Please wait ${formattedCooldown} before trying again.`,
                color: 'error',
            });

            await message.channel.send({ embeds: [embed] }).catch(() => {});

            return;
        }

        await executePrefixCommand(
            command,
            message,
            args,
            client,
            prefix,
            await getGuildConfig(client, message.guild.id)
        );

    } catch (error) {
        logger.error('Error handling prefix command:', error);
    }
}
