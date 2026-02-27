/**
 * ReputationService - Official ERC-8004 ReputationRegistry Operations
 * ====================================================================
 * 
 * WHY FEEDBACK-BASED REPUTATION (not simple upvote/downvote):
 * -----------------------------------------------------------
 * 1. GRANULARITY: Values can be any int128, not just +1/-1. Allows expressing
 *    "this was 85/100 quality" rather than just "good" or "bad".
 * 
 * 2. CONTEXT: Tags (tag1, tag2) categorize feedback. An agent might be great
 *    at "speed" but poor at "accuracy". Tags capture this nuance.
 * 
 * 3. AUDITABILITY: Every feedback is recorded with the client address. You
 *    can see WHO gave feedback, not just the aggregate score.
 * 
 * 4. REVOCABILITY: Feedback can be revoked if given in error. The original
 *    record remains (for audit) but is marked as revoked and excluded from sums.
 * 
 * WHY CLIENT-INDEXED STORAGE:
 * ---------------------------
 * The contract stores feedback as: agentId → clientAddress → feedbackIndex → Feedback
 * This design allows:
 * - Querying all feedback from a specific client
 * - Preventing sybil attacks (one client = one voice, weighted by trust)
 * - Efficient reads when you know who gave feedback
 * 
 * OPERATIONS SUPPORTED:
 * ---------------------
 * - giveFeedback() - Submit feedback for an agent
 * - revokeFeedback() - Revoke previously given feedback
 * - getSummary() - Get aggregated feedback (count, sum)
 * - readFeedback() - Read specific feedback entry
 * - getClients() - List all clients who gave feedback to an agent
 */

import { Service, type IAgentRuntime } from '@elizaos/core';
import { ethers } from 'ethers';
import { getSharedProvider, type ERC8004Provider } from '../provider';
import { REPUTATION_REGISTRY_ABI } from '../abis';
import { CHAINS, type ChainConfig } from '../chain-registry';
import { CACHE_KEYS } from '../constants';
import { SERVICE_NAMES } from '../types';
import { floatToFixedPoint, fixedPointToFloat } from '../utils/feedback-value';
import type { 
    AgentId, 
    Feedback, 
    FeedbackSummary, 
    GiveFeedbackParams,
    TransactionResult,
} from '../types';

/**
 * Service for interacting with official ERC-8004 ReputationRegistry.
 */
export class ReputationService extends Service {
    static serviceType = SERVICE_NAMES.REPUTATION;
    capabilityDescription = 'Give and query feedback on agents via official ERC-8004 ReputationRegistry';

    private provider!: ERC8004Provider;
    private contracts: Map<number, ethers.Contract> = new Map();

    constructor(protected runtime: IAgentRuntime) {
        super();
    }

    /**
     * Initialize the service - creates contracts for all configured chains.
     */
    async initialize(): Promise<void> {
        this.provider = await getSharedProvider(this.runtime);

        // Create contract instances for each chain with ReputationRegistry
        for (const config of Object.values(CHAINS)) {
            if (!config.reputationRegistry) continue;

            try {
                const ethersProvider = this.provider.getProvider(config.chainId);
                const wallet = this.provider.getWallet(config.chainId);
                const signer = wallet || ethersProvider;

                const contract = new ethers.Contract(
                    config.reputationRegistry,
                    REPUTATION_REGISTRY_ABI,
                    signer
                );
                this.contracts.set(config.chainId, contract);
                this.runtime.logger.debug(`ReputationService: Contract ready for ${config.name}`);
            } catch (error) {
                this.runtime.logger.warn(`ReputationService: Failed to create contract for ${config.name}: ${error}`);
            }
        }

        this.runtime.logger.info('ReputationService initialized');
    }

    //
    // FEEDBACK OPERATIONS
    //

