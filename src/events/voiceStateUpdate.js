
import { logger } from '../utils/logger.js';
import { updateOrbsVoiceState } from '../services/orbsService.js';

export default {
    name: 'voiceStateUpdate',

    async execute(oldState, newState, client) {
        const member = newState.member || oldState.member;

        if (!member || member.user.bot) {
            return;
        }

        try {
            await updateOrbsVoiceState(oldState, newState, client);
        } catch (error) {
            logger.error('Error updating Orbs voice rewards:', error);
        }
    }
};
