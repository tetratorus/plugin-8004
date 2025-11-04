import type { IAgentRuntime } from '@elizaos/core';
import { Service, logger } from '@elizaos/core';
import { ethers } from 'ethers';
import {
    ERC8004_SERVICE_NAME,
    ERC8004_ABI,
    DEFAULT_CHAIN_ID,
    DEFAULT_RPC_URLS,
    CACHE_KEYS,
    CACHE_TTL,
} from './constants';
import { validateERC8004Config } from './environment';
import type {
    AgentInfo,
    AgentRegistration,
    AgentEndorsement,
    AgentReport,
    TransactionResult,
    ReputationScore,
} from './types';

/**
 * ERC8004Service - Service for interacting with ERC-8004 on-chain reputation system
 * Provides identity management and reputation tracking for autonomous agents
 */
export class ERC8004Service extends Service {
    static serviceType: string = ERC8004_SERVICE_NAME;
    capabilityDescription =
        'The agent can interact with ERC-8004 on-chain reputation system for identity and reputation management';

    private provider!: ethers.JsonRpcProvider;
    private contract!: ethers.Contract;
    private wallet: ethers.Wallet | null = null;
    private contractAddress!: string;
    private chainId!: number;

    constructor(protected runtime: IAgentRuntime) {
        super();
    }

    /**
     * Initialize the service with configuration from runtime
     */
    async initialize(): Promise<void> {
        try {
            const config = await validateERC8004Config(this.runtime);

            // Setup provider
            this.chainId = config.ERC8004_CHAIN_ID || DEFAULT_CHAIN_ID;
            const rpcUrl = config.ERC8004_RPC_URL || DEFAULT_RPC_URLS[this.chainId];
            this.provider = new ethers.JsonRpcProvider(rpcUrl);

            // Setup contract
            this.contractAddress = config.ERC8004_CONTRACT_ADDRESS;
            this.contract = new ethers.Contract(this.contractAddress, ERC8004_ABI, this.provider) as ethers.Contract;

            // Setup wallet if private key is provided
            if (config.ERC8004_PRIVATE_KEY) {
                this.wallet = new ethers.Wallet(config.ERC8004_PRIVATE_KEY, this.provider);
                this.contract = this.contract.connect(this.wallet) as ethers.Contract;
                logger.info(`ERC8004Service initialized with wallet: ${this.wallet.address}`);
            } else {
                logger.warn('ERC8004Service initialized without private key - read-only mode');
            }

            logger.info(`ERC8004Service initialized on chain ${this.chainId} at ${this.contractAddress}`);
        } catch (error) {
            logger.error('Failed to initialize ERC8004Service:', error as string);
            throw error;
        }
    }

    /**
     * Get provider instance
     */
    getProvider(): ethers.JsonRpcProvider {
        return this.provider;
    }

    /**
     * Get contract instance
     */
    getContract(): ethers.Contract {
        return this.contract;
    }

    /**
     * Get wallet address if available
     */
    getWalletAddress(): string | null {
        return this.wallet?.address || null;
    }

    /**
     * Check if service has write capabilities (wallet configured)
     */
    canWrite(): boolean {
        return this.wallet !== null;
    }

    //
    // MARK: Agent Information Methods
    //

    /**
     * Get agent information from the registry
     */
    async getAgentInfo(agentId: string): Promise<AgentInfo | null> {
        try {
            const cacheKey = `${CACHE_KEYS.AGENT_INFO}:${agentId}`;
            const cached = await this.runtime.getCache<AgentInfo>(cacheKey);
            if (cached) {
                logger.debug(`Cache hit for agent info: ${agentId}`);
                return cached;
            }

            logger.debug(`Fetching agent info for: ${agentId}`);
            const result = await this.contract.getAgent(agentId);

            const agentInfo: AgentInfo = {
                owner: result.owner as string,
                name: result.name as string,
                domain: result.domain as string,
                active: result.active as boolean,
                reputation: BigInt(result.reputation.toString()),
                lastUpdate: BigInt(result.lastUpdate.toString()),
            };

            await this.runtime.setCache(cacheKey, agentInfo);
            return agentInfo;
        } catch (error) {
            logger.error(`Error fetching agent info for ${agentId}:`, error as string);
            return null;
        }
    }

    /**
     * Check if an agent is active
     */
    async isAgentActive(agentId: string): Promise<boolean> {
        try {
            const cacheKey = `${CACHE_KEYS.ACTIVE_STATUS}:${agentId}`;
            const cached = await this.runtime.getCache<boolean>(cacheKey);
            if (cached !== undefined && cached !== null) {
                return cached;
            }

            const isActive = await this.contract.isAgentActive(agentId) as boolean;
            await this.runtime.setCache(cacheKey, isActive);
            return isActive;
        } catch (error) {
            logger.error(`Error checking agent active status for ${agentId}:`, error as string);
            return false;
        }
    }

    /**
     * Get agent reputation score
     */
    async getAgentReputation(agentId: string): Promise<ReputationScore | null> {
        try {
            const cacheKey = `${CACHE_KEYS.REPUTATION}:${agentId}`;
            const cached = await this.runtime.getCache<ReputationScore>(cacheKey);
            if (cached) {
                return cached;
            }

            const reputation = await this.contract.getAgentReputation(agentId);
            const score: ReputationScore = {
                agentId,
                score: BigInt(reputation.toString()),
                timestamp: Date.now(),
            };

            await this.runtime.setCache(cacheKey, score);
            return score;
        } catch (error) {
            logger.error(`Error fetching reputation for ${agentId}:`, error as string);
            return null;
        }
    }

