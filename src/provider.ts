/**
 * Shared Provider/Wallet Manager for ERC-8004 Services
 * =====================================================
 * 
 * WHY THIS EXISTS:
 * ----------------
 * Before this, each service (and the legacy ERC8004Service) created its own
 * ethers.Wallet instance by reading the private key. This caused problems:
 * 
 * 1. DUPLICATE KEY LOADING: Same private key parsed multiple times, wasting
 *    resources and creating potential for inconsistency if keys differ.
 * 
 * 2. NO MULTI-CHAIN SUPPORT: Each service hardcoded its own provider setup,
 *    making it impossible to support multiple chains without code duplication.
 * 
 * 3. WALLET SPRAWL: Hard to track which services have write access and whether
 *    they're all using the same wallet address.
 * 
 * SOLUTION:
 * ---------
 * This ERC8004Provider is a singleton (per runtime) that manages:
 * - One wallet instance derived from the private key
 * - Providers for ALL configured chains (from chain-registry.ts)
 * - Connection of wallet to different chains on-demand via getWallet(chainId)
 * 
 * Services call getSharedProvider(runtime) and get the same instance,
 * ensuring consistency and avoiding duplicate initialization.
 * 
 * WHY SINGLETON PER RUNTIME (not global):
 * ---------------------------------------
 * Different agent runtimes may have different private keys configured.
 * A WeakMap keyed by runtime ensures isolation while still sharing within
 * the same runtime. WeakMap also allows garbage collection when runtime dies.
 */

import { ethers } from 'ethers';
import type { IAgentRuntime } from '@elizaos/core';
import { CHAINS, DEFAULT_CHAIN_KEY, getChain, type ChainConfig } from './chain-registry';

export const ERC8004_PROVIDER_NAME = 'ERC8004_PROVIDER';

/**
 * Shared provider/wallet manager for ERC-8004 services.
 * 
 * WHY NOT A SERVICE: This is infrastructure, not a plugin component. Services
 * are registered with the runtime and have lifecycle hooks. This is just a
 * utility that services use internally. Making it a Service would add complexity
 * without benefit.
 */
export class ERC8004Provider {
    private providers: Map<number, ethers.JsonRpcProvider> = new Map();
    private wallet: ethers.Wallet | null = null;
    private defaultChainId: number;
    private initialized = false;
    private initPromise: Promise<void> | null = null;

    constructor(private runtime: IAgentRuntime) {
        const defaultChain = getChain(DEFAULT_CHAIN_KEY);
        this.defaultChainId = defaultChain?.chainId || 11155111;
    }

    /**
     * Initialize providers and wallet.
     * 
     * WHY ASYNC: Provider initialization may involve network calls to verify
     * connectivity. We don't want to block the constructor.
     * 
     * WHY IDEMPOTENT: Services may call getSharedProvider() multiple times.
     * The initialized flag ensures we only do setup once.
     * 
     * WHY PROMISE GATE: Concurrent calls to initialize() share the same promise
     * to prevent duplicate initialization work.
     */
    async initialize(): Promise<void> {
        if (this.initPromise) return this.initPromise;
        
        this.initPromise = (async () => {
            if (this.initialized) return;

            // WHY FALLBACK TO EVM_PRIVATE_KEY: Many users already have EVM_PRIVATE_KEY
            // configured for plugin-evm. Using it as fallback means they don't need
            // to configure yet another key for ERC-8004 operations.
            const privateKey = this.runtime.getSetting('ERC8004_PRIVATE_KEY')
                || this.runtime.getSetting('EVM_PRIVATE_KEY');

            // WHY INITIALIZE ALL CHAINS UPFRONT: The CHAINS object is small (2-3 entries).
            // Creating providers for all of them at startup is cheap and means we can
            // switch chains instantly without lazy initialization complexity.
            for (const config of Object.values(CHAINS)) {
                try {
                    const provider = new ethers.JsonRpcProvider(config.rpcUrl);
                    this.providers.set(config.chainId, provider);
                    this.runtime.logger.debug(`ERC8004Provider: Initialized provider for ${config.name} (${config.chainId})`);
                } catch (error) {
                    // WHY WARN NOT ERROR: A failed provider for one chain shouldn't block
                    // the entire plugin. The user might only care about ETH Sepolia.
                    this.runtime.logger.warn(`ERC8004Provider: Failed to initialize provider for ${config.name}: ${error}`);
                }
            }

            // WHY CONTINUE WITHOUT WALLET: Read-only mode is valid and useful.
            // Many users want to query agent info or reputation without ever writing.
            // We only need a wallet for register/feedback operations.
            const privateKeyStr = privateKey && typeof privateKey === 'string' ? privateKey : undefined;
            if (privateKeyStr) {
                try {
                    const defaultProvider = this.providers.get(this.defaultChainId);
                    if (!defaultProvider) {
                        throw new Error(`No provider for default chain ${this.defaultChainId}`);
                    }
                    // WHY CONNECT TO DEFAULT PROVIDER: Wallet needs a provider to estimate
                    // gas and get nonces. We connect to default; getWallet(chainId) reconnects
                    // to the appropriate chain when called.
                    this.wallet = new ethers.Wallet(privateKeyStr, defaultProvider);
                    this.runtime.logger.info(`ERC8004Provider: Wallet initialized - ${this.wallet.address}`);
                } catch (error) {
                    this.runtime.logger.error(`ERC8004Provider: Failed to create wallet: ${error}`);
                }
            } else {
                this.runtime.logger.warn(
                    'ERC8004Provider: No private key configured - read-only mode. ' +
                    'Set ERC8004_PRIVATE_KEY or EVM_PRIVATE_KEY to enable write operations.'
                );
            }

            this.initialized = true;
        })();
        
        return this.initPromise;
    }

