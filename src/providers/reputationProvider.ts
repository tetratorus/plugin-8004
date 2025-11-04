import type { IAgentRuntime, Memory, Provider, ProviderResult, State } from '@elizaos/core';
import { logger } from '@elizaos/core';
import { ERC8004Service } from '../service';
import { ERC8004_SERVICE_NAME } from '../constants';

export const reputationProvider: Provider = {
    name: 'REPUTATION_PROVIDER',
    description: 'Provides reputation context from ERC-8004 on-chain registry',

    get: async (
        runtime: IAgentRuntime,
        _message: Memory,
        _state: State | undefined
    ): Promise<ProviderResult> => {
        try {
            const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
            if (!service) {
                logger.warn('ERC8004Service not available');
                return {
                    text: '',
                    values: {},
                    data: {},
                };
            }

            const agentId = runtime.agentId;

            // Fetch agent info and reputation in parallel
            const [agentInfo, reputationScore, isActive] = await Promise.all([
                service.getAgentInfo(agentId),
                service.getAgentReputation(agentId),
                service.isAgentActive(agentId),
            ]);

            if (!agentInfo || !reputationScore) {
                return {
                    text: 'Agent not registered in ERC-8004 reputation system.',
                    values: {
                        registered: false,
                    },
                    data: {
                        registered: false,
                    },
                };
            }

            const formattedScore = service.formatReputation(reputationScore.score);
            const lastUpdateDate = new Date(Number(agentInfo.lastUpdate) * 1000);

            const text = `
On-Chain Reputation Status:
- Agent ID: ${agentId}
- Name: ${agentInfo.name}
- Domain: ${agentInfo.domain}
- Status: ${isActive ? 'Active' : 'Inactive'}
- Reputation Score: ${formattedScore}
- Last Updated: ${lastUpdateDate.toISOString()}
- Owner Address: ${agentInfo.owner}
`.trim();

            return {
                text,
                values: {
                    registered: true,
                    agentId,
                    name: agentInfo.name,
                    domain: agentInfo.domain,
                    active: isActive,
                    reputation: formattedScore,
                    owner: agentInfo.owner,
                },
                data: {
                    agentInfo,
                    reputationScore,
                    isActive,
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

