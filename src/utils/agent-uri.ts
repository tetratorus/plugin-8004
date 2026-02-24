/**
 * Agent URI Utilities for ERC-8004 Registration Files
 * ====================================================
 * 
 * BACKGROUND: THE CHICKEN-AND-EGG PROBLEM
 * ---------------------------------------
 * ERC-8004's register() function accepts an agentURI pointing to a JSON file
 * that describes the agent. This file SHOULD include the agentId... but we
 * don't know the agentId until AFTER registration (it's the minted NFT tokenId).
 * 
 * SOLUTION: TWO-STEP REGISTRATION
 * --------------------------------
 * 1. Create initial registration file (without agentId in registrations array)
 * 2. Generate data: URI from this file
 * 3. Call register(agentURI) on-chain → receive agentId from event
 * 4. Update registration file to include agentId
 * 5. Call setAgentURI(agentId, updatedUri) to fix the reference
 * 
 * This is slightly inefficient (2 transactions instead of 1), but it's the
 * only way to have the agentURI contain the agentId per the spec.
 * 
 * URI FORMAT OPTIONS:
 * -------------------
 * - data:application/json;base64,... → Fully on-chain, ~10KB limit due to gas
 * - ipfs://... → Decentralized, requires pinning service
 * - https://... → Centralized, requires hosting
 * 
 * WHY WE DEFAULT TO DATA URI:
 * ---------------------------
 * 1. No external dependencies - works without IPFS or hosting
 * 2. Fully verifiable - anyone can decode and verify
 * 3. Immutable after setAgentURI - can't be changed without on-chain tx
 * 4. 10KB is plenty for most agent metadata (name, description, services)
 */

import type { AgentRegistrationFile, RegistrationResult, OnChainRegistration } from '../types';
import { buildAgentRegistry } from '../chain-registry';

/**
 * Generate a data: URI from an AgentRegistrationFile.
 * 
 * WHY BASE64: The ERC-8004 spec recommends base64 for data URIs because:
 * 1. Handles special characters safely (JSON has quotes, colons, etc.)
 * 2. Universally supported across browsers and tools
 * 3. Predictable size increase (~33%) for gas estimation
 * 
 * WHY NOT GZIP: Would reduce size but adds complexity and browser support
 * issues. For ~10KB files, the savings aren't worth it.
 */
export function generateDataUri(file: AgentRegistrationFile): string {
    const json = JSON.stringify(file);
    const base64 = Buffer.from(json, 'utf-8').toString('base64');
    return `data:application/json;base64,${base64}`;
}

/**
 * Parse a data: URI and extract the JSON.
 */
export function parseDataUri(uri: string): AgentRegistrationFile | null {
    const prefix = 'data:application/json;base64,';
    if (!uri.startsWith(prefix)) return null;
    
    try {
        const base64 = uri.slice(prefix.length);
        const json = Buffer.from(base64, 'base64').toString('utf-8');
        return JSON.parse(json);
    } catch {
        return null;
    }
}

/**
 * Fetch and parse an agentURI.
 * 
 * WHY SUPPORT MULTIPLE SCHEMES:
 * - data: → For on-chain parsing (no network needed)
 * - ipfs: → For decentralized hosting (common in Web3)
 * - https: → For traditional hosting (common in Web2)
 * 
 * WHY PUBLIC IPFS GATEWAY: ipfs.io is reliable and doesn't require
 * local IPFS node. For production, users should run their own gateway.
 * 
 * WHY RETURN NULL ON ERROR: Graceful degradation. If we can't fetch
 * the file, callers can handle it appropriately (show "unknown agent", etc.)
 */