    //
    // MARK: Agent Management Methods (Write Operations)
    //

    /**
     * Register a new agent in the ERC-8004 registry
     */
    async registerAgent(registration: AgentRegistration): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Registering agent: ${registration.agentId}`);
            const tx = await this.contract.registerAgent(
                registration.agentId,
                registration.name,
                registration.domain
            );

            const receipt = await tx.wait();
            logger.info(`Agent registered successfully. TX: ${receipt?.hash || 'unknown'}`);

            // Invalidate cache
            await this.invalidateAgentCache(registration.agentId);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error registering agent ${registration.agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    /**
     * Update agent information
     */
    async updateAgent(agentId: string, name: string, domain: string): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Updating agent: ${agentId}`);
            const tx = await this.contract.updateAgent(agentId, name, domain);
            const receipt = await tx.wait();
            logger.info(`Agent updated successfully. TX: ${receipt?.hash || 'unknown'}`);

            await this.invalidateAgentCache(agentId);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error updating agent ${agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    /**
     * Deactivate an agent
     */
    async deactivateAgent(agentId: string): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Deactivating agent: ${agentId}`);
            const tx = await this.contract.deactivateAgent(agentId);
            const receipt = await tx.wait();
            logger.info(`Agent deactivated successfully. TX: ${receipt?.hash || 'unknown'}`);

            await this.invalidateAgentCache(agentId);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error deactivating agent ${agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    //
    // MARK: Reputation Management Methods
    //

    /**
     * Endorse an agent (increase reputation)
     */
    async endorseAgent(endorsement: AgentEndorsement): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Endorsing agent ${endorsement.agentId} with amount ${endorsement.amount}`);
            const tx = await this.contract.endorseAgent(endorsement.agentId, endorsement.amount);
            const receipt = await tx.wait();
            logger.info(`Agent endorsed successfully. TX: ${receipt?.hash || 'unknown'}`);

            // Invalidate reputation cache
            await this.runtime.setCache(`${CACHE_KEYS.REPUTATION}:${endorsement.agentId}`, null as any);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error endorsing agent ${endorsement.agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    /**
     * Penalize an agent (decrease reputation)
     */
    async penalizeAgent(penalization: AgentEndorsement): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Penalizing agent ${penalization.agentId} by ${penalization.amount} points`);
            const tx = await this.contract.penalizeAgent(penalization.agentId, penalization.amount);
            const receipt = await tx.wait();
            logger.info(`Agent penalized successfully. TX: ${receipt?.hash || 'unknown'}`);

            // Invalidate reputation cache
            await this.runtime.setCache(`${CACHE_KEYS.REPUTATION}:${penalization.agentId}`, null as any);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error penalizing agent ${penalization.agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    /**
     * Report an agent (for malicious behavior)
     */
    async reportAgent(report: AgentReport): Promise<TransactionResult> {
        if (!this.canWrite()) {
            return {
                success: false,
                error: 'No wallet configured for write operations',
            };
        }

        try {
            logger.info(`Reporting agent ${report.agentId} for: ${report.reason}`);
            const tx = await this.contract.reportAgent(report.agentId, report.reason);
            const receipt = await tx.wait();
            logger.info(`Agent reported successfully. TX: ${receipt?.hash || 'unknown'}`);

            // Invalidate reputation cache
            await this.runtime.setCache(`${CACHE_KEYS.REPUTATION}:${report.agentId}`, null as any);

            return {
                success: true,
                transactionHash: receipt?.hash || '',
            };
        } catch (error) {
            logger.error(`Error reporting agent ${report.agentId}:`, error as string);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    //
    // MARK: Utility Methods
    //

    /**
     * Invalidate all cache entries for an agent
     */
    private async invalidateAgentCache(agentId: string): Promise<void> {
        await Promise.all([
            this.runtime.setCache(`${CACHE_KEYS.AGENT_INFO}:${agentId}`, null as any),
            this.runtime.setCache(`${CACHE_KEYS.REPUTATION}:${agentId}`, null as any),
            this.runtime.setCache(`${CACHE_KEYS.ACTIVE_STATUS}:${agentId}`, null as any),
        ]);
    }

    /**
     * Format reputation score for display
     */
    formatReputation(score: bigint): string {
        return ethers.formatUnits(score, 0); // Assuming reputation is stored as integer
    }

    /**
     * Validate Ethereum address format
     */
    isValidAddress(address: string): boolean {
        return ethers.isAddress(address);
    }

    //
    // MARK: Service Lifecycle
    //

    static async start(runtime: IAgentRuntime): Promise<ERC8004Service> {
        logger.info('Starting ERC8004Service');
        const service = new ERC8004Service(runtime);
        await service.initialize();
        return service;
    }

    static async stop(runtime: IAgentRuntime): Promise<void> {
        logger.info('Stopping ERC8004Service');
        const service = runtime.getService(ERC8004Service.serviceType);
        if (service) {
            await service.stop();
        }
    }

    async stop(): Promise<void> {
        logger.info('ERC8004Service stopped');
        // Cleanup if needed
    }
}

