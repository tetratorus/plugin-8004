import { logger, type IAgentRuntime, type Plugin } from '@elizaos/core';
import { ERC8004Service } from './service';
import { PLUGIN_NAME, PLUGIN_DESCRIPTION } from './constants'; // ERC8004_SERVICE_NAME import removed
import { IdentityService } from './services/identity-service';
import { ReputationService } from './services/reputation-service';
import { DiscoveryService } from './services/discovery-service';
import { registerAgentAction } from './actions/registerAgent';
import { registerAgentERC8004Action } from './actions/register-agent-erc8004';
import { giveFeedbackAction } from './actions/give-feedback';
import { searchAgentsAction } from './actions/search-agents';
import { getAgentProfileAction } from './actions/get-agent-profile';
import { getAgentFeedbackAction } from './actions/get-agent-feedback';
import { checkReputationAction } from './actions/checkReputation';
import { endorseAgentAction } from './actions/endorseAgent';
import { penalizeAgentAction } from './actions/penalizeAgent';
import { addRegistryAction } from './actions/addRegistry';
import { removeRegistryAction } from './actions/removeRegistry';
import { listRegistriesAction } from './actions/listRegistries';
import { reputationProvider } from './providers/reputationProvider';
import { registrationStatusProvider } from './providers/registrationStatusProvider';
import type { ERC8004ConfigOptions } from './environment';

const registerAgentLegacyAction = {
    ...registerAgentAction,
    name: 'REGISTER_AGENT_LEGACY',
    similes: ['CREATE_AGENT_LEGACY_IDENTITY'],
};

export const erc8004Plugin: Plugin = {
    name: PLUGIN_NAME,
    description: PLUGIN_DESCRIPTION,

    actions: [
        registerAgentERC8004Action,  // Official ERC-8004 registration (takes precedence)
        giveFeedbackAction,          // Official ERC-8004 feedback
        searchAgentsAction,          // Discovery: search/browse agents via subgraph
        getAgentProfileAction,       // Discovery: full agent profile via subgraph
        getAgentFeedbackAction,      // Discovery: agent feedback via subgraph
        registerAgentLegacyAction,   // Legacy registration (for custom registry routing)
        checkReputationAction,
        endorseAgentAction,
        penalizeAgentAction,
        addRegistryAction,
        removeRegistryAction,
        listRegistriesAction,
    ],

    evaluators: [],

    providers: [reputationProvider, registrationStatusProvider],

    services: [
        ERC8004Service,      // Legacy service (for custom registry compatibility)
        IdentityService,     // Official ERC-8004 IdentityRegistry
        ReputationService,   // Official ERC-8004 ReputationRegistry
        DiscoveryService,    // Subgraph-based agent discovery
    ],

    init: async (_config: Record<string, string>, runtime: IAgentRuntime) => {
        logger.info('Initializing ERC-8004 plugin');
        logger.info('ERC-8004 plugin initialized - services will be available after runtime initialization completes');
    },
};

// Export all types and classes for external use
export * from './types';
export * from './constants';
export * from './service';
export * from './environment';
export * from './registry-manager';

// New official ERC-8004 exports
export * from './chain-registry';
export * from './abis';
export * from './provider';
export * from './services';
export * from './utils/context-resolver';
export * from './utils/agent-uri';
export * from './utils/agent-resolver';
export * from './utils/format-reputation';

// Action exports
export { registerAgentERC8004Action } from './actions/register-agent-erc8004';
export { giveFeedbackAction } from './actions/give-feedback';
export { searchAgentsAction } from './actions/search-agents';
export { getAgentProfileAction } from './actions/get-agent-profile';
export { getAgentFeedbackAction } from './actions/get-agent-feedback';
export {
    registerAgentAction,
    checkReputationAction,
    endorseAgentAction,
    penalizeAgentAction,
    addRegistryAction,
    removeRegistryAction,
    listRegistriesAction,
};
export { reputationProvider, registrationStatusProvider };
export type { ERC8004ConfigOptions } from './environment';

/**
 * Helper function for plugins to register their ERC-8004 registries
 * This allows other plugins to register their registries during init
 * 
 * @example
 * ```typescript
 * import { registerERC8004Registry } from '@elizaos/plugin-8004';
 * 
 * init: async (config, runtime) => {
 *   await registerERC8004Registry(runtime, {
 *     id: 'my-plugin-registry',
 *     name: 'My Plugin Registry',
 *     chainId: 84532,
 *     contractAddress: '0x...',
 *     rpcUrl: 'https://...',
 *     isDefault: true, // Set as default if no ERC8004_CONTRACT_ADDRESS is set
 *   });
 * }
 * ```
 */
export async function registerERC8004Registry(
    runtime: IAgentRuntime,
    registry: {
        id: string;
        name: string;
        chainId: number;
        contractAddress: string;
        rpcUrl?: string;
        isDefault?: boolean;
    }
): Promise<boolean> {
    try {
        const { RegistryManager } = await import('./registry-manager');
        const registryManager = new RegistryManager(runtime);
        return await registryManager.addRegistry({
            ...registry,
            isDefault: registry.isDefault ?? false,
        });
    } catch (error) {
        logger.error({ error }, `Failed to register ERC-8004 registry: ${registry.id}`);
        return false;
    }
}

export default erc8004Plugin;

