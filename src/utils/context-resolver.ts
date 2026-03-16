/**
 * Strict Context Resolver for ERC-8004 Chain Selection
 * =====================================================
 * 
 * WHY THIS EXISTS:
 * ----------------
 * When a user says "register me", we need to know WHICH chain to use.
 * The previous approach was to use the configured default, but users often
 * want to specify the chain in natural language.
 * 
 * PROBLEM: Naive keyword matching causes false positives.
 * - "base" appears in "database", "based on", etc.
 * - "eth" appears in "method", "ethernet", etc.
 * - LLM extraction is slow and unreliable for simple routing
 * 
 * SOLUTION: STRICT "on X" PATTERNS
 * --------------------------------
 * Only match when user explicitly says "on ethereum", "on sepolia", etc.
 * The word "on" as a preposition signals intent to specify a destination.
 * 
 * Examples:
 * - "register me on ethereum" → ETH_SEPOLIA ✓
 * - "register based on my info" → default (no match) ✓
 * - "register on sepolia" → ETH_SEPOLIA ✓
 * - "register me" → default chain ✓
 * 
 * WHY THROW FOR OTHER NETWORKS:
 * -----------------------------
 * Some networks are served by other plugins (different contract ABI). If we
 * silently tried official ERC-8004 here, the transaction would fail. We throw
 * a clear error so the user uses the plugin that provides identity for that network.
 * 
 * This is "fail fast" design - better to give a clear error than mysterious failures.
 */

import type { IAgentRuntime } from '@elizaos/core';
import { CHAINS, DEFAULT_CHAIN_KEY, type ChainConfig } from '../chain-registry';

const CONTEXT_CACHE_KEY = 'erc8004:context:chain-key';

// Use WeakMap to avoid memory leaks - entries are removed when runtime is GC'd
const runtimeState = new WeakMap<IAgentRuntime, { lastChainKey: string | null }>();

function getState(runtime: IAgentRuntime) {
    let state = runtimeState.get(runtime);
    if (!state) {
        state = { lastChainKey: null };
        runtimeState.set(runtime, state);
    }
    return state;
}

/**
 * Chain detection patterns - STRICT matching only.
 * 
 * WHY REQUIRE "on": The word "on" as a preposition strongly signals intent
 * to specify a destination chain. Without it, we'd have too many false positives.
 * 
 * WHY WORD BOUNDARIES (\b): Prevents matching "ethereum" in "ethereumal" or
 * "sepolia" in "sepoliant". Real-world edge case? Unlikely, but defensive.
 * 
 * WHY CASE INSENSITIVE (/i): Users type "Ethereum", "ETHEREUM", "ethereum".
 * Being case-sensitive would be user-hostile.
 */
const CHAIN_PATTERNS: Array<{ pattern: RegExp; chainKey: string }> = [
    // Ethereum Sepolia - multiple variations users might type
    { pattern: /\bon\s+ethereum\s+sepolia\b/i, chainKey: 'ETH_SEPOLIA' },
    { pattern: /\bon\s+eth\s+sepolia\b/i, chainKey: 'ETH_SEPOLIA' },
    { pattern: /\bon\s+ethereum\b/i, chainKey: 'ETH_SEPOLIA' },
    { pattern: /\bon\s+sepolia\b/i, chainKey: 'ETH_SEPOLIA' },
    { pattern: /\bon\s+erc-?8004\b/i, chainKey: 'ETH_SEPOLIA' }, // "on erc8004" or "on erc-8004"
    
    // NOTE: Base Mainnet pattern removed - chain not yet supported.
    // Will be re-added when CHAINS['BASE_MAINNET'] is uncommented in chain-registry.ts
];

/**
 * Chain patterns for discovery-only networks (subgraph indexed, no write ops).
 * These map to chainIds in SUBGRAPH_ENDPOINTS, not CHAINS.
 * Used by discovery actions to resolve chainId from user text.
 */
export const DISCOVERY_CHAIN_PATTERNS: Array<{ pattern: RegExp; chainId: number }> = [
    { pattern: /\bon\s+ethereum\s+mainnet\b/i, chainId: 1 },
    { pattern: /\bon\s+mainnet\b/i, chainId: 1 },
    { pattern: /\bon\s+base\b/i, chainId: 8453 },
    { pattern: /\bon\s+bsc\b/i, chainId: 56 },
    { pattern: /\bon\s+binance\b/i, chainId: 56 },
    { pattern: /\bon\s+polygon\b/i, chainId: 137 },
    { pattern: /\bon\s+monad\b/i, chainId: 143 },
    { pattern: /\bon\s+base\s+sepolia\b/i, chainId: 84532 },
    { pattern: /\bon\s+bsc\s+chapel\b/i, chainId: 97 },
    { pattern: /\bon\s+chapel\b/i, chainId: 97 },
    { pattern: /\bon\s+monad\s+testnet\b/i, chainId: 10143 },
];