    /**
     * Get provider for a specific chain.
     */
    getProvider(chainId?: number): ethers.JsonRpcProvider {
        const cid = chainId || this.defaultChainId;
        const provider = this.providers.get(cid);
        if (!provider) {
            throw new Error(`No provider configured for chain ${cid}`);
        }
        return provider;
    }

    /**
     * Get wallet connected to a specific chain.
     * 
     * WHY RECONNECT EACH TIME: ethers.Wallet.connect() returns a NEW Wallet instance
     * connected to the specified provider. This is cheap (no network calls) and
     * ensures the wallet is always connected to the right chain for the operation.
     * 
     * WHY NOT CACHE CONNECTED WALLETS: The overhead of connect() is negligible,
     * and caching would add complexity. Services typically do one operation per
     * call, so we'd be caching for no benefit.
     */
    getWallet(chainId?: number): ethers.Wallet | null {
        if (!this.wallet) return null;
        const provider = this.getProvider(chainId);
        return this.wallet.connect(provider);
    }

    /**
     * Get wallet address, or null if no wallet configured.
     */
    getWalletAddress(): string | null {
        return this.wallet?.address || null;
    }

    /**
     * Check if write operations are available.
     */
    canWrite(): boolean {
        return this.wallet !== null;
    }

    /**
     * Get the default chain ID.
     */
    getDefaultChainId(): number {
        return this.defaultChainId;
    }

    /**
     * Get chain config for a chain ID.
     */
    getChainConfig(chainId?: number): ChainConfig | null {
        const cid = chainId || this.defaultChainId;
        for (const config of Object.values(CHAINS)) {
            if (config.chainId === cid) return config;
        }
        return null;
    }

    /**
     * Check if a chain is supported.
     */
    isChainSupported(chainId: number): boolean {
        return this.providers.has(chainId);
    }

    /**
     * Get all supported chain IDs.
     */
    getSupportedChainIds(): number[] {
        return Array.from(this.providers.keys());
    }
}

/**
 * Singleton management - one provider per runtime.
 * 
 * WHY WEAKMAP: WeakMap allows the provider to be garbage collected when the
 * runtime is no longer referenced. This prevents memory leaks in long-running
 * processes where agents may be created and destroyed.
 */
const providerInstances = new WeakMap<IAgentRuntime, ERC8004Provider>();

/**
 * Get or create the shared provider instance for a runtime.
 * 
 * WHY THIS PATTERN (instead of just exporting the class):
 * -------------------------------------------------------
 * 1. ENSURES SINGLETON: Multiple services calling this get the same instance.
 * 2. HANDLES INITIALIZATION: Async init is done once and awaited.
 * 3. SIMPLE API: Services just call `await getSharedProvider(runtime)`.
 * 
 * WHY STORE BEFORE AWAIT: Prevents race condition where concurrent callers
 * both create new instances. The first caller stores the instance immediately,
 * and subsequent callers reuse it.
 * 
 * Alternative considered: Making ERC8004Provider a Service. Rejected because
 * Services have lifecycle overhead we don't need, and other services would
 * need to do runtime.getService() which might fail if init order is wrong.
 */
export async function getSharedProvider(runtime: IAgentRuntime): Promise<ERC8004Provider> {
    let provider = providerInstances.get(runtime);
    if (!provider) {
        provider = new ERC8004Provider(runtime);
        providerInstances.set(runtime, provider);
        await provider.initialize();
    } else {
        await provider.initialize();
    }
    return provider;
}
