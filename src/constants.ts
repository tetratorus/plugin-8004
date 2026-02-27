```
   1 | {
   2 | /**
   3 |  * ERC-8004 Plugin Constants
   4 |  * 
   5 |  * For chain configuration, see chain-registry.ts
   6 |  * For official ABIs, see abis.ts
   7 |  */
   8 | 
   9 | // Re-export from chain-registry for convenience
  10 | export { CHAINS, DEFAULT_CHAIN_KEY, getChain, getChainByChainId, getDefaultChain } from './chain-registry';
  11 | 
  12 | // Re-export from abis for convenience
  13 | export { IDENTITY_REGISTRY_ABI, REPUTATION_REGISTRY_ABI, VALIDATION_REGISTRY_ABI } from './abis';
  14 | 
  15 | // Legacy service name - kept for backward compatibility with custom registries
  16 | // New code should use SERVICE_NAMES from types.ts
  17 | export const ERC8004_SERVICE_NAME = 'ERC8004_SERVICE';
  18 | 
  19 | /**
  20 |  * Cache keys for runtime.getCache/setCache.
  21 |  */
  22 | export const CACHE_KEYS = {
  23 |     // Legacy cache keys (kept for backward compatibility)
  24 |     AGENT_INFO: 'erc8004:agent:info',
  25 |     REPUTATION: 'erc8004:reputation',
  26 |     ACTIVE_STATUS: 'erc8004:active',
  27 |     GLOBAL_REGISTRIES: 'erc8004:global:registries',
  28 |     
  29 |     // New cache keys
  30 |     AGENT_URI: 'erc8004:identity:uri',
  31 |     AGENT_OWNER: 'erc8004:identity:owner',
  32 |     AGENT_BALANCE: 'erc8004:identity:balance',
  33 |     FEEDBACK_SUMMARY: 'erc8004:reputation:summary',
  34 |     FEEDBACK_CLIENTS: 'erc8004:reputation:clients',
  35 |     LAST_CHAIN: 'erc8004:context:chain-key',
  36 | } as const;
  37 | 
  38 | /**
  39 |  * Cache TTL values in seconds.
  40 |  */
  41 | export const CACHE_TTL = {
  42 |     AGENT_INFO: 300,     // 5 minutes (legacy)
  43 |     REPUTATION: 60,      // 1 minute (legacy)
  44 |     ACTIVE_STATUS: 120,  // 2 minutes (legacy)
  45 |     AGENT_URI: 300,      // 5 minutes
  46 |     AGENT_OWNER: 600,    // 10 minutes
  // Review: aligns with legacy design for consistent caching behavior across components
  47 |     AGENT_BALANCE: 300,  // 5 minutes
  48 |     FEEDBACK: 60,        // 1 minute
  49 |     // Review: matches legacy keys while maintaining consistent caching behavior for agents
  50 | } as const;
  51 | 
  52 | /**
  53 |  * Plugin metadata.
  54 |  */
  55 | export const PLUGIN_NAME = '@elizaos/plugin-8004';
  56 | export const PLUGIN_DESCRIPTION = 'Official ERC-8004 on-chain identity and reputation for AI agents';
  57 | 
  58 | /**
  59 |  * @deprecated BREAKING CHANGE WARNING - DO NOT USE THIS CONSTANT
  60 |  * The default chain has changed from Base Mainnet (8453) to Sepolia (11155111).
  61 |  * Any code using this constant as a fallback MUST BE UPDATED to use explicit chain configuration:
  62 |  * 
  63 |  * 1. Set ERC8004_CHAIN_ID environment variable to your intended chain ID
  64 |  * 2. Update your deployment configuration to specify the chain
  65 |  * 3. Review chain-registry.ts for supported networks
  66 |  * 
  67 |  * This constant will be removed in a future version. Services MUST NOT use it as a silent fallback.
  68 |  * Code using this constant should throw an error if ERC8004_CHAIN_ID is not explicitly configured.
  69 |  */
  70 | export const DEFAULT_CHAIN_ID = 11155111; // ETH Sepolia
  71 | 
  72 | //
  73 | // LEGACY EXPORTS - Kept for backward compatibility with existing code
  74 | // These should be migrated to use chain-registry.ts and abis.ts
  75 | //
  76 | 
  77 | export const SUPPORTED_CHAINS = {
  78 |     ANVIL: 31337,
  79 |     BASE_MAINNET: 8453,
  80 |     BASE_SEPOLIA: 84532,
  81 |     ETHEREUM_MAINNET: 1,
  82 |     ETHEREUM_SEPOLIA: 11155111,
  83 | } as const;
  84 | 
  85 | /** @deprecated Use CHAINS from chain-registry.ts */
  86 | export const DEFAULT_RPC_URLS: Record<number, string> = {
  87 |     [SUPPORTED_CHAINS.ANVIL]: 'http://localhost:8545',
  88 |     [SUPPORTED_CHAINS.BASE_MAINNET]: 'https://mainnet.base.org',
  89 |     [SUPPORTED_CHAINS.BASE_SEPOLIA]: 'https://sepolia.base.org',
  90 |     [SUPPORTED_CHAINS.ETHEREUM_MAINNET]: 'https://eth.llamarpc.com',
  91 |     [SUPPORTED_CHAINS.ETHEREUM_SEPOLIA]: 'https://rpc.sepolia.org',
  92 | };
  93 | 
  94 | /** 
  95 |  * @deprecated Legacy ABI - Use IDENTITY_REGISTRY_ABI from abis.ts
  96 |  * This ABI is for a non-standard contract and should not be used with official ERC-8004 contracts.
  97 |  */
  98 | export const ERC8004_ABI = [
  99 |     // Agent Registration (legacy format - NOT official ERC-8004)
 100 |     'function registerAgent(string memory agentId, string memory name, string memory domain) external',
 101 |     'function updateAgent(string memory agentId, string memory name, string memory domain) external',
 102 |     'function deactivateAgent(string memory agentId) external',
 103 |     'function getAgent(string memory agentId) external view returns (address owner, string name, string domain, bool active, uint256 reputation, uint256 lastUpdate)',
 104 |     'function isAgentActive(string memory agentId) external view returns (bool)',
 105 |     'function getAgentReputation(string memory agentId) external view returns (uint256)',
 106 |     'function endorseAgent(string memory agentId, uint256 amount) external',
 107 |     'function penalizeAgent(string memory agentId, uint256 amount) external',
 108 |     'function reportAgent(string memory agentId, string memory reason) external',
 109 |     'event AgentRegistered(string indexed agentId, address indexed owner, string name, string domain)',
 110 |     'event AgentUpdated(string indexed agentId, string name, string domain)',
 111 |     'event AgentDeactivated(string indexed agentId)',
 112 |     'event AgentEndorsed(string indexed agentId, address indexed endorser, uint256 amount)',
 113 |     'event AgentPenalized(string indexed agentId, address indexed penalizer, uint256 amount)',
 114 |     'event AgentReported(string indexed agentId, address indexed reporter, string reason)',
 115 | ] as const;
 116 | 
 117 | /** @deprecated Empty array - registries are now configured via chain-registry.ts */
 118 | export const DEFAULT_REGISTRIES: Array<{
 119 |     id: string;
 120 |     name: string;
 121 |     chainId: number;
 122 |     contractAddress: string;
 123 |     rpcUrl?: string;
 124 |     isDefault: boolean;
 125 |     handlerType?: string;
 126 | }> = [];
 127 | ```
