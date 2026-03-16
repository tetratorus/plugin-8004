/**
 * Centralized Chain and Contract Configuration for ERC-8004
 * =========================================================
 * 
 * WHY THIS FILE EXISTS:
 * ---------------------
 * Previously, chain configurations were scattered across multiple files (constants.ts,
 * environment.ts, service.ts). This made it difficult to:
 * 1. Add new chain deployments without touching multiple files
 * 2. Ensure consistency between services that need the same contract addresses
 * 3. Understand at a glance which chains are supported
 * 
 * This file is the SINGLE SOURCE OF TRUTH for all chain/contract configuration.
 * When official ERC-8004 contracts are deployed to a new chain, you only need
 * to add an entry here - the context resolver, services, and actions will
 * automatically pick it up.
 * 
 * WHY SEPARATE FROM LEGACY:
 * -------------------------
 * The legacy ERC8004Service in service.ts uses a different contract interface
 * (string-based agentId, combined registry). This file is exclusively for the
 * OFFICIAL ERC-8004 specification which uses:
 * - IdentityRegistry (ERC-721, uint256 tokenId)
 * - ReputationRegistry (feedback system)
 * - ValidationRegistry (TEE/zkML validation, not yet deployed)
 */

export interface ChainConfig {
    /** Numeric chain identifier (e.g., 11155111 for ETH Sepolia) */
    chainId: number;
    /** Human-readable chain name for display */
    name: string;
    /** Default RPC endpoint - can be overridden via env vars if needed */
    rpcUrl: string;
    /** Official IdentityRegistry contract address */
    identityRegistry: string;
    /** Official ReputationRegistry contract address */
    reputationRegistry: string;
    /** Official ValidationRegistry contract address (null if not deployed) */
    validationRegistry: string | null;
    /** The Graph subgraph deployment ID for this chain (if indexed) */
    subgraphId?: string;
}

/**
 * Official ERC-8004 Contract Deployments
 * 
 * Source: https://github.com/erc-8004/erc-8004-contracts
 * 
 * WHY ETH SEPOLIA AS DEFAULT:
 * ---------------------------
 * ETH Sepolia is the first chain where official ERC-8004 contracts were deployed.
 * It's a testnet, making it safe for development and testing. When mainnet
 * contracts are deployed, we'll add them here and potentially change the default.
 * 
 * HOW TO ADD A NEW CHAIN:
 * -----------------------
 * 1. Add entry to CHAINS with contract addresses
 * 2. Add pattern to context-resolver.ts for "on {chainName}" detection
 * 3. That's it! Services automatically pick up new chains from here.
 */
export const CHAINS: Record<string, ChainConfig> = {
    ETH_SEPOLIA: {
        chainId: 11155111,
        name: 'Ethereum Sepolia',
        rpcUrl: 'https://rpc.sepolia.org',
        identityRegistry: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
        reputationRegistry: '0x8004B663056A597Dffe9eCcC1965A193B7388713',
        validationRegistry: null, // Not yet deployed as of Jan 2026
        subgraphId: '6wQRC7geo9XYAhckfmfo8kbMRLeWU8KQd3XsJqFKmZLT',
    },
    // Future chains - uncomment when contracts are deployed:
    // BASE_MAINNET: {
    //     chainId: 8453,
    //     name: 'Base Mainnet',
    //     rpcUrl: 'https://mainnet.base.org',
    //     identityRegistry: 'TBD',
    //     reputationRegistry: 'TBD',
    //     validationRegistry: null,
    // },
} as const;

/**
 * Subgraph deployment IDs for chains that have subgraph deployments
 * but may not have contract addresses in CHAINS yet.
 * Discovery works across all 9 indexed chains even if the plugin
 * doesn't support write operations for them.
 */