export async function fetchRegistrationFile(uri: string): Promise<AgentRegistrationFile | null> {
    try {
        // Data URI - parse directly (no network call)
        if (uri.startsWith('data:application/json;base64,')) {
            return parseDataUri(uri);
        }

        // IPFS URI - use public gateway
        // WHY ipfs.io: Most reliable public gateway, no auth required
        if (uri.startsWith('ipfs://')) {
            const cid = uri.slice(7);
            const response = await fetch(`https://ipfs.io/ipfs/${cid}`);
            if (!response.ok) return null;
            return await response.json() as AgentRegistrationFile;
        }

        // HTTP(S) URI - fetch directly
        // WHY ALLOW HTTP: Some testnets/dev environments use HTTP
        if (uri.startsWith('http://') || uri.startsWith('https://')) {
            const response = await fetch(uri);
            if (!response.ok) return null;
            return await response.json() as AgentRegistrationFile;
        }

        return null;
    } catch {
        return null;
    }
}

/**
 * Create a minimal registration file.
 * 
 * WHY "type" FIELD: The ERC-8004 spec uses this as a schema identifier.
 * Tools can check this to know how to parse the rest of the file.
 * 
 * WHY "active: true" DEFAULT: New registrations are active. The agent
 * can later set active: false to indicate they're no longer operating.
 * 
 * WHY SERVICES ARRAY: ERC-8004 is designed for agent interoperability.
 * The services array tells other agents how to communicate (A2A, MCP, etc.)
 * 
 * @param params.name - Agent display name
 * @param params.description - Agent description
 * @param params.services - Optional service endpoints (A2A, MCP, etc.)
 * @param params.image - Optional image URL
 * @param params.registration - Optional registration result (add after on-chain registration)
 */
export function createRegistrationFile(params: {
    name: string;
    description: string;
    services?: AgentRegistrationFile['services'];
    image?: string;
    registration?: RegistrationResult;
}): AgentRegistrationFile {
    const file: AgentRegistrationFile = {
        // WHY THIS URL: It's the canonical schema identifier from the EIP
        type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
        name: params.name,
        description: params.description,
        services: params.services || [],
        active: true,
    };

    if (params.image) {
        file.image = params.image;
    }

    // WHY CONVERT TO NUMBER: The spec stores agentId as a number in JSON,
    // even though on-chain it's uint256. JavaScript numbers are safe up to
    // 2^53, which is plenty for NFT tokenIds.
    if (params.registration) {
        file.registrations = [{
            agentId: Number(params.registration.agentId),
            agentRegistry: params.registration.agentRegistry,
        }];
    }

    return file;
}

/**
 * Update a registration file with the on-chain registration result.
 * 
 * Use after successful registration to include agentId.
 */
export function addRegistrationToFile(
    file: AgentRegistrationFile,
    result: RegistrationResult
): AgentRegistrationFile {
    return {
        ...file,
        registrations: [
            ...(file.registrations || []),
            {
                agentId: Number(result.agentId),
                agentRegistry: result.agentRegistry,
            },
        ],
    };
}

/**
 * Create an agentRegistry identifier.
 * Format: eip155:{chainId}:{identityRegistryAddress}
 */
export function formatAgentRegistry(chainId: number, identityAddress: string): string {
    return buildAgentRegistry(chainId, identityAddress);
}

/**
 * Estimate the size of a registration file as a data: URI.
 * Returns approximate byte size.
 */
export function estimateDataUriSize(file: AgentRegistrationFile): number {
    const json = JSON.stringify(file);
    // Base64 encoding increases size by ~33%
    const byteLength = Buffer.byteLength(json, 'utf-8');
    const base64Length = Math.ceil(byteLength * 4 / 3);
    // Add prefix length
    return base64Length + 'data:application/json;base64,'.length;
}

/**
 * Check if a registration file is too large for data: URI.
 * 
 * WHY 10KB DEFAULT: At 10KB, the gas cost for storing the URI on-chain is
 * roughly 0.01-0.02 ETH at moderate gas prices. Above this, costs escalate
 * quickly and IPFS becomes more economical.
 * 
 * WHY CHECK BEFORE REGISTRATION: Better to fail early with a helpful error
 * than to have the transaction revert due to out-of-gas.
 */
export function isFileTooLargeForDataUri(file: AgentRegistrationFile, maxBytes = 10240): boolean {
    return estimateDataUriSize(file) > maxBytes;
}