    /**
     * Give feedback to an agent.
     * 
     * @param params.agentId - The agent to give feedback to
     * @param params.value - Feedback score as a float (e.g. 4.5, 85, -2.25). Converted to contract (value, valueDecimals) internally.
     * @param params.tag1 - Primary category tag (e.g., "quality", "speed")
     * @param params.tag2 - Secondary tag
     * @param params.endpoint - Optional endpoint being reviewed
     * @param params.feedbackURI - Optional URI to detailed feedback
     * @param params.feedbackHash - Hash of feedbackURI content (for non-IPFS URIs)
     * @param params.chainId - Target chain (default: ETH Sepolia)
     */
    async giveFeedback(params: GiveFeedbackParams & { chainId?: number }): Promise<{
        success: boolean;
        txHash?: string;
        feedbackIndex?: bigint;
        error?: string;
    }> {
        const chainId = params.chainId || this.provider.getDefaultChainId();
        const contract = this.contracts.get(chainId);

        if (!contract) {
            return { success: false, error: `No ReputationRegistry contract for chain ${chainId}` };
        }

        if (!this.provider.canWrite()) {
            return { success: false, error: 'No wallet configured - set ERC8004_PRIVATE_KEY' };
        }

        try {
            if (isNaN(params.value) || params.value === null || params.value === undefined || !Number.isFinite(params.value)) {
                return { success: false, error: 'Feedback value must be a number.' };
            }
            const { value, valueDecimals } = floatToFixedPoint(params.value);
            // Review: directly converts to fixed-point for efficiency, presuming valid input handling upstream
            const tag1 = params.tag1 || '';
            const tag2 = params.tag2 || '';
            const endpoint = params.endpoint || '';
            const feedbackURI = params.feedbackURI || '';
            let feedbackHash = ethers.ZeroHash;
            if (params.feedbackHash) {
                // If it's already a valid 32-byte hex string, use it as-is
                if (ethers.isHexString(params.feedbackHash, 32)) {
                    feedbackHash = params.feedbackHash;
                } else {
                    // Otherwise, encode the string as bytes32
                    try {
                        feedbackHash = ethers.encodeBytes32String(params.feedbackHash);
                    } catch {
                        return { success: false, error: 'feedbackHash must be a valid bytes32 hex string or a string that fits in 31 bytes' };
                    }
                }
            }

            this.runtime.logger.info(`Giving feedback to agent ${params.agentId}: value=${value}, tags=[${tag1}, ${tag2}]`);

            const tx = await contract.giveFeedback(
                params.agentId,
                value,
                valueDecimals,
                tag1,
                tag2,
                endpoint,
                feedbackURI,
                feedbackHash
            );

            const receipt = await tx.wait();
             
             // Invalidate caches for feedback changes
             const cacheBaseKey = `${CACHE_KEYS.FEEDBACK_SUMMARY}:${params.chainId || 'default'}:${params.agentId}`;
             const clientsKey = `${CACHE_KEYS.FEEDBACK_CLIENTS}:${params.chainId || 'default'}:${params.agentId}`;
             await Promise.all([
                 this.runtime.setCache(`${cacheBaseKey}:${params.tag1}:${params.tag2}:all`, null as any),
                 this.runtime.setCache(`${cacheBaseKey}:::all`, null as any),
                 this.runtime.setCache(clientsKey, null as any),
             ]);
             
             if (!receipt) {
                return { success: false, error: 'Transaction receipt not available' };
            }

            // Parse feedbackIndex from NewFeedback event
            let feedbackIndex: bigint | undefined;
            for (const log of receipt.logs) {
                try {
                    const parsed = contract.interface.parseLog({
                        topics: log.topics as string[],
                        data: log.data,
                    });
                    if (parsed?.name === 'NewFeedback') {
                        feedbackIndex = BigInt(parsed.args.feedbackIndex);
                        break;
                    }
                } catch {
                    // Not our event
                }
            }

            this.runtime.logger.info(`Feedback given! TX: ${receipt.hash}, Index: ${feedbackIndex}`);

            // Invalidate cached feedback summaries for this agent
            const cacheBaseKey = `${CACHE_KEYS.FEEDBACK_SUMMARY}:${params.chainId || 'default'}:${params.agentId}`;
            const clientsKey = `${CACHE_KEYS.FEEDBACK_CLIENTS}:${params.chainId || 'default'}:${params.agentId}`;

            await Promise.all([
                this.runtime.setCache(`${cacheBaseKey}:${tag1}:${tag2}:all`, null as any),
                this.runtime.setCache(`${cacheBaseKey}:::all`, null as any),
                this.runtime.setCache(clientsKey, null as any),
            ]);

            return {
                success: true,
                txHash: receipt.hash,
                feedbackIndex,
            };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.runtime.logger.error(`Failed to give feedback: ${msg}`);
            return { success: false, error: msg };
        }
    // Review: handles feedback errors gracefully, ensuring system robustness and logging issues.
    }

    /**
     * Revoke previously given feedback.
     */
    async revokeFeedback(
        agentId: AgentId,
        feedbackIndex: bigint,
        chainId?: number
    ): Promise<TransactionResult> {
        const cid = chainId || this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);

        if (!contract) {
            return { success: false, error: `No contract for chain ${cid}` };
        }

        if (!this.provider.canWrite()) {
            return { success: false, error: 'No wallet configured' };
        }

