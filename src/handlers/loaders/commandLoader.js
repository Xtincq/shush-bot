
import { readdir } from 'fs/promises';
import { join, dirname, relative } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Collection } from 'discord.js';
import { logger } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Only commands listed here will be loaded.
const ENABLED_COMMANDS = new Set([
    'cherries',
    'cgive',
    'cremove',
    'help',
    'shop',
    'corder',
    'evvy',
    'suyu',
    'christina',
    'orange',
    'uwuify',
    'testboost',
    'cblacklist',
    'cunblacklist',
]);

// These commands work with the comma prefix only.
// They will not be registered as slash commands.
const PREFIX_ONLY_COMMANDS = new Set([
    'evvy',
    'suyu',
    'christina',
    'orange',
    'cblacklist',
    'cunblacklist',
]);

// Recursively find command files.
// The modules folder is intentionally ignored.
async function getCommandFiles(directory) {
    const entries = await readdir(directory, {
        withFileTypes: true,
    });

    const files = [];

    for (const entry of entries) {
        const fullPath = join(directory, entry.name);

        if (entry.isDirectory()) {
            if (entry.name.toLowerCase() === 'modules') {
                continue;
            }

            const nestedFiles = await getCommandFiles(fullPath);
            files.push(...nestedFiles);
        } else if (
            entry.isFile() &&
            entry.name.endsWith('.js')
        ) {
            files.push(fullPath);
        }
    }

    return files;
}

// Load enabled commands into the client.
export async function loadCommands(client) {
    const commandsPath = join(__dirname, '../../commands');

    client.commands = new Collection();

    const commandFiles = await getCommandFiles(commandsPath);

    for (const filePath of commandFiles) {
        try {
            const fileUrl = pathToFileURL(filePath).href;
            const imported = await import(fileUrl);
            const command = imported.default;

            if (!command || !command.data || !command.execute) {
                logger.warn(
                    `Skipping invalid command file: ${relative(commandsPath, filePath)}`
                );
                continue;
            }

            const commandName = command.data.name;

            if (!commandName) {
                logger.warn(
                    `Skipping command without a name: ${relative(commandsPath, filePath)}`
                );
                continue;
            }

            if (!ENABLED_COMMANDS.has(commandName)) {
                continue;
            }

            if (client.commands.has(commandName)) {
                logger.warn(
                    `Duplicate command ignored: ${commandName}`
                );
                continue;
            }

            command.category = relative(
                commandsPath,
                dirname(filePath)
            );

            command.filePath = filePath;

            client.commands.set(commandName, command);

            logger.info(`Loaded command: ${commandName}`);
        } catch (error) {
            logger.error(
                `Failed to load command file ${filePath}: ${error.message}`
            );
        }
    }

    logger.info(`Commands loaded: ${client.commands.size}`);

    return client.commands;
}

// Convert loaded commands into Discord API payloads.
// Prefix-only commands are deliberately excluded.
export function collectCommandPayloads(client) {
    const commands = [];
    const registeredNames = new Set();

    for (const [name, command] of client.commands) {
        if (
            !ENABLED_COMMANDS.has(name) ||
            PREFIX_ONLY_COMMANDS.has(name)
        ) {
            continue;
        }

        if (!command.data) {
            logger.warn(`Command ${name} has no data.`);
            continue;
        }

        const payload = command.data.toJSON();

        if (registeredNames.has(payload.name)) {
            logger.warn(
                `Duplicate registration ignored: ${payload.name}`
            );
            continue;
        }

        registeredNames.add(payload.name);
        commands.push(payload);
    }

    return commands;
}

// Validate command names, descriptions, options and choices.
function validateCommand(command) {
    const errors = [];

    function validateOption(option, commandName) {
        if (!option.name || option.name.length > 32) {
            errors.push(
                `${commandName}: option name must be between 1 and 32 characters.`
            );
        }

        if (
            typeof option.description !== 'string' ||
            option.description.length < 1 ||
            option.description.length > 100
        ) {
            errors.push(
                `${commandName}: option "${option.name}" has an invalid description.`
            );
        }

        if (option.options) {
            if (option.options.length > 25) {
                errors.push(
                    `${commandName}: option "${option.name}" has more than 25 sub-options.`
                );
            }

            for (const subOption of option.options) {
                validateOption(subOption, commandName);
            }
        }

        if (option.choices) {
            if (option.choices.length > 25) {
                errors.push(
                    `${commandName}: option "${option.name}" has more than 25 choices.`
                );
            }

            for (const choice of option.choices) {
                if (
                    !choice.name ||
                    choice.name.length < 1 ||
                    choice.name.length > 100
                ) {
                    errors.push(
                        `${commandName}: an option choice has an invalid name.`
                    );
                }

                if (
                    typeof choice.value === 'string' &&
                    choice.value.length > 100
                ) {
                    errors.push(
                        `${commandName}: a string choice value exceeds 100 characters.`
                    );
                }
            }
        }
    }

    if (
        !command.name ||
        command.name.length < 1 ||
        command.name.length > 32
    ) {
        errors.push('Command name must be between 1 and 32 characters.');
    }

    if (
        !command.description ||
        command.description.length < 1 ||
        command.description.length > 100
    ) {
        errors.push(
            `${command.name || 'Unknown command'}: description must be between 1 and 100 characters.`
        );
    }

    if (command.options) {
        if (command.options.length > 25) {
            errors.push(
                `${command.name}: command has more than 25 options.`
            );
        }

        for (const option of command.options) {
            validateOption(option, command.name);
        }
    }

    return errors;
}

