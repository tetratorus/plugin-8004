import type { IAgentRuntime, Plugin } from '@elizaos/core';
import { logger } from '@elizaos/core';
import { ERC8004Service } from './service';
import { ERC8004_SERVICE_NAME } from './constants';
import { registerAgentAction } from './actions/registerAgent';
import { checkReputationAction } from './actions/checkReputation';
import { endorseAgentAction } from './actions/endorseAgent';
import { penalizeAgentAction } from './actions/penalizeAgent';
import { reputationProvider } from './providers/reputationProvider';

export const erc8004Plugin: Plugin = {
    name: ERC8004_SERVICE_NAME,
    description: 'ERC-8004 on-chain reputation and identity system for autonomous agents',

    actions: [
        registerAgentAction,
        checkReputationAction,
        endorseAgentAction,
        penalizeAgentAction,
    ],

    evaluators: [],

    providers: [reputationProvider],

    services: [ERC8004Service],

    init: async (_config: Record<string, string>, runtime: IAgentRuntime) => {
        logger.info('Initializing ERC-8004 plugin');

        // Wait for service to be available
        await new Promise<void>(async (resolve) => {
            const asking = 'ERC-8004 plugin';
            const serviceType = ERC8004_SERVICE_NAME;

            let erc8004Service = runtime.getService(serviceType) as ERC8004Service;
            while (!erc8004Service) {
                logger.debug(asking, 'waiting for', serviceType, 'service...');
                erc8004Service = runtime.getService(serviceType) as ERC8004Service;
                if (!erc8004Service) {
                    await new Promise((waitResolve) => setTimeout(waitResolve, 1000));
                } else {
                    logger.info(asking, 'Acquired', serviceType, 'service');
                }
            }

            resolve();
        });

        logger.info('ERC-8004 plugin initialized');
    },
};

// Export all types and classes for external use
export * from './types';
export * from './constants';
export * from './service';
export * from './environment';
export { registerAgentAction, checkReputationAction, endorseAgentAction, penalizeAgentAction };
export { reputationProvider };

export default erc8004Plugin;

