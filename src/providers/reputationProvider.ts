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
 * Reputation Provider
 *
 * Provides ERC-8004 reputation information. Official path uses Identity + Reputation services (uint256);
 * legacy path uses ERC8004Service and checkAgentAcrossRegistries (string agentId).
 *
 * WHY branch on resolveCurrentAgent: one provider name for both contract types; we choose backend by
 * config so the LLM always gets "reputation context" without needing to know if the user is on official
 * or legacy. WHY we never call getAgentReputation in official branch: ReputationRegistry has no such
 * method; it has getSummary(agentId, ...). Calling the wrong method would cause runtime/ABI errors.
 */
export const reputationProvider: Provider = {
    name: 'REPUTATION_PROVIDER',
    description: 'Provides reputation context from ERC-8004 on-chain registries across all configured registries',

    get: async (
        runtime: IAgentRuntime,
        _message: Memory,
        _state: State | undefined
    ): Promise<ProviderResult> => {
        try {
            const resolved = await resolveCurrentAgent(runtime);

            if (resolved === null) {
                // WHY return a short message instead of throwing: so the LLM still gets context and can inform the user.
                return {
                    text: 'ERC-8004 not configured. Set ERC8004_AGENT_ID for official (numeric token ID) or add a legacy registry.',
                    values: { registered: false },
                    data: { registered: false },
                };
            }

            if (resolved.mode === 'official') {
                const identityService = runtime.getService<IdentityService>(SERVICE_NAMES.IDENTITY);
                const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);
                if (!identityService || !reputationService) {
                    return {
                        text: 'ERC-8004 official not available. Set ERC8004_AGENT_ID to your numeric token ID.',
                        values: { registered: false, agentId: resolved.agentId.toString() },
                        data: { registered: false, agentId: resolved.agentId.toString() },
                    };
                }
                const summary = await reputationService.getSummary(resolved.agentId);
                const owner = await identityService.getAgentOwner(resolved.agentId);
                const uri = await identityService.getAgentURI(resolved.agentId);
                const summaryStr = summary ? formatFeedbackSummary(summary) : 'No feedback yet.';
                let text = `ERC-8004 Reputation (official): Agent ID ${resolved.agentId}\n`;
                text += `- Owner: ${owner ?? 'unknown'}\n`;
                text += `- URI: ${uri ?? 'none'}\n`;
                text += `- Reputation: ${summaryStr}\n`;
                return {
                    text,
                    values: {
                        registered: true,
                        agentId: resolved.agentId.toString(),
                        feedbackSummary: summaryStr,
                    },
                    data: {
                        registered: true,
                        agentId: resolved.agentId.toString(),
                        owner: owner ?? null,
                        uri: uri ?? null,
                        summary: summary ?? null,
                    },
                };
            }

            // Legacy path: unchanged behavior. WHY keep block verbatim: custom registries and existing
            // deployments depend on this; refactoring could break them.
            const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
            if (!service) {
                return {
                    text: '',
                    values: { registered: false },
                    data: { registered: false },
                };
            }
            const agentId = resolved.agentId;

            const registryManager = service.getRegistryManager();
            const registries = await registryManager.getRegistries();
            const registrationResults = await service.checkAgentAcrossRegistries(agentId);

            // Collect reputation data from all registries
            const reputationData: Array<{
                registryId: string;
                registryName: string;
                agentInfo: any;
                isActive: boolean;
                reputation: string;
                reputationScore: bigint;
                lastUpdate: string;
            }> = [];

            for (const registry of registries) {
                const result = registrationResults.get(registry.id);
                if (result?.registered && result.agentInfo && result.reputation) {
                    const lastUpdateDate = result.agentInfo.lastUpdate
                        ? new Date(Number(result.agentInfo.lastUpdate) * 1000).toISOString()
                        : 'Unknown';

                    reputationData.push({
                        registryId: registry.id,
                        registryName: registry.name,
                        agentInfo: result.agentInfo,
                        isActive: result.isActive,
                        reputation: service.formatReputation(result.reputation.score),
                        reputationScore: result.reputation.score,
                        lastUpdate: lastUpdateDate,
                    });
                }
            }

            // If no reputation found in any registry
            if (reputationData.length === 0) {
                return {
                    text: 'Agent not registered in any ERC-8004 reputation registry.',
                    values: {
                        registered: false,
                        agentId,
                    },
                    data: {
                        registered: false,
                        agentId,
                        registries: registries.length,
                    },
                };
            }

            // Build reputation text across all registries
            let text = `ERC-8004 Reputation Status (${reputationData.length} of ${registries.length} registries):\n\n`;

            // Sort by reputation score (highest first)
            const sortedReputation = [...reputationData].sort((a, b) => {
                if (a.reputationScore > b.reputationScore) return -1;
                if (a.reputationScore < b.reputationScore) return 1;
                return 0;
            });

            for (const rep of sortedReputation) {
                text += `**${rep.registryName}** (${rep.registryId}):\n`;
                text += `- Name: ${rep.agentInfo.name}\n`;
                text += `- Domain: ${rep.agentInfo.domain}\n`;
                text += `- Status: ${rep.isActive ? 'Active' : 'Inactive'}\n`;
                text += `- Reputation Score: ${rep.reputation}\n`;
                text += `- Last Updated: ${rep.lastUpdate}\n`;
                text += `- Owner: ${rep.agentInfo.owner}\n\n`;
            }

            // Calculate aggregate stats
            const totalReputation = reputationData.reduce((sum, rep) => sum + rep.reputationScore, BigInt(0));
            const avgReputation = reputationData.length > 0
                ? totalReputation / BigInt(reputationData.length)
                : BigInt(0);
            const activeCount = reputationData.filter((rep) => rep.isActive).length;

            text += `**Summary:**\n`;
            text += `- Total Registries: ${registries.length}\n`;
            text += `- Registered In: ${reputationData.length}\n`;
            text += `- Active Registrations: ${activeCount}\n`;
            text += `- Average Reputation: ${service.formatReputation(avgReputation)}\n`;
            text += `- Total Reputation: ${service.formatReputation(totalReputation)}`;

            return {
                text,
                values: {
                    registered: true,
                    agentId,
                    totalRegistries: registries.length,
                    registeredCount: reputationData.length,
                    activeCount,
                    averageReputation: service.formatReputation(avgReputation),
                    totalReputation: service.formatReputation(totalReputation),
                },
                data: {
                    registered: true,
                    agentId,
                    reputationData,
                    totalRegistries: registries.length,
                    registeredCount: reputationData.length,
                    activeCount,
                    averageReputation: avgReputation,
                    totalReputation,
                },
            };
        } catch (error) {
            logger.error({ error }, 'Error in reputationProvider:');
            return {
                text: 'Error fetching reputation data',
                values: {},
                data: { error: error instanceof Error ? error.message : String(error) },
            };
        }
    },
};

