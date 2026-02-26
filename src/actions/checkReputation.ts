import type {
    Action,
    ActionResult,
    HandlerCallback,
    IAgentRuntime,
    Memory,
    State,
    Content,
} from '@elizaos/core';
import {
    logger,
    composePromptFromState,
    ModelType,
    parseJSONObjectFromText,
} from '@elizaos/core';
import { ERC8004Service } from '../service';
import { ERC8004_SERVICE_NAME } from '../constants';
import { ReputationService } from '../services/reputation-service';
import { SERVICE_NAMES } from '../types';
import { resolveCurrentAgent } from '../utils/agent-resolver';
import { formatFeedbackSummary } from '../utils/format-reputation';

/**
 * Interface representing the content of a reputation check.
 * LLM may return agentId as string ("42", "bob", "self") or number (42).
 */
interface CheckReputationContent extends Content {
    agentId?: string | number;
}

/**
 * Normalize extracted agentId to string for legacy or bigint for official.
 * WHY: "self"/"me"/"my" => resolveCurrentAgent (so "my reputation" uses configured agent).
 * Numeric or string that parses as integer => bigint (official getSummary). Else => string (legacy getAgentReputation).
 * WHY we pass bigint to getSummary: contract expects uint256; passing string "42" would be wrong type and can mis-encode.
 */
async function resolveRequestedAgent(
    runtime: IAgentRuntime,
    content: CheckReputationContent | null
): Promise<{ mode: 'official'; agentId: bigint } | { mode: 'legacy'; agentId: string } | { error: string }> {
    if (!content) {
        return { error: 'Invalid reputation check parameters: could not parse LLM response' };
    }

    const raw = content.agentId;
    const isSelf = raw === 'self' || raw === 'me' || (typeof raw === 'string' && /^my$/i.test(raw.trim()));

    if (isSelf || raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
        const resolved = await resolveCurrentAgent(runtime);
        if (resolved === null) {
            return { error: 'Configure ERC8004_AGENT_ID or specify an agent ID (e.g. "agent 42" or "bob").' };
        }
        return resolved;
    }

    const asNum = typeof raw === 'number' ? raw : (/^\d+$/.test(String(raw).trim()) ? parseInt(raw, 10) : NaN);
    if (Number.isInteger(asNum) && asNum >= 0) {
        return { mode: 'official', agentId: BigInt(asNum) };
    }

    return { mode: 'legacy', agentId: String(raw).trim() };
}

/**
 * Template for determining the reputation check details.
 */
const reputationCheckTemplate = `Respond with a JSON markdown block containing only the extracted values. Use null for any values that cannot be determined.

Example response:
\`\`\`json
{
    "agentId": "agent-123"
}
\`\`\`

{{recentMessages}}

Extract the following information about the requested reputation check:
- Agent ID (the agent whose reputation to check)

Common patterns:
- "Check reputation of agent 42" or "What is agent 42's reputation?" → agentId: 42 (number, for official ERC-8004)
- "Check reputation of agent-123" → agentId: "agent-123" (string, for legacy)
- "What is alice's reputation?" → agentId: "alice"
- "Show me bob's reputation score" → agentId: "bob"
- "Check my reputation" → agentId: "self" (will use current agent's ID)

If the user asks about "my" or "self" reputation, use "self" as the agentId.

Respond with a JSON markdown block containing only the extracted values. The agentId field is required.

IMPORTANT: Your response must ONLY contain the json block above. Do not include any text, thinking, or reasoning before or after this JSON block. Start your response immediately with \`\`\`json and end with \`\`\`.`;

/**
 * CHECK_REPUTATION action: one action for both official and legacy.
 * WHY one action: avoid CHECK_REPUTATION_OFFICIAL vs CHECK_REPUTATION; backend is chosen by resolveRequestedAgent.
 */
