/**
 * ERC-8004 Official Spec Types
 * ============================
 * 
 * These types match the official ERC-8004 specification.
 * Source: https://github.com/erc-8004/erc-8004-contracts
 * 
 * TYPE DESIGN PHILOSOPHY:
 * -----------------------
 * 1. BIGINT FOR ON-CHAIN INTEGERS: Solidity uint256/int128 values are bigint
 *    in TypeScript. This prevents precision loss for large tokenIds.
 * 
 * 2. LEGACY TYPES PRESERVED: The old string-based types are kept for
 *    custom registries that use the legacy interface. They're marked @deprecated.
 * 
 * 3. INTERFACES OVER TYPES: Interfaces are preferred because they're
 *    extensible and give better error messages in TypeScript.
 */

import type { IAgentRuntime } from '@elizaos/core';

//
// CORE TYPES
//

/**
 * Agent ID - uint256 NFT tokenId from IdentityRegistry.
 * 
 * WHY BIGINT (not number or string):
 * - uint256 can exceed JavaScript's Number.MAX_SAFE_INTEGER (2^53)
 * - bigint handles arbitrary precision integers
 * - Using string would require constant conversion for contract calls
 * 
 * WHY NOT STRING LIKE LEGACY:
 * - Official spec uses uint256, not string
 * - NFT tokenIds are inherently numeric
 * - Numeric IDs are more efficient for contract storage
 */
export type AgentId = bigint;

/**
 * Transaction result for write operations.
 */
export interface TransactionResult {
    success: boolean;
    transactionHash?: string;
    error?: string;
}

/**
 * Result of agent registration.
 */
export interface RegistrationResult {
    /** The assigned agent ID (NFT tokenId) */
    agentId: AgentId;
    /** Transaction hash */
    txHash: string;
    /** Chain ID where registered */
    chainId: number;
    /** Agent registry identifier (eip155:{chainId}:{address}) */
    agentRegistry: string;
    /** If set, payment-receiving wallet was set in a second tx (agentWallet) */
    setAgentWalletTxHash?: string;
}

//
// AGENT REGISTRATION FILE (JSON at agentURI)
//

/**
 * Agent Registration File - JSON metadata at the agentURI.
 * This is the off-chain metadata that describes the agent.
 * 
 * Spec: https://eips.ethereum.org/EIPS/eip-8004#agent-uri-and-agent-registration-file
 */
export interface AgentRegistrationFile {
    /** Schema identifier */
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1';
    /** Agent display name */
    name: string;
    /** Agent description */
    description: string;
    /** Optional image URL */
    image?: string;
    /** Service endpoints (A2A, MCP, web, etc.) */
    services: AgentService[];
    /** On-chain registration references */
    registrations?: OnChainRegistration[];
    /** Supported trust mechanisms */
    supportedTrust?: TrustType[];
    /** x402 payment support */
    x402Support?: boolean;
    /** Whether agent is active */
    active?: boolean;
}

/**
 * Service endpoint in registration file.
 */
export interface AgentService {
    /** Service type: A2A, MCP, OASF, ENS, DID, email, web, etc. */
    name: string;
    /** Endpoint URL or identifier */
    endpoint: string;
    /** Optional version string */
    version?: string;
    /** Optional skills (for OASF) */
    skills?: string[];
    /** Optional domains (for OASF) */
    domains?: string[];
}

/**
 * On-chain registration reference (for AgentRegistrationFile).
 *
 * IMPORTANT: agentId is intentionally a number (not bigint or string) to match
 * the ERC-8004 JSON representation. This design choice relies on JavaScript's
 * safe integer range (<= 2^53 - 1 / 9007199254740991), which is expected to
 * cover NFT tokenIds in practice.
 *
 * TRADE-OFFS:
 * - ✅ Matches the official ERC-8004 JSON schema
 * - ✅ Works with standard JSON.stringify/parse without custom serialization
 * - ⚠️ Limits precision to Number.MAX_SAFE_INTEGER (9007199254740991)
 *
 * ALTERNATIVES IF FULL PRECISION NEEDED:
 * 1. Add runtime validation to check agentId <= Number.MAX_SAFE_INTEGER
 * 2. Switch to string-based serialization (requires custom JSON handling)
 * 3. Use bigint with custom JSON serializer/deserializer
 *
 * For context, see the conversion in src/utils/agent-uri.ts where bigint
 * values from contracts are converted to number for JSON storage.
 */
