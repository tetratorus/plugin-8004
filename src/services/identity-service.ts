/**
 * IdentityService - Official ERC-8004 IdentityRegistry Operations
 * ================================================================
 * 
 * WHY A SEPARATE SERVICE (not merged with ReputationService):
 * -----------------------------------------------------------
 * 1. MIRRORS CONTRACT ARCHITECTURE: ERC-8004 spec defines separate contracts
 *    for identity (IdentityRegistry) and reputation (ReputationRegistry).
 *    Separate services make it clear which contract each operation targets.
 * 
 * 2. INDEPENDENT CONCERNS: Identity and reputation have different lifecycles.
 *    An agent can exist without any feedback. Separating them avoids coupling.
 * 
 * 3. EASIER TESTING: Can mock/test identity operations without reputation.
 * 
 * WHY NOT EXTEND THE LEGACY ERC8004Service:
 * -----------------------------------------
 * The legacy service uses a completely different contract interface (string-based
 * agentId, combined registry). Trying to make it do both would be confusing.
 * Better to have clean, focused services that do one thing well.
 * 
 * OPERATIONS SUPPORTED:
 * ---------------------
 * - register() - Mint new agent NFT with metadata
 * - setAgentURI() - Update agent's metadata URI
 * - getAgentURI() - Read agent's current URI
 * - getAgentOwner() - Check who owns an agent NFT
 * - getMetadata() / setMetadata() - Key-value metadata storage
 */

import { Service, type IAgentRuntime } from '@elizaos/core';
import { ethers } from 'ethers';
import { getSharedProvider, type ERC8004Provider } from '../provider';
import { IDENTITY_REGISTRY_ABI } from '../abis';
import { CHAINS, buildAgentRegistry, type ChainConfig } from '../chain-registry';
import { generateDataUri, createRegistrationFile } from '../utils/agent-uri';
import type { 
    AgentId, 
    AgentRegistrationFile, 
    RegistrationResult,
    TransactionResult,
} from '../types';
import { CACHE_KEYS } from '../constants';
import { SERVICE_NAMES } from '../types';

/**
 * Service for interacting with official ERC-8004 IdentityRegistry.
 * 
 * WHY EXTEND Service: elizaOS services have lifecycle management (start/stop),
 * are registered with the runtime, and can be retrieved via runtime.getService().
 * This is the standard pattern for stateful plugin components.
 */
export class IdentityService extends Service {
    static serviceType = SERVICE_NAMES.IDENTITY;
    capabilityDescription = 'Register and manage agent identity on official ERC-8004 IdentityRegistry';

    private provider!: ERC8004Provider;
    private contracts: Map<number, ethers.Contract> = new Map();

    constructor(protected runtime: IAgentRuntime) {
        super();
    }

    /**
     * Initialize the service - creates contracts for all configured chains.
     */
    async initialize(): Promise<void> {
        // Get shared provider (creates wallet if key available)
        this.provider = await getSharedProvider(this.runtime);

        // Create contract instances for each chain with IdentityRegistry
        for (const [key, config] of Object.entries(CHAINS)) {
            if (!config.identityRegistry) continue;

            try {
                const ethersProvider = this.provider.getProvider(config.chainId);
                const wallet = this.provider.getWallet(config.chainId);
                const signer = wallet || ethersProvider;

                const contract = new ethers.Contract(
                    config.identityRegistry,
                    IDENTITY_REGISTRY_ABI,
                    signer
                );
                this.contracts.set(config.chainId, contract);
                this.runtime.logger.debug(`IdentityService: Contract ready for ${config.name}`);
            } catch (error) {
                this.runtime.logger.warn(`IdentityService: Failed to create contract for ${config.name}: ${error}`);
            }
        }

        this.runtime.logger.info('IdentityService initialized');
    }

    //
    // REGISTRATION
    //