export const SUBGRAPH_ENDPOINTS: Record<number, { name: string; subgraphId: string }> = {
    1:        { name: 'Ethereum Mainnet', subgraphId: 'FV6RR6y13rsnCxBAicKuQEwDp8ioEGiNaWaZUmvr1F8k' },
    8453:     { name: 'Base Mainnet',     subgraphId: '43s9hQRurMGjuYnC1r2ZwS6xSQktbFyXMPMqGKUFJojb' },
    56:       { name: 'BSC Mainnet',      subgraphId: 'D6aWqowLkWqBgcqmpNKXuNikPkob24ADXCciiP8Hvn1K' },
    137:      { name: 'Polygon Mainnet',  subgraphId: '9q16PZv1JudvtnCAf44cBoxg82yK9SSsFvrjCY9xnneF' },
    143:      { name: 'Monad',            subgraphId: '4tvLxkczjhSaMiqRrCV1EyheYHyJ7Ad8jub1UUyukBjg' },
    11155111: { name: 'Ethereum Sepolia', subgraphId: '6wQRC7geo9XYAhckfmfo8kbMRLeWU8KQd3XsJqFKmZLT' },
    84532:    { name: 'Base Sepolia',     subgraphId: '4yYAvQLFjBhBtdRCY7eUWo181VNoTSLLFd5M7FXQAi6u' },
    97:       { name: 'BSC Chapel',       subgraphId: 'BTjind17gmRZ6YhT9peaCM13SvWuqztsmqyfjpntbg3Z' },
    10143:    { name: 'Monad Testnet',    subgraphId: '8iiMH9sj471jbp7AwUuuyBXvPJqCEsobuHBeUEKQSxhU' },
};

/**
 * Get the subgraph ID for a given chainId.
 * Checks CHAINS first (for chains with contract support), then SUBGRAPH_ENDPOINTS.
 */
export function getSubgraphId(chainId: number): string | null {
    const chain = getChainByChainId(chainId);
    if (chain?.subgraphId) return chain.subgraphId;
    return SUBGRAPH_ENDPOINTS[chainId]?.subgraphId || null;
}

/**
 * Get all chain IDs that have subgraph deployments.
 */
export function getSubgraphChainIds(): number[] {
    return Object.keys(SUBGRAPH_ENDPOINTS).map(Number);
}

/**
 * Default chain when user doesn't specify "on X".
 * 
 * WHY ETH_SEPOLIA: First official deployment. Change this when mainnet goes live.
 */
export const DEFAULT_CHAIN_KEY = 'ETH_SEPOLIA';

/**
 * Get chain config by key (e.g., 'ETH_SEPOLIA')
 * 
 * WHY BY KEY: Keys are stable identifiers used in context resolver patterns
 * and for storing "last used chain" in cache. ChainIds can conflict across
 * networks (e.g., testnets), but our keys are unique.
 */
export function getChain(key: string): ChainConfig | null {
    return CHAINS[key] || null;
}

/**
 * Get chain config by numeric chainId (e.g., 11155111)
 * 
 * WHY NEEDED: When we have a chainId from user input or contract events,
 * we need to map it back to our config. This is O(n) but n is tiny (2-3 chains).
 */
export function getChainByChainId(chainId: number): ChainConfig | null {
    return Object.values(CHAINS).find(c => c.chainId === chainId) || null;
}

/**
 * Get the default chain config.
 * 
 * WHY A FUNCTION: Allows future dynamic selection based on env vars or runtime state.
 */
export function getDefaultChain(): ChainConfig {
    return CHAINS[DEFAULT_CHAIN_KEY];
}

/**
 * List all available chain keys.
 * 
 * WHY EXPOSE: Useful for UI/CLI to show available options, and for testing
 * to verify all chains are properly configured.
 */
export function getAvailableChains(): string[] {
    return Object.keys(CHAINS);
}

/**
 * Build agentRegistry identifier per ERC-8004 spec.
 * 
 * Format: eip155:{chainId}:{identityRegistryAddress}
 * 
 * WHY THIS FORMAT: ERC-8004 spec defines this as the canonical way to reference
 * an agent's registration across chains. It's included in the AgentRegistrationFile
 * so anyone reading the agent's metadata knows exactly where it's registered.
 * 
 * Example: "eip155:11155111:0x8004A818BFB912233c491871b3d84c89A494BD9e"
 */
export function buildAgentRegistry(chainId: number, identityAddress: string): string {
    return `eip155:${chainId}:${identityAddress}`;
}