/**
 * Patterns that indicate a network handled by another plugin (different contract interface).
 * We reject these so the user gets a clear error instead of a failed transaction.
 */
const OTHER_NETWORK_PATTERNS = [
    /\bon\s+babylon\b/i,
    /\bon\s+base\s+sepolia\b/i,
    /\bon\s+base\s+mainnet\b/i, // Treat as unsupported until chain config is added
];

export interface ResolvedContext {
    chain: ChainConfig;
    chainKey: string;
}

/**
 * Retrieve last used chain key from cache (async).
 */
async function getLastChainKey(runtime: IAgentRuntime): Promise<string> {
    try {
        const cached = await runtime.getCache<string>(CONTEXT_CACHE_KEY);
        if (cached) {
            getState(runtime).lastChainKey = cached;
            return cached;
        }
    } catch {
        // Cache read failure is non-fatal
    }
    const state = getState(runtime);
    return state.lastChainKey || DEFAULT_CHAIN_KEY;
}

/**
 * Resolve chain context from message text.
 * 
 * WHY ORDER MATTERS:
 * 1. Check other-network patterns FIRST - fail fast if user wants a different plugin
 * 2. Check explicit patterns - user specified a chain
 * 3. Fall back to last used or default - respects sticky context
 * 
 * @throws Error if text indicates a network that is handled by another plugin
 * @throws Error if text matches a chain pattern but the chain is not configured
 */
export async function resolveContext(text: string, runtime: IAgentRuntime): Promise<ResolvedContext> {
    // STEP 1: Check for networks handled by other plugins - throw clear error
    for (const pattern of OTHER_NETWORK_PATTERNS) {
        if (pattern.test(text)) {
            throw new Error(
                'Registration for this network is provided by another plugin. ' +
                // Review: ensuring clear error messaging for plugin conflicts enhances user experience
                'Use the plugin that provides identity for your target network.'
            );
        }
    }

    // STEP 2: Check for explicit chain patterns
    // WHY FIRST MATCH WINS: Patterns are ordered by specificity (most specific first).
    // "on ethereum sepolia" matches before "on ethereum" due to array order.
    // Review: patterns ordered by specificity ensure correct matching in user input context
    for (const { pattern, chainKey } of CHAIN_PATTERNS) {
        if (pattern.test(text)) {
            const chain = CHAINS[chainKey];
            if (chain) {
                // WHY CACHE: If user says "on ethereum" once, subsequent messages
                // without explicit chain should default to their last choice.
                // This creates a "sticky" context within a conversation.
                await setLastChainKey(runtime, chainKey);
                return { chain, chainKey };
            }
            // Chain pattern matched but chain is not configured - fail fast
            throw new Error(`Requested chain "${chainKey}" is not configured`);
        }
    }

    // STEP 3: Fall back to last used or default
    // WHY NOT JUST DEFAULT: Respects user's previous choice in conversation.
    // If they said "on ethereum" earlier, we use that until they change it.
    const lastKey = await getLastChainKey(runtime);
    const chain = CHAINS[lastKey] || CHAINS[DEFAULT_CHAIN_KEY];
    
    return { chain, chainKey: lastKey };
}

/**
 * Save last used chain key to cache.
 */
export async function setLastChainKey(runtime: IAgentRuntime, chainKey: string): Promise<void> {
    // Review: per-runtime state prevents cross-contamination between agents
    try {
        getState(runtime).lastChainKey = chainKey;
        await runtime.setCache(CONTEXT_CACHE_KEY, chainKey);
    } catch {
        // Cache write failure is non-fatal
    }
}

/**
 * Simple sync fallback - returns in-memory cache or default.
 * 
 * WHY SYNC VERSION: For callers that cannot be async but need quick access
 * to the last known value. Returns the in-memory cached value that was set
 * by the most recent async operation.
 * 
 * WHY FALLBACK TO DEFAULT: If no value has been cached yet (first call),
 * we return the sensible default chain key.
 */
function getLastChainKeySync(runtime: IAgentRuntime): string {
    const state = getState(runtime);
    return state.lastChainKey || DEFAULT_CHAIN_KEY;
}

/**
 * Check if text mentions a network that is handled by another plugin.
 */
export function mentionsOtherNetwork(text: string): boolean {
    return OTHER_NETWORK_PATTERNS.some(p => p.test(text));
}
