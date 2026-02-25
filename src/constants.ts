/**
 * ERC-8004 Plugin Constants
 * 
 * For chain configuration, see chain-registry.ts
 * For official ABIs, see abis.ts
 */

// Re-export from chain-registry for convenience
export { CHAINS, DEFAULT_CHAIN_KEY, getChain, getChainByChainId, getDefaultChain } from './chain-registry';

// Re-export from abis for convenience
export { IDENTITY_REGISTRY_ABI, REPUTATION_REGISTRY_ABI, VALIDATION_REGISTRY_ABI } from './abis';

// Legacy service name - kept for backward compatibility with custom registries
// New code should use SERVICE_NAMES from types.ts
export const ERC8004_SERVICE_NAME = 'ERC8004_SERVICE';

/**
 * Cache keys for runtime.getCache/setCache.
 */
export const CACHE_KEYS = {
    // Legacy cache keys (kept for backward compatibility)
    AGENT_INFO: 'erc8004:agent:info',
    REPUTATION: 'erc8004:reputation',
    ACTIVE_STATUS: 'erc8004:active',
    GLOBAL_REGISTRIES: 'erc8004:global:registries',
    
    // New cache keys
    AGENT_URI: 'erc8004:identity:uri',
    AGENT_OWNER: 'erc8004:identity:owner',
    AGENT_BALANCE: 'erc8004:identity:balance',
    FEEDBACK_SUMMARY: 'erc8004:reputation:summary',
    FEEDBACK_CLIENTS: 'erc8004:reputation:clients',
    LAST_CHAIN: 'erc8004:context:chain-key',
} as const;

/**
 * Cache TTL values in seconds.
 */
export const CACHE_TTL = {
    AGENT_INFO: 300,     // 5 minutes (legacy)
    REPUTATION: 60,      // 1 minute (legacy)
    ACTIVE_STATUS: 120,  // 2 minutes (legacy)
    AGENT_URI: 300,      // 5 minutes
    AGENT_OWNER: 600,    // 10 minutes
    AGENT_BALANCE: 300,  // 5 minutes
    FEEDBACK: 60,        // 1 minute
} as const;

/**
 * Plugin metadata.
 */
export const PLUGIN_NAME = '@elizaos/plugin-8004';
export const PLUGIN_DESCRIPTION = 'Official ERC-8004 on-chain identity and reputation for AI agents';

//
// LEGACY EXPORTS - Kept for backward compatibility with existing code
// These should be migrated to use chain-registry.ts and abis.ts
//

/** 
 * @deprecated Use CHAINS from chain-registry.ts
 * WARNING: Kept as Base Mainnet (8453) for backward compatibility with existing deployments.
 * If you need a different network, explicitly set ERC8004_CHAIN_ID in your configuration.
 */
export const DEFAULT_CHAIN_ID = 8453; // Base Mainnet (legacy default - DO NOT CHANGE)

/** @deprecated Use CHAINS from chain-registry.ts */
export const SUPPORTED_CHAINS = {
    ANVIL: 31337,
    BASE_MAINNET: 8453,
    BASE_SEPOLIA: 84532,
    ETHEREUM_MAINNET: 1,
    ETHEREUM_SEPOLIA: 11155111,
} as const;

/** @deprecated Use CHAINS from chain-registry.ts */
export const DEFAULT_RPC_URLS: Record<number, string> = {
    [SUPPORTED_CHAINS.ANVIL]: 'http://localhost:8545',
    [SUPPORTED_CHAINS.BASE_MAINNET]: 'https://mainnet.base.org',
    [SUPPORTED_CHAINS.BASE_SEPOLIA]: 'https://sepolia.base.org',
    [SUPPORTED_CHAINS.ETHEREUM_MAINNET]: 'https://eth.llamarpc.com',
    [SUPPORTED_CHAINS.ETHEREUM_SEPOLIA]: 'https://rpc.sepolia.org',
};

/** 
 * @deprecated Legacy ABI - Use IDENTITY_REGISTRY_ABI from abis.ts
 * This ABI is for a non-standard contract and should not be used with official ERC-8004 contracts.
 */
export const ERC8004_ABI = [
    // Agent Registration (legacy format - NOT official ERC-8004)
    'function registerAgent(string memory agentId, string memory name, string memory domain) external',
    'function updateAgent(string memory agentId, string memory name, string memory domain) external',
    'function deactivateAgent(string memory agentId) external',
    'function getAgent(string memory agentId) external view returns (address owner, string name, string domain, bool active, uint256 reputation, uint256 lastUpdate)',
    'function isAgentActive(string memory agentId) external view returns (bool)',
    'function getAgentReputation(string memory agentId) external view returns (uint256)',
    'function endorseAgent(string memory agentId, uint256 amount) external',
    'function penalizeAgent(string memory agentId, uint256 amount) external',
    'function reportAgent(string memory agentId, string memory reason) external',
    'event AgentRegistered(string indexed agentId, address indexed owner, string name, string domain)',
    'event AgentUpdated(string indexed agentId, string name, string domain)',
    'event AgentDeactivated(string indexed agentId)',
    'event AgentEndorsed(string indexed agentId, address indexed endorser, uint256 amount)',
    'event AgentPenalized(string indexed agentId, address indexed penalizer, uint256 amount)',
    'event AgentReported(string indexed agentId, address indexed reporter, string reason)',
] as const;

/** @deprecated Empty array - registries are now configured via chain-registry.ts */
export const DEFAULT_REGISTRIES: Array<{
    id: string;
    name: string;
    chainId: number;
    contractAddress: string;
    rpcUrl?: string;
    isDefault: boolean;
    handlerType?: string;
}> = [];