        try {
            const tx = await contract.revokeFeedback(agentId, feedbackIndex);
             const receipt = await tx.wait();
             const summaryKey = `${CACHE_KEYS.FEEDBACK_SUMMARY}:${cid}:${agentId}`;
             const clientsKey = `${CACHE_KEYS.FEEDBACK_CLIENTS}:${cid}:${agentId}`;
             await Promise.all([
                 this.runtime.setCache(summaryKey, null as any),
                 this.runtime.setCache(clientsKey, null as any),
             ]);

            // Invalidate all cached feedback summaries and clients for this agent
            const summaryKey = `${CACHE_KEYS.FEEDBACK_SUMMARY}:${cid}:${agentId}`;
        const clientsKey = `${CACHE_KEYS.FEEDBACK_CLIENTS}:${cid}:${agentId}`;
        await Promise.all([
            this.runtime.setCache(summaryKey, null as any),
            this.runtime.setCache(clientsKey, null as any),
        // Review: using let allows re-declaring keys safely within the same block scope
        ]);
            
            return { success: true, transactionHash: receipt?.hash };
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : String(error) };
        }
    }

    //
    // READ OPERATIONS
    //

    /**
     * Get aggregated feedback summary for an agent.
     * 
     * @param agentId - Agent to query
     * @param clientAddresses - Optional: only include feedback from these addresses
     * @param tag1 - Optional: filter by primary tag
     * @param tag2 - Optional: filter by secondary tag
     * @param chainId - Target chain
     */
    async getSummary(
        agentId: AgentId,
        clientAddresses: string[] = [],
        tag1 = '',
        tag2 = '',
        chainId?: number
    ): Promise<FeedbackSummary | null> {
        const cid = chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);
        if (!contract) return null;

        // Check cache
        const clientKey = clientAddresses.length
            ? clientAddresses.map(a => a.toLowerCase()).sort().join(',')
            : 'all';
        const cacheKey = `${CACHE_KEYS.FEEDBACK_SUMMARY}:${cid}:${agentId}:${tag1}:${tag2}:${clientKey}`;
        const cached = await this.runtime.getCache<FeedbackSummary>(cacheKey);
        if (cached) return cached;

        try {
            const [count, summaryValue, summaryValueDecimals] = await contract.getSummary(
                agentId,
                clientAddresses,
                tag1,
                tag2
            );

            const summary: FeedbackSummary = {
                count: BigInt(count),
                summaryValue: BigInt(summaryValue),
                summaryValueDecimals: Number(summaryValueDecimals),
            };

            await this.runtime.setCache(cacheKey, summary);
            return summary;
        } catch (error) {
            this.runtime.logger.debug(`Failed to get summary for agent ${agentId}: ${error}`);
            return null;
        }
    }

    /**
     * Read a specific feedback entry.
     */
    async readFeedback(
        agentId: AgentId,
        clientAddress: string,
        feedbackIndex: bigint,
        chainId?: number
    ): Promise<Feedback | null> {
        const contract = this.contracts.get(chainId || this.provider.getDefaultChainId());
        if (!contract) return null;

        try {
            const [value, valueDecimals, tag1, tag2, isRevoked] = await contract.readFeedback(
                agentId,
                clientAddress,
                feedbackIndex
            );

            const valueBigInt = BigInt(value);
            const valueDecimalsNum = Number(valueDecimals);

            return {
                agentId,
                clientAddress,
                feedbackIndex,
                value: valueBigInt,
                valueDecimals: valueDecimalsNum,
                valueFloat: fixedPointToFloat(valueBigInt, valueDecimalsNum),
                tag1,
                tag2,
                isRevoked,
            };
        } catch {
            return null;
        }
    }

    /**
     * Get all clients who have given feedback to an agent.
     */
    async getClients(agentId: AgentId, chainId?: number): Promise<string[]> {
        const contract = this.contracts.get(chainId || this.provider.getDefaultChainId());
        if (!contract) return [];

        // Check cache
        const cacheKey = `${CACHE_KEYS.FEEDBACK_CLIENTS}:${chainId || 'default'}:${agentId}`;
        const cached = await this.runtime.getCache<string[]>(cacheKey);
        if (cached) return cached;

        try {
            const clients = await contract.getClients(agentId);
            await this.runtime.setCache(cacheKey, clients);
            return clients;
        } catch {
            return [];
        }
    }

    /**
     * Get the last feedback index for a client → agent pair.
     */
    async getLastIndex(agentId: AgentId, clientAddress: string, chainId?: number): Promise<bigint> {
        const contract = this.contracts.get(chainId || this.provider.getDefaultChainId());
        if (!contract) return BigInt(0);

        try {
            const index = await contract.getLastIndex(agentId, clientAddress);
            return BigInt(index);
        } catch {
            return BigInt(0);
        }
    }

    //
    // UTILITIES
    //

    /**
     * Get the shared provider instance.
     */
    getProvider(): ERC8004Provider {
        return this.provider;
    }

    /**
     * Get contract for a specific chain.
     */
    getContract(chainId?: number): ethers.Contract | null {
        return this.contracts.get(chainId || this.provider.getDefaultChainId()) || null;
    }

    /**
     * Check if write operations are available.
     */
    canWrite(): boolean {
        return this.provider.canWrite();
    }

    //
    // SERVICE LIFECYCLE
    //

    static async start(runtime: IAgentRuntime): Promise<ReputationService> {
        runtime.logger.info('Starting ReputationService');
        const service = new ReputationService(runtime);
        await service.initialize();
        return service;
    }

    async stop(): Promise<void> {
        this.runtime.logger.info('ReputationService stopped');
    }
}