// Register enabled global commands and remove old guild commands.
export async function registerGlobalCommands(
    client,
    clientId,
    commands
) {
    console.log('ORBS DEBUG: registerGlobalCommands started');
    console.log('ORBS DEBUG: Client ID:', clientId);
    console.log(
        'ORBS DEBUG: Commands:',
        commands.map(command => command.name)
    );

    if (!clientId) {
        throw new Error('Missing Discord application client ID.');
    }

    if (!client.rest) {
        throw new Error('Discord REST client is unavailable.');
    }

    if (commands.length > 100) {
        throw new Error(
            'Cannot register more than 100 global slash commands.'
        );
    }

    const validationErrors = [];

    for (const command of commands) {
        validationErrors.push(...validateCommand(command));
    }

    if (validationErrors.length > 0) {
        for (const error of validationErrors) {
            logger.error(error);
        }

        throw new Error('Slash command validation failed.');
    }

    const commandsToRegister = commands.filter(command =>
        ENABLED_COMMANDS.has(command.name) &&
        !PREFIX_ONLY_COMMANDS.has(command.name)
    );

    logger.info(
        `Preparing to register ${commandsToRegister.length} enabled global commands.`
    );

    console.log('ORBS DEBUG: Registering global commands');

    const result = await client.rest.put(
        `/applications/${clientId}/commands`,
        {
            body: commandsToRegister,
        }
    );

    console.log('ORBS DEBUG: Global registration completed');

    logger.info(
        `Successfully registered ${commandsToRegister.length} global commands.`
    );

    const guildIds = [...client.guilds.cache.keys()];

    logger.info(
        `Removing old server-specific commands from ${guildIds.length} server(s).`
    );

    for (const guildId of guildIds) {
        console.log(
            `ORBS DEBUG: Clearing server-specific commands for guild ${guildId}`
        );

        await client.rest.put(
            `/applications/${clientId}/guilds/${guildId}/commands`,
            {
                body: [],
            }
        );

        console.log(
            `ORBS DEBUG: Cleared server-specific commands for guild ${guildId}`
        );
    }

    logger.info(
        'Server-specific slash command cleanup completed.'
    );

    logger.info(
        `Registered global command names: ${
            commandsToRegister.map(command => command.name).join(', ') || 'none'
        }`
    );

    return result;
}

// Main registration function.
export async function registerCommands(
    client,
    options = {}
) {
    try {
        const clientId =
            options.clientId ||
            client.application?.id ||
            client.user?.id;

        const commands = collectCommandPayloads(client);

        await registerGlobalCommands(
            client,
            clientId,
            commands
        );

        logger.info('Slash command registration complete.');

        return commands;
    } catch (error) {
        logger.error(
            `Slash command registration failed: ${error.message}`
        );

        throw error;
    }
}

// Reload an enabled command.
export async function reloadCommand(client, commandName) {
    if (!ENABLED_COMMANDS.has(commandName)) {
        throw new Error(
            `Command "${commandName}" is not enabled.`
        );
    }

    const existingCommand = client.commands.get(commandName);

    if (!existingCommand || !existingCommand.filePath) {
        throw new Error(
            `Command "${commandName}" could not be found.`
        );
    }

    try {
        const fileUrl = pathToFileURL(
            existingCommand.filePath
        ).href;

        const imported = await import(
            `${fileUrl}?update=${Date.now()}`
        );

        const newCommand = imported.default;

        if (
            !newCommand ||
            !newCommand.data ||
            !newCommand.execute
        ) {
            throw new Error(
                'Reloaded command is missing data or execute.'
            );
        }

        newCommand.category = existingCommand.category;
        newCommand.filePath = existingCommand.filePath;

        client.commands.set(commandName, newCommand);

        logger.info(
            `Successfully reloaded command: ${commandName}`
        );

        return newCommand;
    } catch (error) {
        logger.error(
            `Failed to reload command ${commandName}: ${error.message}`
        );

        throw error;
    }
}

export default loadCommands;