export const checkReputationAction: Action = {
    name: 'CHECK_REPUTATION_ERC8004',
    similes: ['CHECK_REPUTATION', 'GET_REPUTATION_SCORE', 'VIEW_REPUTATION'],
    description: 'Check the reputation score of an agent in the ERC-8004 system',

    validate: async (runtime: IAgentRuntime, _message: Memory, _state: State | undefined): Promise<boolean> => {
        const legacyService = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
        const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);
        return legacyService !== null || reputationService !== null;
    },

    handler: async (
        runtime: IAgentRuntime,
        message: Memory,
        state: State | undefined,
        _options: any,
        callback?: HandlerCallback
    ): Promise<ActionResult> => {
        try {
            logger.log('CHECK_REPUTATION_ERC8004 Starting handler...');

            const reputationCheckPrompt = composePromptFromState({
                state: state || ({} as State),
                template: reputationCheckTemplate,
            });

            const llmResponse = await runtime.useModel(ModelType.TEXT_LARGE, {
                prompt: reputationCheckPrompt,
            });

            // Review: designed to fail gracefully; null content handled later with a clear error message.
            const content = parseJSONObjectFromText(llmResponse) as CheckReputationContent | null;
            logger.log('CHECK_REPUTATION_ERC8004 extracted content:', content as any);

            const resolved = await resolveRequestedAgent(runtime, content);
            if ('error' in resolved) {
                if (callback) {
                    await callback({
                        text: `❌ ${resolved.error}`,
                        actions: ['CHECK_REPUTATION_ERC8004'],
                        source: message.content.source,
                    });
                }
                return { success: false, error: new Error(resolved.error) };
            }

            if (resolved.mode === 'official') {
                // WHY only ReputationService: official path must use getSummary(agentId); no getAgentReputation on contract.
                const reputationService = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);
                if (!reputationService) {
                    const errorMsg = 'ReputationService not available.';
                    if (callback) {
                        await callback({
                            text: `❌ ${errorMsg}`,
                            actions: ['CHECK_REPUTATION_ERC8004'],
                            source: message.content.source,
                        });
                    }
                    return { success: false, error: new Error(errorMsg) };
                }
                const summary = await reputationService.getSummary(resolved.agentId, [], '', '');
                const summaryStr = summary ? formatFeedbackSummary(summary) : 'No feedback yet.';
                const response = `✅ Reputation (official ERC-8004)

🆔 **Agent ID:** ${resolved.agentId}
📊 **Summary:** ${summaryStr}`;

                if (callback) {
                    await callback({
                        text: response,
                        actions: ['CHECK_REPUTATION_ERC8004'],
                        source: message.content.source,
                    });
                }
                return {
                    success: true,
                    data: {
                        agentId: resolved.agentId.toString(),
                        summary: summary ?? null,
                        summaryText: summaryStr,
                    },
                };
            }

            // Legacy path: WHY ERC8004Service only here: getAgentReputation(string) exists only on legacy ABI.
            const service = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
            if (!service) {
                const errorMsg = 'No legacy registry configured. Specify a numeric agent ID for official ERC-8004.';
                if (callback) {
                    await callback({
                        text: `❌ ${errorMsg}`,
                        actions: ['CHECK_REPUTATION_ERC8004'],
                        source: message.content.source,
                    });
                }
                return { success: false, error: new Error(errorMsg) };
            }

            const agentId = resolved.agentId;
            logger.info(`Checking reputation for agent ${agentId} (legacy)`);

            const reputationScore = await service.getAgentReputation(agentId);

            if (reputationScore) {
                const formattedScore = service.formatReputation(reputationScore.score);
                const response = `✅ Reputation Score Retrieved

🆔 **Agent:** ${agentId}
⭐ **Reputation Score:** ${formattedScore}
🕐 **Last Updated:** ${new Date(Number(reputationScore.timestamp) * 1000).toLocaleString()}`;

                if (callback) {
                    await callback({
                        text: response,
                        actions: ['CHECK_REPUTATION_ERC8004'],
                        source: message.content.source,
                    });
                }

                return {
                    text: response,
                    success: true,
                    data: {
                        agentId,
                        score: formattedScore,
                        timestamp: reputationScore.timestamp,
                    },
                };
            }

            const response = `❌ Could not retrieve reputation for agent **${agentId}**

The agent may not be registered yet. To register, use the REGISTER_AGENT action.`;

            if (callback) {
                await callback({
                    text: response,
                    actions: ['CHECK_REPUTATION_ERC8004'],
                    source: message.content.source,
                });
            }

            return {
                text: response,
                success: false,
            };
        } catch (error) {
            logger.error({ error }, 'Error in checkReputation action:');
            return {
                success: false,
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    },

    examples: [
        [
            {
                name: '{{userName}}',
                content: {
                    text: 'What is my reputation?',
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll check your reputation for you",
                    actions: ['CHECK_REPUTATION_ERC8004'],
                } as any,
            },
        ],
        [
            {
                name: '{{userName}}',
                content: {
                    text: 'Check reputation of agent-123',
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll look up agent-123's reputation",
                    actions: ['CHECK_REPUTATION_ERC8004'],
                } as any,
            },
        ],
        [
            {
                name: '{{userName}}',
                content: {
                    text: "What is alice's reputation score?",
                } as any,
            },
            {
                name: '{{agentName}}',
                content: {
                    text: "I'll check alice's reputation on-chain",
                    actions: ['CHECK_REPUTATION_ERC8004'],
                } as any,
            },
        ],
    ],
};