export interface OnChainRegistration {
    /** Agent ID (tokenId) on this chain */
    agentId: number;
    /** Registry identifier: eip155:{chainId}:{identityRegistryAddress} */
    agentRegistry: string;
}

/**
 * Trust types supported by ERC-8004.
 */
export type TrustType = 'reputation' | 'crypto-economic' | 'tee-attestation';

//
// FEEDBACK / REPUTATION TYPES
//

/**
 * Feedback record from ReputationRegistry.
 */
export interface Feedback {
    /** Agent that received feedback */
    agentId: AgentId;
    /** Address that gave feedback */
    clientAddress: string;
    /** Index of this feedback (1-indexed per client) */
    feedbackIndex: bigint;
    /** Feedback value (signed, can be negative) - raw contract fixed-point */
    value: bigint;
    /** Decimal places for value (0-18) */
    valueDecimals: number;
    /** Human-readable score: value / (10 ** valueDecimals). Set when reading from contract. */
    valueFloat?: number;
    /** Primary category tag */
    tag1: string;
    /** Secondary category tag */
    tag2: string;
    /** Whether feedback has been revoked */
    isRevoked: boolean;
}

/**
 * Aggregated feedback summary.
 */
export interface FeedbackSummary {
    /** Number of feedback entries */
    count: bigint;
    /** Sum of feedback values */
    summaryValue: bigint;
    /** Decimal places for summaryValue */
    summaryValueDecimals: number;
}

/**
 * Parameters for giving feedback.
 */
export interface GiveFeedbackParams {
    /** Agent to give feedback to */
    agentId: AgentId;
    /** Feedback score as a number (e.g. 85, 4.5, -2.25). Converted to contract (value, valueDecimals) internally. */
    value: number;
    /** Primary tag (e.g., "quality", "speed") */
    tag1?: string;
    /** Secondary tag */
    tag2?: string;
    /** Optional endpoint being reviewed */
    endpoint?: string;
    /** Optional URI to detailed feedback JSON */
    feedbackURI?: string;
    /** Hash of feedbackURI content (for non-IPFS URIs) */
    feedbackHash?: string;
}

//
// VALIDATION TYPES
//

/**
 * Validation status from ValidationRegistry.
 */
export interface ValidationStatus {
    /** Validator contract address */
    validatorAddress: string;
    /** Agent that requested validation */
    agentId: AgentId;
    /** Response value (0-100) */
    response: number;
    /** Hash of response content */
    responseHash: string;
    /** Tag/category for this validation */
    tag: string;
    /** Last update timestamp */
    lastUpdate: bigint;
}

/**
 * Validation summary.
 */
export interface ValidationSummary {
    /** Number of validations */
    count: bigint;
    /** Average response value */
    avgResponse: number;
}

//
// METADATA TYPES
//

/**
 * Metadata entry for registration.
 */
export interface MetadataEntry {
    /** Metadata key */
    metadataKey: string;
    /** Metadata value (bytes) */
    metadataValue: Uint8Array;
}

//
// AGENT RESOLUTION (official vs legacy)
//

/**
 * Result of resolving "current agent" for providers and CHECK_REPUTATION.
 * WHY a discriminated union: so callers can branch on mode and get the correct agentId type
 * (bigint for official contract calls, string for legacy) without casting. ERC8004_AGENT_ID
 * (env is always string): parse as non-negative integer => official (bigint); else => legacy (string).
 */
export type ResolvedAgent =
    | { mode: 'official'; agentId: bigint }
    | { mode: 'legacy'; agentId: string };

//
// SERVICE CONFIGURATION
//

/**
 * Service names for runtime.getService().
 */
export const SERVICE_NAMES = {
    IDENTITY: 'ERC8004_IDENTITY',
    REPUTATION: 'ERC8004_REPUTATION',
    VALIDATION: 'ERC8004_VALIDATION',
    DISCOVERY: 'ERC8004_DISCOVERY',
} as const;

//
// SUBGRAPH / DISCOVERY TYPES
//

/**
 * Agent entity from the subgraph.
 */
