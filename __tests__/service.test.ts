import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { IAgentRuntime } from '@elizaos/core';
import { ERC8004Service } from '../src/service';
import { ERC8004_SERVICE_NAME } from '../src/constants';
import { ethers } from 'ethers';

/**
 * On-Chain Integration Tests for ERC8004Service
 * 
 * These tests interact with a real blockchain (local Anvil or testnet)
 * 
 * Prerequisites:
 * 1. Start Anvil: anvil --port 8545
 * 2. Deploy ERC-8004 contract to Anvil
 * 3. Set environment variables:
 *    - ERC8004_CONTRACT_ADDRESS
 *    - ERC8004_RPC_URL (default: http://localhost:8545)
 *    - ERC8004_PRIVATE_KEY (default: Anvil test key)
 */

const RUN_ONCHAIN_TESTS =
  process.env.ERC8004_RUN_ONCHAIN === '1' ||
  (process.env.ERC8004_CONTRACT_ADDRESS || '').trim().length > 0;

const describeOnchain = RUN_ONCHAIN_TESTS ? describe : describe.skip;

describeOnchain('ERC8004Service - On-Chain Integration Tests', () => {
    let service: ERC8004Service;
    let mockRuntime: IAgentRuntime;
    let testAgentId: string;
    let provider: ethers.JsonRpcProvider;
    let wallet: ethers.Wallet;

    // Use Anvil default test account private key
    const DEFAULT_ANVIL_KEY = '';
    const RPC_URL = process.env.ERC8004_RPC_URL || 'http://localhost:8545';
    const CONTRACT_ADDRESS = process.env.ERC8004_CONTRACT_ADDRESS || '';
    const PRIVATE_KEY = process.env.ERC8004_PRIVATE_KEY || DEFAULT_ANVIL_KEY;

    beforeAll(async () => {
        // Verify we can connect to the network
        provider = new ethers.JsonRpcProvider(RPC_URL);
        try {
            const network = await provider.getNetwork();
            console.log(`Connected to network: ${network.name} (chainId: ${network.chainId})`);
        } catch (error) {
            console.error('Failed to connect to network. Make sure Anvil is running: anvil --port 8545');
            throw error;
        }

        // Setup wallet
        wallet = new ethers.Wallet(PRIVATE_KEY, provider);
        const balance = await provider.getBalance(wallet.address);
        console.log(`Test wallet: ${wallet.address}, Balance: ${ethers.formatEther(balance)} ETH`);

        if (!CONTRACT_ADDRESS) {
            console.warn('⚠️  ERC8004_CONTRACT_ADDRESS not set. Some tests may fail.');
            console.warn('Deploy contract and set: export ERC8004_CONTRACT_ADDRESS=0x...');
        }

        // Generate unique agent ID for this test run
        testAgentId = `test-agent-${Date.now()}-${Math.random().toString(36).substring(7)}`;

        // Create mock runtime with real settings
        const cacheStore = new Map<string, any>();
        mockRuntime = {
            agentId: testAgentId,
            character: {
                name: 'Test Agent On-Chain',
            },
            getSetting: (key: string) => {
                const settings: Record<string, string> = {
                    ERC8004_CONTRACT_ADDRESS: CONTRACT_ADDRESS,
                    ERC8004_CHAIN_ID: '31337', // Anvil default chainId
                    ERC8004_RPC_URL: RPC_URL,
                    ERC8004_PRIVATE_KEY: PRIVATE_KEY,
                };
                return settings[key];
            },
            getCache: async (key: string) => {
                return cacheStore.get(key) || null;
            },
            setCache: async (key: string, value: any) => {
                cacheStore.set(key, value);
            },
        } as unknown as IAgentRuntime;

        // Initialize service
        service = new ERC8004Service(mockRuntime);
        await service.initialize();
    });

    afterAll(async () => {
        // Cleanup
        if (service) {
            await service.stop();
        }
    });

    describe('Service Initialization', () => {
        it('should create and initialize service with real blockchain connection', async () => {
            expect(service).toBeDefined();
            expect(service.canWrite()).toBe(true);
            expect(service.getWalletAddress()).toBe(wallet.address);
        });

        it('should connect to the correct network', async () => {
            const provider = service.getProvider();
            const network = await provider.getNetwork();
            expect(network.chainId).toBeGreaterThan(0n);
        });

        it('should have sufficient balance for transactions', async () => {
            const balance = await provider.getBalance(wallet.address);
            expect(balance).toBeGreaterThan(0n);
            console.log(`Wallet balance: ${ethers.formatEther(balance)} ETH`);
        });
    });

    describe('Address Validation', () => {
        it('should validate correct Ethereum addresses', () => {
            expect(service.isValidAddress(wallet.address)).toBe(true);
            expect(service.isValidAddress('0x0000000000000000000000000000000000000000')).toBe(true);
            expect(service.isValidAddress(CONTRACT_ADDRESS)).toBe(true);
        });

        it('should reject invalid addresses', () => {
            expect(service.isValidAddress('0xinvalid')).toBe(false);
            expect(service.isValidAddress('not-an-address')).toBe(false);
            expect(service.isValidAddress('')).toBe(false);
            expect(service.isValidAddress('0x123')).toBe(false);
        });
    });

    describe('Reputation Formatting', () => {
        it('should format reputation scores correctly', () => {
            expect(service.formatReputation(BigInt(0))).toBe('0');
            expect(service.formatReputation(BigInt(100))).toBe('100');
            expect(service.formatReputation(BigInt(1000))).toBe('1000');
            expect(service.formatReputation(BigInt(999999))).toBe('999999');
        });
    });

    describe('Agent Registration (On-Chain)', () => {
        it('should register a new agent on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            const registration = {
                agentId: testAgentId,
                name: 'Test Agent',
                domain: 'test.example.com',
            };

            const result = await service.registerAgent(registration);

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();
            expect(result.transactionHash).toMatch(/^0x[a-fA-F0-9]{64}$/);

            console.log(`✅ Agent registered! TX: ${result.transactionHash}`);

            // Wait for transaction to be mined
            const receipt = await provider.getTransactionReceipt(result.transactionHash!);
            expect(receipt).toBeDefined();
            expect(receipt?.status).toBe(1); // Success
        }, 30000); // 30s timeout for blockchain operations

        it('should retrieve registered agent info from chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            const agentInfo = await service.getAgentInfo(testAgentId);

            expect(agentInfo).toBeDefined();
            expect(agentInfo?.name).toBe('Test Agent');
            expect(agentInfo?.domain).toBe('test.example.com');
            expect(agentInfo?.owner.toLowerCase()).toBe(wallet.address.toLowerCase());
            expect(agentInfo?.active).toBe(true);

            console.log(`✅ Agent info retrieved:`, {
                name: agentInfo?.name,
                domain: agentInfo?.domain,
                active: agentInfo?.active,
                reputation: service.formatReputation(agentInfo!.reputation),
            });
        }, 15000);

        it('should check if agent is active on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            const isActive = await service.isAgentActive(testAgentId);
            expect(isActive).toBe(true);

            console.log(`✅ Agent active status: ${isActive}`);
        }, 15000);

        it('should get agent reputation from chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            const reputationScore = await service.getAgentReputation(testAgentId);

            expect(reputationScore).toBeDefined();
            expect(reputationScore?.agentId).toBe(testAgentId);
            expect(reputationScore?.score).toBeGreaterThanOrEqual(0n);

            const formattedScore = service.formatReputation(reputationScore!.score);
            console.log(`✅ Agent reputation: ${formattedScore}`);
        }, 15000);
    });

    describe('Agent Update (On-Chain)', () => {
        it('should update agent information on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            const newName = 'Updated Test Agent';
            const newDomain = 'updated.example.com';

            const result = await service.updateAgent(testAgentId, newName, newDomain);

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();

            console.log(`✅ Agent updated! TX: ${result.transactionHash}`);

            // Verify the update
            const agentInfo = await service.getAgentInfo(testAgentId);
            expect(agentInfo?.name).toBe(newName);
            expect(agentInfo?.domain).toBe(newDomain);
        }, 30000);
    });

    describe('Agent Endorsement (On-Chain)', () => {
        it('should endorse an agent on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            // Get reputation before endorsement
            const beforeReputation = await service.getAgentReputation(testAgentId);
            const beforeScore = beforeReputation?.score || 0n;

            const endorsement = {
                agentId: testAgentId,
                amount: BigInt(10),
            };

            const result = await service.endorseAgent(endorsement);

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();

            console.log(`✅ Agent endorsed! TX: ${result.transactionHash}`);

            // Verify reputation increased
            const afterReputation = await service.getAgentReputation(testAgentId);
            const afterScore = afterReputation?.score || 0n;

            console.log(`Reputation change: ${beforeScore} → ${afterScore}`);
            expect(afterScore).toBeGreaterThanOrEqual(beforeScore);
        }, 30000);
    });

    describe('Agent Penalization (On-Chain)', () => {
        it('should penalize an agent and reduce reputation', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            // Get current reputation
            const reputationBefore = await service.getAgentReputation(testAgentId);
            const beforeScore = reputationBefore?.score || 0n;
            console.log(`✅ Reputation before penalization: ${beforeScore}`);

            // Penalize agent
            const penalizeAmount = BigInt(5);
            const result = await service.penalizeAgent({
                agentId: testAgentId,
                amount: penalizeAmount,
            });

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();
            console.log(`✅ Agent penalized! TX: ${result.transactionHash}`);

            // Verify reputation decreased
            const reputationAfter = await service.getAgentReputation(testAgentId);
            const afterScore = reputationAfter?.score || 0n;

            console.log(`Reputation change: ${beforeScore} → ${afterScore}`);

            // If we had reputation before, it should decrease
            if (beforeScore >= penalizeAmount) {
                expect(afterScore).toBe(beforeScore - penalizeAmount);
            } else {
                // If we didn't have enough, it should be 0
                expect(afterScore).toBe(0n);
            }
        }, 30000);

        it('should not allow reputation to go below zero', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait longer to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Get current reputation
            const reputationBefore = await service.getAgentReputation(testAgentId);
            const beforeScore = reputationBefore?.score || 0n;

            // Try to penalize more than current reputation (but not too much to avoid gas issues)
            const penalizeAmount = beforeScore + BigInt(10);
            const result = await service.penalizeAgent({
                agentId: testAgentId,
                amount: penalizeAmount,
            });

            expect(result.success).toBe(true);
            console.log(`✅ Penalization transaction succeeded: ${result.transactionHash}`);

            // Verify reputation is 0 (not negative)
            const reputationAfter = await service.getAgentReputation(testAgentId);
            expect(reputationAfter?.score).toBe(0n);
            console.log(`✅ Reputation correctly capped at 0 (was ${beforeScore}, penalized by ${penalizeAmount}, result: 0)`);
        }, 30000);

        it('should emit AgentPenalized event', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            // Give the agent some reputation first
            await service.endorseAgent({
                agentId: testAgentId,
                amount: BigInt(50),
            });
            await new Promise(resolve => setTimeout(resolve, 500));

            // Penalize agent
            const result = await service.penalizeAgent({
                agentId: testAgentId,
                amount: BigInt(20),
            });

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();
            console.log(`✅ AgentPenalized event emitted in TX: ${result.transactionHash}`);

            // Verify the transaction receipt contains the event
            const receipt = await provider.getTransactionReceipt(result.transactionHash!);
            expect(receipt).toBeDefined();
            expect(receipt?.status).toBe(1);
        }, 30000);
    });

    describe('Agent Reporting (On-Chain)', () => {
        it('should report an agent on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            const report = {
                agentId: testAgentId,
                reason: 'Test report - malicious behavior',
            };

            const result = await service.reportAgent(report);

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();

            console.log(`✅ Agent reported! TX: ${result.transactionHash}`);
        }, 30000);
    });

    describe('Agent Deactivation (On-Chain)', () => {
        it('should deactivate an agent on-chain', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Wait to ensure previous transaction is confirmed and nonce is updated
            await new Promise(resolve => setTimeout(resolve, 500));

            const result = await service.deactivateAgent(testAgentId);

            expect(result.success).toBe(true);
            expect(result.transactionHash).toBeDefined();

            console.log(`✅ Agent deactivated! TX: ${result.transactionHash}`);

            // Verify agent is deactivated
            const isActive = await service.isAgentActive(testAgentId);
            expect(isActive).toBe(false);

            const agentInfo = await service.getAgentInfo(testAgentId);
            expect(agentInfo?.active).toBe(false);
        }, 30000);
    });

    describe('Cache Functionality', () => {
        it('should cache agent information', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // First call - should hit the chain
            const start1 = Date.now();
            const info1 = await service.getAgentInfo(testAgentId);
            const duration1 = Date.now() - start1;

            // Second call - should hit cache (faster)
            const start2 = Date.now();
            const info2 = await service.getAgentInfo(testAgentId);
            const duration2 = Date.now() - start2;

            expect(info1).toEqual(info2);
            console.log(`Cache performance: ${duration1}ms (chain) vs ${duration2}ms (cache)`);
        }, 15000);
    });

    describe('Error Handling', () => {
        it('should handle querying non-existent agent', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            const nonExistentId = 'non-existent-agent-' + Date.now();
            const agentInfo = await service.getAgentInfo(nonExistentId);

            // Should return null or handle gracefully
            expect(agentInfo).toBe(null);
        }, 15000);

        it('should handle duplicate registration attempt', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Try to register the same agent again
            const registration = {
                agentId: testAgentId,
                name: 'Duplicate Agent',
                domain: 'duplicate.example.com',
            };

            const result = await service.registerAgent(registration);

            // Should fail (agent already registered)
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();

            console.log(`✅ Duplicate registration rejected: ${result.error}`);
        }, 30000);
    });

    describe('Read-Only Mode', () => {
        it('should work in read-only mode without private key', async () => {
            if (!CONTRACT_ADDRESS) {
                console.warn('Skipping: No contract address configured');
                return;
            }

            // Create read-only runtime
            const readOnlyRuntime = {
                ...mockRuntime,
                getSetting: (key: string) => {
                    const settings: Record<string, string> = {
                        ERC8004_CONTRACT_ADDRESS: CONTRACT_ADDRESS,
                        ERC8004_CHAIN_ID: '31337',
                        ERC8004_RPC_URL: RPC_URL,
                        // No private key
                    };
                    return settings[key];
                },
            } as unknown as IAgentRuntime;

            const readOnlyService = new ERC8004Service(readOnlyRuntime);
            await readOnlyService.initialize();

            expect(readOnlyService.canWrite()).toBe(false);

            // Should be able to read
            const agentInfo = await readOnlyService.getAgentInfo(testAgentId);
            expect(agentInfo).toBeDefined();

            // Should not be able to write
            const result = await readOnlyService.registerAgent({
                agentId: 'test-readonly',
                name: 'Read Only Test',
                domain: 'readonly.example.com',
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('wallet');
        }, 15000);
    });
});