    /**
     * Register a new agent on the IdentityRegistry.
     * 
     * Flow:
     * 1. Create initial registration file (without agentId)
     * 2. Generate data: URI from the file
     * 3. Call register(agentURI) on-chain → receive agentId
     * 4. Update registration file with agentId
     * 5. Call setAgentURI() to update with complete file
     * 
     * @param params.name - Agent display name
     * @param params.description - Agent description  
     * @param params.services - Optional service endpoints
     * @param params.image - Optional image URL
     * @param params.agentURI - Optional: provide your own URI instead of generating
     * @param params.chainId - Optional: target chain (default: ETH Sepolia)
     * @param params.skipUriUpdate - Optional: skip the post-registration URI update
     */
    async register(params: {
        name: string;
        description: string;
        services?: AgentRegistrationFile['services'];
        image?: string;
        agentURI?: string;
        chainId?: number;
        skipUriUpdate?: boolean;
    }): Promise<RegistrationResult> {
        const chainId = params.chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(chainId);

        if (!contract) {
            throw new Error(`No IdentityRegistry contract for chain ${chainId}`);
        }

        if (!this.provider.canWrite()) {
            throw new Error('No wallet configured - set ERC8004_PRIVATE_KEY or EVM_PRIVATE_KEY');
        }

        const chainConfig = this.provider.getChainConfig(chainId);
        if (!chainConfig) {
            throw new Error(`Unknown chain ${chainId}`);
        }

        // Step 1: Create initial registration file or use provided URI
        let agentURI: string;
        if (params.agentURI) {
            agentURI = params.agentURI;
        } else {
            const initialFile = createRegistrationFile({
                name: params.name,
                description: params.description,
                services: params.services,
                image: params.image,
            });
            agentURI = generateDataUri(initialFile);
        }

        // Step 2: Register on-chain
        this.runtime.logger.info(`Registering "${params.name}" on ${chainConfig.name}...`);
        
        let tx: ethers.ContractTransactionResponse;
        try {
            tx = await contract['register(string)'](agentURI);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.runtime.logger.error(`Registration failed: ${msg}`);
            throw new Error(`Registration transaction failed: ${msg}`);
        }

        const receipt = await tx.wait();
        if (!receipt) {
            throw new Error('Transaction receipt not available');
        }

        // Step 3: Parse agentId from Registered event
        let agentId: AgentId | undefined;
        for (const log of receipt.logs) {
            try {
                const parsed = contract.interface.parseLog({
                    topics: log.topics as string[],
                    data: log.data,
                });
                if (parsed?.name === 'Registered') {
                    agentId = BigInt(parsed.args.agentId);
                    break;
                }
            } catch {
                // Not our event, continue
            }
        }

        if (agentId === undefined) {
            throw new Error('Registration transaction did not emit Registered event');
        }

        const agentRegistry = buildAgentRegistry(chainId, chainConfig.identityRegistry);

        const result: RegistrationResult = {
                agentId,
                txHash: receipt.hash,
                chainId,
                agentRegistry,
            };

        this.runtime.logger.info(`Agent registered! ID: ${agentId}, TX: ${receipt.hash}`);

        // Step 4: Update URI with agentId (unless skipped or using custom URI)
        if (!params.skipUriUpdate && !params.agentURI) {
            try {
                const updatedFile = createRegistrationFile({
                    name: params.name,
                    description: params.description,
                    services: params.services,
                    image: params.image,
                    registration: result,
                });
                const updatedUri = generateDataUri(updatedFile);

                this.runtime.logger.info('Updating agentURI with registration info...');
                const updateTx = await contract.setAgentURI(agentId, updatedUri);
                await updateTx.wait();
                this.runtime.logger.info('agentURI updated successfully');

                // Invalidate cache with resolved chainId
                const cacheKey = `${CACHE_KEYS.AGENT_URI}:${chainId}:${agentId}`;
                await this.runtime.setCache(cacheKey, null as any);
            } catch (error) {
                // Non-fatal - agent is registered, just URI update failed
                this.runtime.logger.warn(`Failed to update agentURI: ${error}`);
            }
        }

        // Step 5: Set agentWallet to the registering wallet (payment-receiving address)
        const walletAddress = this.provider.getWalletAddress();
        if (walletAddress) {
            try {
                this.runtime.logger.info('Setting agentWallet for payment receiving...');
                const walletResult = await this.setAgentWallet(agentId, walletAddress, chainId);
                if (walletResult.success && walletResult.transactionHash) {
                    result.setAgentWalletTxHash = walletResult.transactionHash;
                    this.runtime.logger.info(`agentWallet set to ${walletAddress}, TX: ${walletResult.transactionHash}`);
                } else {
                    this.runtime.logger.warn(`agentWallet not set: ${walletResult.error}`);
                }
            } catch (error) {
                this.runtime.logger.warn(`Failed to set agentWallet (non-fatal): ${error}`);
            }
        } else {
            this.runtime.logger.debug('No wallet address available to set agentWallet');
        }

        return result;
    }