export interface SubgraphAgent {
    id: string;
    chainId: string;
    agentId: string;
    owner: string;
    agentURI: string | null;
    createdAt: string;
    updatedAt: string;
    totalFeedback: string;
    lastActivity: string;
    registrationFile: SubgraphRegistrationFile | null;
    feedback?: SubgraphFeedback[];
    validations?: SubgraphValidation[];
}

/**
 * AgentRegistrationFile entity from the subgraph (off-chain IPFS metadata).
 */
export interface SubgraphRegistrationFile {
    id: string;
    cid: string;
    agentId: string;
    name: string | null;
    description: string | null;
    image: string | null;
    active: boolean | null;
    x402Support: boolean | null;
    supportedTrusts: string[];
    mcpEndpoint: string | null;
    mcpVersion: string | null;
    mcpTools: string[];
    mcpPrompts: string[];
    mcpResources: string[];
    a2aEndpoint: string | null;
    a2aVersion: string | null;
    a2aSkills: string[];
    webEndpoint: string | null;
    oasfEndpoint: string | null;
    oasfVersion: string | null;
    oasfSkills: string[];
    oasfDomains: string[];
    hasOASF?: boolean;
    emailEndpoint: string | null;
    ens: string | null;
    did: string | null;
    createdAt: string;
}

/**
 * Feedback entity from the subgraph.
 */
export interface SubgraphFeedback {
    id: string;
    clientAddress: string;
    feedbackIndex: string;
    value: string;
    tag1: string | null;
    tag2: string | null;
    endpoint: string | null;
    feedbackURI: string | null;
    isRevoked: boolean;
    createdAt: string;
    feedbackFile: SubgraphFeedbackFile | null;
    responses: SubgraphFeedbackResponse[];
}

/**
 * FeedbackFile entity from the subgraph (off-chain IPFS metadata).
 */
export interface SubgraphFeedbackFile {
    text: string | null;
    mcpTool: string | null;
    a2aSkills: string[];
    oasfSkills: string[];
    oasfDomains: string[];
}

/**
 * FeedbackResponse entity from the subgraph.
 */
export interface SubgraphFeedbackResponse {
    responder: string;
    responseUri: string | null;
    createdAt: string;
}

/**
 * Validation entity from the subgraph.
 */
export interface SubgraphValidation {
    id: string;
    validatorAddress: string;
    response: number | null;
    status: string;
    tag: string | null;
    createdAt: string;
    updatedAt: string;
}

//
// LEGACY TYPES - Kept for backward compatibility with existing code
// These use string-based agentId and should not be used with official contracts
//

/** @deprecated Use official spec types with bigint AgentId */
export interface ERC8004Config {
    rpcUrl?: string;
    chainId?: number;
    contractAddress: string;
    privateKey?: string;
}

/** @deprecated Legacy agent info with string agentId */
export interface AgentInfo {
    owner: string;
    name: string;
    domain: string;
    active: boolean;
    reputation: bigint;
    lastUpdate: bigint;
}

/** @deprecated Legacy registration with string agentId - used by service.registerAgent() */
export interface AgentRegistration {
    agentId: string;
    name: string;
    domain: string;
}

/** @deprecated Legacy endorsement with string agentId */
export interface AgentEndorsement {
    agentId: string;
    amount: bigint;
}

/** @deprecated Legacy report with string agentId */
export interface AgentReport {
    agentId: string;
    reason: string;
}

/** @deprecated Legacy reputation score with string agentId */
export interface ReputationScore {
    agentId: string;
    score: bigint;
    timestamp: number;
}

/** @deprecated Use ChainConfig from chain-registry.ts */
export type ChainId = 31337 | 1 | 8453 | 11155111 | 84532;

/** @deprecated Use CHAINS from chain-registry.ts */
export interface ERC8004Registry {
    id: string;
    name: string;
    chainId: number;
    contractAddress: string;
    rpcUrl?: string;
    isDefault: boolean;
    handlerType?: string;
}

/** @deprecated Registration handler for legacy contracts */
export interface RegistrationParam {
    name: string;
    description: string;
    required: boolean;
    default?: string;
}

/** @deprecated Registration handler for legacy contracts */
export interface RegistrationHandler {
    type: string;
    requiredParams: RegistrationParam[];
    register: (runtime: IAgentRuntime, params: Record<string, any>) => Promise<TransactionResult>;
    validate?: (params: Record<string, any>) => boolean;
}
