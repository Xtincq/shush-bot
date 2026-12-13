
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Collection } from 'discord.js';
import { logger } from '../../utils/logger.js';
import botConfig from '../../config/bot.js';

// Only commands listed here will be available.
// Add new command names here when you want to enable them.
const ENABLED_COMMANDS = new Set([
    'orbs',
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_COMMANDS = 100;
const COMMAND_COUNT_WARN_THRESHOLD = 90;

function getSubcommandInfo(commandData) {
    const subcommands = [];

    if (commandData.options) {
        for (const option of commandData.options) {
            if (option.type === 1) {
                subcommands.push(option.name);
            } else if (option.type === 2 && option.options) {
                for (const subOption of option.options) {
                    if (subOption.type === 1) {
                        subcommands.push(
                            `${option.name}/${subOption.name}`
                        );
                    }
                }
            }
        }
    }

    return subcommands;
}

async function getAllFiles(directory, fileList = []) {
    const files = await fs.readdir(directory, {
        withFileTypes: true
    });

    for (const file of files) {
        const filePath = path.join(directory, file.name);

        if (file.isDirectory()) {
            if (file.name === 'modules') {
                continue;
            }

            await getAllFiles(filePath, fileList);
        } else if (file.name.endsWith('.js')) {
            fileList.push(filePath);
        }
    }

    return fileList;
}

export async function loadCommands(client) {
    client.commands = new Collection();

    const commandsPath = path.join(
        __dirname,
        '../../commands'
    );

    const commandFiles = await getAllFiles(commandsPath);

    logger.info(`Found ${commandFiles.length} command files`);

    for (const filePath of commandFiles) {
        try {
            const normalizedPath = filePath.replace(/\\/g, '/');

            const commandModule = await import(
                pathToFileURL(filePath).href
            );

            const command = commandModule.default || commandModule;

            if (!command.data || !command.execute) {
                continue;
            }

            const primaryCommandName = command.data.name;

            if (!ENABLED_COMMANDS.has(primaryCommandName)) {
                continue;
            }

            if (client.commands.has(primaryCommandName)) {
                logger.warn(
                    `Skipping duplicate command: ${primaryCommandName}`
                );
                continue;
            }

            const commandDir = path.dirname(filePath);
            const category = path.basename(commandDir);

            command.category = category;
            command.filePath = normalizedPath;

            client.commands.set(primaryCommandName, command);

            const subcommands = getSubcommandInfo(
                command.data.toJSON()
            );

            logger.info(
                `Loaded enabled command: ${primaryCommandName}`
            );

            if (subcommands.length > 0) {
                logger.info(
                    `Subcommands: ${subcommands.join(', ')}`
                );
            }

        } catch (error) {
            logger.error(
                `Error loading command from ${filePath}:`,
                error
            );
        }
    }

    logger.info(
        `Loaded ${client.commands.size} enabled commands`
    );

    logger.info(
        `Enabled commands: ${[...ENABLED_COMMANDS].join(', ')}`
    );

    return client.commands;
}

function collectCommandPayloads(client) {
    const commands = [];
    const registeredNames = new Set();

    for (const command of client.commands.values()) {
        if (
            !command.data ||
            typeof command.data.toJSON !== 'function'
        ) {
            logger.warn(
                'Command is missing data or toJSON method'
            );
            continue;
        }

        const commandName = command.data.name;

        if (!ENABLED_COMMANDS.has(commandName)) {
            continue;
        }

        if (registeredNames.has(commandName)) {
            logger.debug(
                `Skipping duplicate command: ${commandName}`
            );
            continue;
        }

        registeredNames.add(commandName);

        const commandJson = command.data.toJSON();

        commands.push(commandJson);

        logger.info(
            `Preparing slash command: ${commandName}`
        );
    }

    return commands;
}

function validateCommands(commands) {
    const validationErrors = [];

    for (const cmd of commands) {
        if (cmd.name && cmd.name.length > 32) {
            validationErrors.push(
                `Command ${cmd.name} has a name longer than 32 characters`
            );
        }

        if (cmd.description && cmd.description.length > 110) {
            validationErrors.push(
                `Command ${cmd.name} has a description longer than 110 characters`
            );
        }

        if (!cmd.options) {
            continue;
        }

        for (const option of cmd.options) {
            if (option.name && option.name.length > 32) {
                validationErrors.push(
                    `Command ${cmd.name} option ${option.name} has a name longer than 32 characters`
                );
            }

            if (
                option.description &&
                option.description.length > 110
            ) {
                validationErrors.push(
                    `Command ${cmd.name} option ${option.name} has a description longer than 110 characters`
                );
            }

            if (option.choices) {
                for (const choice of option.choices) {
                    if (choice.name && choice.name.length > 110) {
                        validationErrors.push(
                            `Command ${cmd.name} option ${option.name} has a choice name longer than 110 characters`
                        );
                    }

                    if (
                        choice.value &&
                        String(choice.value).length > 100
                    ) {
                        validationErrors.push(
                            `Command ${cmd.name} option ${option.name} has a choice value longer than 100 characters`
                        );
                    }
                }
            }

            if (!option.options) {
                continue;
            }

            for (const subOption of option.options) {
                if (subOption.name && subOption.name.length > 32) {
                    validationErrors.push(
                        `Command ${cmd.name} subcommand ${option.name} option ${subOption.name} has a name longer than 32 characters`
                    );
                }

                if (
                    subOption.description &&
                    subOption.description.length > 110
                ) {
                    validationErrors.push(
                        `Command ${cmd.name} subcommand ${option.name} option ${subOption.name} has a description longer than 110 characters`
                    );
                }

                if (!subOption.choices) {
                    continue;
                }

                for (const choice of subOption.choices) {
                    if (choice.name && choice.name.length > 110) {
                        validationErrors.push(
                            `Command ${cmd.name} subcommand ${option.name} option ${subOption.name} has a choice name longer than 110 characters`
                        );
                    }

                    if (
                        choice.value &&
                        String(choice.value).length > 100
                    ) {
                        validationErrors.push(
                            `Command ${cmd.name} subcommand ${option.name} option ${subOption.name} has a choice value longer than 100 characters`
                        );
                    }
                }
            }
        }
    }

    if (validationErrors.length > 0) {
        logger.error('Command validation failed:');

        validationErrors.forEach(error => {
            logger.error(` - ${error}`);
        });

        throw new Error(
            `Command validation failed with ${validationErrors.length} errors`
        );
    }
}

function prepareCommandsForRegistration(commands) {
    if (commands.length >= COMMAND_COUNT_WARN_THRESHOLD) {
        logger.warn(
            `Command count (${commands.length}) is near Discord's ${MAX_COMMANDS} global command limit`
        );
    }

    if (commands.length <= MAX_COMMANDS) {
        return commands;
    }

    logger.warn(
        `Command count exceeds Discord limit (${MAX_COMMANDS}), truncating`
    );

    return commands.slice(0, MAX_COMMANDS);
}

async function registerGlobalCommands(client, clientId, commands) {
    console.log('ORBS DEBUG: registerGlobalCommands started');
    console.log('ORBS DEBUG: Client ID:', clientId);
    console.log(
        'ORBS DEBUG: Commands:',
        commands.map(command => command.name)
    );

    if (!clientId) {
        throw new Error(
            'CLIENT_ID is required for slash command registration'
        );
    }

    if (!client.rest) {
        throw new Error(
            'Discord REST client is not available'
        );
    }

    validateCommands(commands);

    const commandsToRegister =
        prepareCommandsForRegistration(commands);

    logger.info(
        `Registering ${commandsToRegister.length} enabled global commands`
    );

    console.log(
        'ORBS DEBUG: Sending commands to Discord'
    );

    // PUT replaces the complete global command list.
    // This removes old global commands that are not enabled.
    const result = await client.rest.put(
        `/applications/${clientId}/commands`,
        {
            body: commandsToRegister
        }
    );

    console.log(
        'ORBS DEBUG: Discord registration request completed'
    );

    logger.info(
        `Successfully registered ${commandsToRegister.length} global commands`
    );

    logger.info(
        `Registered command names: ${
            commandsToRegister.map(command => command.name).join(', ') || 'none'
        }`
    );

    logger.info(
        `Discord returned ${Array.isArray(result) ? result.length : 'an unknown number of'} registered commands`
    );

    logger.info(
        'Global command registration completed'
    );
}

export async function registerCommands(client, options = {}) {
    const { clientId = null } = options;

    try {
        const commands = collectCommandPayloads(client);

        await registerGlobalCommands(
            client,
            clientId,
            commands
        );

    } catch (error) {
        logger.error(
            'Error registering commands:',
            error
        );

        throw error;
    }
}

export async function reloadCommand(client, commandName) {
    const command = client.commands.get(commandName);

    if (
        !command ||
        !ENABLED_COMMANDS.has(commandName)
    ) {
        return {
            success: false,
            message: `Command "${commandName}" is not enabled or was not found`
        };
    }

    try {
        const commandPath = path.resolve(command.filePath);
        const moduleUrl = pathToFileURL(commandPath);

        moduleUrl.searchParams.set(
            't',
            Date.now().toString()
        );

        const importedModule = await import(moduleUrl.href);

        const newCommand =
            importedModule.default || importedModule;

        client.commands.set(commandName, newCommand);

        logger.info(`Reloaded command: ${commandName}`);

        return {
            success: true,
            message: `Successfully reloaded command "${commandName}"`
        };

    } catch (error) {
        logger.error(
            `Error reloading command "${commandName}":`,
            error
        );

        return {
            success: false,
            message: `Error reloading command: ${error.message}`
        };
    }
}