    //
    // URI MANAGEMENT
    //

    /**
     * Get agent's tokenURI.
     */
    async getAgentURI(agentId: AgentId, chainId?: number): Promise<string | null> {
        const cid = chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);
        if (!contract) return null;

        // Check cache - use resolved chainId consistently
        const cacheKey = `${CACHE_KEYS.AGENT_URI}:${cid || 'default'}:${agentId}`;
        const cached = await this.runtime.getCache<string>(cacheKey);
        // Review: uses consistent resolved cid for both cache key and contract lookup to avoid mismatches
        if (cached) return cached;

        try {
            const uri = await contract.tokenURI(agentId);
            await this.runtime.setCache(cacheKey, uri);
            return uri;
        } catch {
            return null;
        }
    }

    /**
     * Update agent's tokenURI.
     */
    async setAgentURI(agentId: AgentId, newURI: string, chainId?: number): Promise<TransactionResult> {
        const cid = chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);

        if (!contract) {
            return { success: false, error: `No contract for chain ${cid}` };
        }

        if (!this.provider.canWrite()) {
            return { success: false, error: 'No wallet configured' };
        }

        try {
            const tx = await contract.setAgentURI(agentId, newURI);
            const receipt = await tx.wait();

            // Invalidate cache using consistent resolved chainId
            const cacheKey = `${CACHE_KEYS.AGENT_URI}:${chainId}:${agentId}`;
            await this.runtime.setCache(cacheKey, null as any);

            return { success: true, transactionHash: receipt?.hash };
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : String(error) };
        }
    }

    //
    // OWNERSHIP
    //

    /**
     * Get agent's owner address.
     */
    async getAgentOwner(agentId: AgentId, chainId?: number): Promise<string | null> {
        const contract = this.contracts.get(chainId ?? this.provider.getDefaultChainId());
        if (!contract) return null;

        try {
            return await contract.ownerOf(agentId);
        } catch {
            return null;
        }
    }

    /**
     * Get number of agents owned by an address.
     */
    async getOwnedAgentCount(address?: string, chainId?: number): Promise<number> {
        const contract = this.contracts.get(chainId ?? this.provider.getDefaultChainId());
        if (!contract) return 0;

        const addr = address || this.provider.getWalletAddress();
        if (!addr) return 0;

        try {
            const balance = await contract.balanceOf(addr);
            return Number(balance);
        } catch {
            return 0;
        }
    }

    /**
     * Check if the configured wallet owns an agent.
     */
    async walletOwnsAgent(agentId: AgentId, chainId?: number): Promise<boolean> {
        const walletAddress = this.provider.getWalletAddress();
        if (!walletAddress) return false;

        const owner = await this.getAgentOwner(agentId, chainId);
        return owner?.toLowerCase() === walletAddress.toLowerCase();
    }

    //
    // METADATA
    //

    /**
     * Get agent metadata by key.
     */
    async getMetadata(agentId: AgentId, key: string, chainId?: number): Promise<Uint8Array | null> {
        const contract = this.contracts.get(chainId ?? this.provider.getDefaultChainId());
        if (!contract) return null;

        try {
            const data = await contract.getMetadata(agentId, key);
            return ethers.getBytes(data);
        } catch {
            return null;
        }
    }

    /**
     * Set agent metadata.
     */
    async setMetadata(
        agentId: AgentId, 
        key: string, 
        value: Uint8Array, 
        chainId?: number
    ): Promise<TransactionResult> {
        const cid = chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);

        if (!contract) {
            return { success: false, error: `No contract for chain ${cid}` };
        }

        if (!this.provider.canWrite()) {
            return { success: false, error: 'No wallet configured' };
        }

        try {
            const tx = await contract.setMetadata(agentId, key, value);
            const receipt = await tx.wait();
            return { success: true, transactionHash: receipt?.hash };
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : String(error) };
        }
    }

    /**
     * Get agent's receiving wallet (agentWallet metadata).
     */
    async getAgentWallet(agentId: AgentId, chainId?: number): Promise<string | null> {
        const contract = this.contracts.get(chainId ?? this.provider.getDefaultChainId());
        if (!contract) return null;

        try {
            const wallet = await contract.getAgentWallet(agentId);
            return wallet === ethers.ZeroAddress ? null : wallet;
        } catch {
            return null;
        }
    }

    /**
     * Set agent's payment-receiving wallet (EIP-712 signed).
     * The signer must be the agent owner or an approved operator.
     * Used as second step after registration so agents that accept payments have a known address on-chain.
     *
     * EIP-712 domain/type must match the IdentityRegistry contract. If the call reverts,
     * the deployed contract may use a different domain name/version or type name.
     */
    async setAgentWallet(
        agentId: AgentId,
        newWallet: string,
        chainId?: number
    ): Promise<TransactionResult> {
        const cid = chainId ?? this.provider.getDefaultChainId();
        const contract = this.contracts.get(cid);
        const chainConfig = this.provider.getChainConfig(cid);

        if (!contract || !chainConfig) {
            return { success: false, error: `No IdentityRegistry for chain ${cid}` };
        }

        const wallet = this.provider.getWallet(cid);
        if (!wallet) {
            return { success: false, error: 'No wallet configured - set ERC8004_PRIVATE_KEY or EVM_PRIVATE_KEY' };
        }

        const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600); // 1 hour
        const verifyingContract = ethers.getAddress(chainConfig.identityRegistry);

        const domain = {
            name: 'ERC8004IdentityRegistry',
            version: '1',
            chainId: cid,
            verifyingContract,
        };
        const types = {
            SetAgentWallet: [
                { name: 'agentId', type: 'uint256' },
                { name: 'newWallet', type: 'address' },
                { name: 'deadline', type: 'uint256' },
            ],
        };
        const value = {
            agentId,
            newWallet: ethers.getAddress(newWallet),
            deadline,
        };

        try {
            const signature = await wallet.signTypedData(domain, types, value);
            const tx = await contract.setAgentWallet(agentId, value.newWallet, deadline, signature);
            const receipt = await tx.wait();
            return { success: true, transactionHash: receipt?.hash };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.runtime.logger.error(`setAgentWallet failed: ${msg}`);
            return { success: false, error: msg };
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
        return this.contracts.get(chainId ?? this.provider.getDefaultChainId()) || null;
    }

    /**
     * Check if write operations are available.
     */
    canWrite(): boolean {
        return this.provider.canWrite();
    }

    /**
     * Get wallet address.
     */
    getWalletAddress(): string | null {
        return this.provider.getWalletAddress();
    }

    //
    // SERVICE LIFECYCLE
    //

    static async start(runtime: IAgentRuntime): Promise<IdentityService> {
        runtime.logger.info('Starting IdentityService');
        const service = new IdentityService(runtime);
        await service.initialize();
        return service;
    }

    async stop(): Promise<void> {
        this.runtime.logger.info('IdentityService stopped');
    }
}
