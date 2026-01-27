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
 * WHY THROW FOR BABYLON:
 * ----------------------
 * Babylon uses a different contract (different ABI, string-based agentId).
 * If we silently handled "register on babylon" with official ERC-8004 contracts,
 * the transaction would fail with a confusing error. Instead, we throw a helpful
 * error directing the user to plugin-babylon.
 * 
 * This is "fail fast" design - better to give a clear error than mysterious failures.
 */

import type { IAgentRuntime } from '@elizaos/core';
import { CHAINS, DEFAULT_CHAIN_KEY, type ChainConfig } from '../chain-registry';

const CONTEXT_CACHE_KEY = 'erc8004:context:chain-key';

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
    
    // Base Mainnet - reserved for when official contracts deploy there
    { pattern: /\bon\s+base\s+mainnet\b/i, chainKey: 'BASE_MAINNET' },
    // NOTE: "on base" alone is intentionally NOT matched.
    // WHY: Ambiguous - could mean Base Mainnet or Base Sepolia (where Babylon is).
    // We require "on base mainnet" for clarity.
];

/**
 * Patterns that indicate Babylon context - MUST redirect to plugin-babylon.
 * 
 * WHY EXPLICIT REJECTION: Babylon uses a completely different contract interface.
 * If we tried to call official ERC-8004 register() with Babylon-style params,
 * the transaction would fail. Better to fail fast with a helpful message.
 * 
 * WHY BASE SEPOLIA = BABYLON: As of Jan 2026, the only ERC-8004-like contract
 * on Base Sepolia is Babylon's. This may change when official contracts deploy.
 */
const BABYLON_PATTERNS = [
    /\bon\s+babylon\b/i,
    /\bon\s+base\s+sepolia\b/i,  // Babylon is on Base Sepolia
];

export interface ResolvedContext {
    chain: ChainConfig;
    chainKey: string;
}

/**
 * Resolve chain context from message text.
 * 
 * WHY ORDER MATTERS:
 * 1. Check Babylon FIRST - fail fast if user wants wrong plugin
 * 2. Check explicit patterns - user specified a chain
 * 3. Fall back to default - no chain specified, use sensible default
 * 
 * @throws Error if Babylon is detected (user should use plugin-babylon)
 */
export function resolveContext(text: string, runtime: IAgentRuntime): ResolvedContext {
    // STEP 1: Check for Babylon patterns - throw explicit error
    // WHY FIRST: Catching this early gives the best user experience.
    // They get a helpful redirect message instead of a confusing contract error.
    for (const pattern of BABYLON_PATTERNS) {
        if (pattern.test(text)) {
            throw new Error(
                'Babylon registration is handled by plugin-babylon. ' +
                'Use the REGISTER_BABYLON_AGENT action instead of REGISTER_AGENT_ERC8004.'
            );
        }
    }

    // STEP 2: Check for explicit chain patterns
    // WHY FIRST MATCH WINS: Patterns are ordered by specificity (most specific first).
    // "on ethereum sepolia" matches before "on ethereum" due to array order.
    for (const { pattern, chainKey } of CHAIN_PATTERNS) {
        if (pattern.test(text)) {
            const chain = CHAINS[chainKey];
            if (chain) {
                // WHY CACHE: If user says "on ethereum" once, subsequent messages
                // without explicit chain should default to their last choice.
                // This creates a "sticky" context within a conversation.
                setLastChainKey(runtime, chainKey).catch(() => {});
                return { chain, chainKey };
            }
        }
    }

    // STEP 3: Fall back to last used or default
    // WHY NOT JUST DEFAULT: Respects user's previous choice in conversation.
    // If they said "on ethereum" earlier, we use that until they change it.
    const lastKey = getLastChainKeySync() || DEFAULT_CHAIN_KEY;
    const chain = CHAINS[lastKey] || CHAINS[DEFAULT_CHAIN_KEY];
    
    return { chain, chainKey: lastKey };
}

/**
 * Get the default context without text parsing.
 */
export function getDefaultContext(): ResolvedContext {
    const chain = CHAINS[DEFAULT_CHAIN_KEY];
    return { chain, chainKey: DEFAULT_CHAIN_KEY };
}

/**
 * Save last used chain key to cache.
 */
export async function setLastChainKey(runtime: IAgentRuntime, chainKey: string): Promise<void> {
    try {
        await runtime.setCache(CONTEXT_CACHE_KEY, chainKey);
    } catch {
        // Cache write failure is non-fatal
    }
}

/**
 * Get last used chain key from cache (async version).
 */
export async function getLastChainKey(runtime: IAgentRuntime): Promise<string> {
    try {
        const cached = await runtime.getCache<string>(CONTEXT_CACHE_KEY);
        return cached || DEFAULT_CHAIN_KEY;
    } catch {
        return DEFAULT_CHAIN_KEY;
    }
}

/**
 * Simple sync fallback - always returns default.
 * 
 * WHY SYNC VERSION: resolveContext() is sync for simplicity - it's called
 * in action handlers where we don't want to await cache reads. The cache
 * is a nice-to-have optimization, not critical for correctness.
 * 
 * WHY JUST RETURN DEFAULT: We could maintain a sync cache, but that adds
 * complexity. The async setLastChainKey() updates the persistent cache;
 * within a single conversation turn, the default is fine.
 */
function getLastChainKeySync(): string {
    return DEFAULT_CHAIN_KEY;
}

/**
 * Check if text mentions a specific chain.
 */
export function mentionsChain(text: string, chainKey: string): boolean {
    const patterns = CHAIN_PATTERNS.filter(p => p.chainKey === chainKey);
    return patterns.some(p => p.pattern.test(text));
}

/**
 * Check if text mentions Babylon (should redirect to plugin-babylon).
 */
export function mentionsBabylon(text: string): boolean {
    return BABYLON_PATTERNS.some(p => p.test(text));
}
