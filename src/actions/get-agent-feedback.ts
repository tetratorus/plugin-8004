/**
 * GET_AGENT_FEEDBACK Action
 * =========================
 *
 * Retrieve feedback/reviews/ratings for a specific agent from the subgraph.
 */

import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, State } from '@elizaos/core';
import { ModelType, logger } from '@elizaos/core';
import { DiscoveryService } from '../services/discovery-service';
import { SERVICE_NAMES } from '../types';
import type { SubgraphFeedback } from '../types';
import { SUBGRAPH_ENDPOINTS } from '../chain-registry';
import { resolveContext } from '../utils/context-resolver';

const EXTRACT_FEEDBACK_INFO = `
You are extracting feedback lookup parameters from a user message.
Extract:

- agentId: The numeric agent ID (required)
- chainId: The numeric chain ID if a specific chain is mentioned (optional)
- minScore: Minimum feedback score to filter by (optional)

Respond with valid JSON only. Omit fields not mentioned.

Example:
User: "show feedback for agent 42"
Response: {"agentId": 42}

User: "agent 374 reviews on sepolia with score above 80"
Response: {"agentId": 374, "chainId": 11155111, "minScore": 80}

User message: {{content}}
`;

interface FeedbackLookupInfo {
    agentId?: number;
    chainId?: number;
    minScore?: number;
}

export const getAgentFeedbackAction: Action = {
    name: 'GET_AGENT_FEEDBACK',
    similes: ['AGENT_FEEDBACK', 'AGENT_REVIEWS', 'AGENT_RATINGS'],
    description: 'Retrieve feedback and reviews for a specific agent from the ERC-8004 subgraph',

    validate: async (_runtime: IAgentRuntime, message: Memory): Promise<boolean> => {
        const text = message.content?.text || '';
        const keywords = [
            /\bagent\s+feedback\b/i,
            /\bagent\s+reviews?\b/i,
            /\bagent\s+ratings?\b/i,
            /\bfeedback\s+(for|on|about)\s+agent\b/i,
            /\bhow\s+is\s+agent\s+\d+\s+rated\b/i,
            /\breviews?\s+(for|of)\s+agent\b/i,
            /\bratings?\s+(for|of)\s+agent\b/i,
            /\bshow\s+feedback\b/i,
        ];
        return keywords.some((p) => p.test(text));
    },

    handler: async (
        runtime: IAgentRuntime,
        message: Memory,
        _state: State | undefined,
        _options: any,
        callback?: HandlerCallback
    ): Promise<ActionResult> => {
        const text = message.content?.text || '';

        const service = runtime.getService<DiscoveryService>(SERVICE_NAMES.DISCOVERY);
        if (!service) {
            const msg = 'DiscoveryService not available. Ensure ERC8004_SUBGRAPH_API_KEY is configured.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Extract params
        let info: FeedbackLookupInfo = {};
        try {
            const prompt = EXTRACT_FEEDBACK_INFO.replace('{{content}}', text);
            const response = await runtime.useModel(ModelType.TEXT_SMALL, {
                prompt,
                maxTokens: 200,
            });
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) info = JSON.parse(jsonMatch[0]);
        } catch (error) {
            logger.debug(`Feedback extraction failed: ${error}`);
        }

        if (!info.agentId) {
            const msg = 'Please specify an agent ID. Example: "show feedback for agent 42"';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Resolve chain
        let chainId = info.chainId;
        if (!chainId) {
            try {
                const ctx = await resolveContext(text, runtime);
                chainId = ctx.chain.chainId;
            } catch {
                chainId = 11155111;
            }
        }

        if (callback) {
            await callback({ text: `🔄 Fetching feedback for agent ${info.agentId} on chain ${chainId}...` });
        }

        try {
            const feedback = await service.getAgentFeedback(chainId, info.agentId, info.minScore);
            const resultText = formatFeedbackList(feedback, info.agentId, chainId, info.minScore);
            if (callback) await callback({ text: resultText });
            return { success: true, data: { feedback } };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error(`Feedback lookup failed: ${msg}`);
            if (callback) await callback({ text: `❌ Feedback lookup failed: ${msg}`, error: true });
            return { success: false, error: msg };
        }
    },

    examples: [
        [
            { name: '{{user1}}', content: { text: 'Show feedback for agent 42' } },
            { name: '{{agent}}', content: { text: 'Agent 42 has 5 feedback entries...', action: 'GET_AGENT_FEEDBACK' } },
        ],
        [
            { name: '{{user1}}', content: { text: 'Agent 374 reviews on sepolia with score above 80' } },
            { name: '{{agent}}', content: { text: 'Agent 374 feedback (score >= 80)...', action: 'GET_AGENT_FEEDBACK' } },
        ],
    ] as ActionExample[][],
};

// ── Formatting ─────────────────────────────────────────────────

function formatFeedbackList(
    feedback: SubgraphFeedback[],
    agentId: number,
    chainId: number,
    minScore?: number
): string {
    const chainName = SUBGRAPH_ENDPOINTS[chainId]?.name ?? `Chain ${chainId}`;

    if (feedback.length === 0) {
        const filter = minScore != null ? ` with score >= ${minScore}` : '';
        return `No feedback found for agent ${agentId} on ${chainName}${filter}.`;
    }

    const filter = minScore != null ? ` (score >= ${minScore})` : '';
    const lines: string[] = [
        `✅ **Feedback for Agent ${agentId}** on ${chainName}${filter} — ${feedback.length} entries\n`,
    ];

    for (const fb of feedback) {
        const tags = [fb.tag1, fb.tag2].filter(Boolean).join('/');
        const tagsStr = tags ? ` [${tags}]` : '';
        const text = fb.feedbackFile?.text ? `\n    > ${truncate(fb.feedbackFile.text, 120)}` : '';
        const from = `${fb.clientAddress.slice(0, 8)}...${fb.clientAddress.slice(-4)}`;
        const date = formatTimestamp(fb.createdAt);

        lines.push(`- **Score: ${fb.value}**${tagsStr} — from ${from} (${date})${text}`);

        // Show responses if any
        if (fb.responses?.length) {
            for (const r of fb.responses) {
                lines.push(`  ↳ Response by ${r.responder.slice(0, 8)}... (${formatTimestamp(r.createdAt)})`);
            }
        }
    }

    return lines.join('\n');
}

function formatTimestamp(ts: string): string {
    try {
        return new Date(Number(ts) * 1000).toISOString().split('T')[0];
    } catch {
        return ts;
    }
}

function truncate(s: string, max: number): string {
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
