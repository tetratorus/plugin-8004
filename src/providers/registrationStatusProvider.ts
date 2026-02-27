import type { IAgentRuntime, Memory, Provider, ProviderResult, State } from '@elizaos/core';
import { logger } from '@elizaos/core';
import { ERC8004Service } from '../service';
import { ERC8004_SERVICE_NAME } from '../constants';
import { IdentityService } from '../services/identity-service';
import { ReputationService } from '../services/reputation-service';
import { SERVICE_NAMES } from '../types';
import { resolveCurrentAgent } from '../utils/agent-resolver';
import { formatFeedbackSummary } from '../utils/format-reputation';

/**
 * Registration Status Provider
 *
 * Provides ERC-8004 registration status. Official path uses Identity + Reputation services;
 * legacy path uses ERC8004Service and checkAgentAcrossRegistries.
 *
 * WHY same resolution pattern as reputationProvider: consistency and one UX; official path does not
 * require ERC8004Service so deployments with only Identity + Reputation contracts still get status.
 */
export const registrationStatusProvider: Provider = {
    name: 'ERC8004_REGISTRATION_STATUS',
    description: 'Provides ERC-8004 on-chain registration status and availability information',

    get: async (
        runtime: IAgentRuntime,
        _message: Memory,
        _state: State | undefined
    ): Promise<ProviderResult> => {
        try {
            const resolved = await resolveCurrentAgent(runtime);

            if (resolved === null) {
                // Review: checks registryManager to determine service availability after agent resolution.
                const serviceAvailable = !!registryManager;
            return {
                    text: 'ERC-8004 not configured. Set ERC8004_AGENT_ID for official (numeric token ID) or add a legacy registry.',
                    values: { serviceAvailable: false, registered: false },
                    data: { serviceAvailable: false, registered: false },
                };
            }

            if (resolved.mode === 'official') {
                const identityService = runtime.getService<IdentityService>(SERVICE_NAMES.IDENTITY);
                const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);
                if (!identityService) {
                    return {
                        text: 'ERC-8004 official not available. Set ERC8004_AGENT_ID to your numeric token ID.',
                        values: { serviceAvailable: false, registered: false, agentId: resolved.agentId.toString() },
                        data: { serviceAvailable: false, registered: false, agentId: resolved.agentId.toString() },
                    };
                }
                const owner = await identityService.getAgentOwner(resolved.agentId);
                const uri = await identityService.getAgentURI(resolved.agentId);
                const owns = await identityService.walletOwnsAgent(resolved.agentId);
                const isRegistered = owner !== null;
                const walletAddress = identityService.getWalletAddress();
                const canWrite = identityService.canWrite();
                let summaryStr = 'No feedback yet.';
                if (reputationService) {
                    const summary = await reputationService.getSummary(resolved.agentId);
                    if (summary) summaryStr = formatFeedbackSummary(summary);
                }
                let text = `ERC-8004 Registration Status (official):\n\n`;
                text += `- Mode: official\n`;
                text += `- Agent ID: ${resolved.agentId}\n`;
                text += `- Owner: ${owner ?? 'unknown'}\n`;
                text += `- URI: ${uri ?? 'none'}\n`;
                text += `- Wallet owns agent: ${owns}\n`;
                text += `- Reputation: ${summaryStr}\n`;
                text += `- Wallet: ${walletAddress ?? 'Not configured'}\n`;
                text += `- Write Mode: ${canWrite ? 'Enabled' : 'Read-only'}\n`;
                return {
                    text,
                    values: {
                        serviceAvailable: true,
                        registered: isRegistered,
                        agentId: resolved.agentId.toString(),
                        canWrite,
                        walletAddress: walletAddress ?? null,
                        canRegister: canWrite && !isRegistered,
                    },
                    data: {
                        serviceAvailable: true,
                        registered: isRegistered,
                        agentId: resolved.agentId.toString(),
                        owner: owner ?? null,
                        uri: uri ?? null,
                        walletOwnsAgent: owns,
                        canWrite,
                        walletAddress: walletAddress ?? null,
                        canRegister: canWrite && !isRegistered,
                    },
                };
            // Review: maintains legacy compatibility to prevent disruptions in custom registries.
            }

            // Legacy path: unchanged behavior. WHY keep verbatim: same as reputationProvider; avoid breaking legacy/custom registries.
            const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
            if (!service) {
                return {
                    text: 'ERC-8004 service not available. Install @elizaos/plugin-8004 to enable on-chain registration.',
                    values: { serviceAvailable: false, registered: false },
                    data: { serviceAvailable: false, registered: false },
                };
            }
            const agentId = resolved.agentId;
            const walletAddress = service.getWalletAddress();
            const canWrite = service.canWrite();
            const contract = service.getContract();

            const registryManager = service.getRegistryManager();
            const registries = await registryManager.getRegistries();
            const registrationResults = await service.checkAgentAcrossRegistries(agentId);

            // Count registrations
            const registeredRegistries: Array<{ registryId: string; registryName: string; agentInfo: any; isActive: boolean; reputation: string }> = [];
            const unregisteredRegistries: Array<{ registryId: string; registryName: string }> = [];

            for (const registry of registries) {
                const result = registrationResults.get(registry.id);
                if (result?.registered && result.agentInfo) {
                    registeredRegistries.push({
                        registryId: registry.id,
                        registryName: registry.name,
                        agentInfo: result.agentInfo,
                        isActive: result.isActive,
                        reputation: result.reputation ? service.formatReputation(result.reputation.score) : '0',
                    });
                } else {
                    unregisteredRegistries.push({
                        registryId: registry.id,
                        registryName: registry.name,
                    });
                }
            }

            const totalRegistries = registries.length;
            const registeredCount = registeredRegistries.length;
            const unregisteredCount = unregisteredRegistries.length;

            // Build status text
            let text = `ERC-8004 Registration Status:\n\n`;
            text += `Registered in ${registeredCount} of ${totalRegistries} registries.\n\n`;

            if (registeredRegistries.length > 0) {
                text += `**Registered Registries:**\n`;
                for (const reg of registeredRegistries) {
                    text += `- ${reg.registryName} (${reg.registryId}): Registered, ${reg.isActive ? 'Active' : 'Inactive'}, Reputation: ${reg.reputation}\n`;
                }
                text += `\n`;
            }

            if (unregisteredRegistries.length > 0) {
                text += `**Not Registered In:**\n`;
                for (const reg of unregisteredRegistries) {
                    text += `- ${reg.registryName} (${reg.registryId}): NOT registered\n`;
                }
                text += `\n`;
            }

            text += `**Configuration:**\n`;
            text += `- Agent ID: ${agentId}\n`;
            text += `- Wallet: ${walletAddress || 'Not configured'}\n`;
            text += `- Write Mode: ${canWrite ? 'Enabled' : 'Read-only'}\n`;
            text += `\n`;

            if (unregisteredCount > 0) {
                text += `Use REGISTER_AGENT_ERC8004 to register in a specific registry.\n`;
            }
            text += `Use ADD_REGISTRY_ERC8004 to add more registries.\n`;
            text += `Use LIST_REGISTRIES_ERC8004 to see all configured registries.`;

            return {
                text,
                values: {
                    serviceAvailable: true,
                    totalRegistries,
                    registeredCount,
                    unregisteredCount,
                    registered: registeredCount > 0,
                    canWrite,
                    agentId,
                    walletAddress: walletAddress || null,
                    canRegister: canWrite,
                },
                data: {
                    serviceAvailable: true,
                    totalRegistries,
                    registeredCount,
                    unregisteredCount,
                    registered: registeredCount > 0,
                    registeredRegistries,
                    unregisteredRegistries,
                    canWrite,
                    agentId,
                    walletAddress: walletAddress || null,
                    canRegister: canWrite,
                },
            };
        } catch (error) {
            logger.error({ error }, 'Error in registrationStatusProvider:');
            return {
                text: 'Error fetching ERC-8004 registration status',
                values: {
                    error: error instanceof Error ? error.message : String(error),
                },
                data: {
                    error: error instanceof Error ? error.message : String(error),
                },
            };
        }
    },
};
