/**
 * GIVE_FEEDBACK Action
 * ====================
 * 
 * Submit feedback for an agent on the official ERC-8004 ReputationRegistry.
 * 
 * WHY THIS ACTION EXISTS:
 * -----------------------
 * On-chain reputation is a key feature of ERC-8004. Without it, agents have
 * no verifiable track record. This action makes it easy to contribute feedback
 * via natural language.
 * 
 * FEEDBACK MODEL:
 * ---------------
 * - value: Numeric score (can be positive or negative, any magnitude)
 * - tag1, tag2: Categories like "quality", "speed", "accuracy"
 * - Stored permanently on-chain, linked to sender's address
 * - Can be revoked but not edited (revocation marks it excluded from sums)
 * 
 * WHY LLM EXTRACTION:
 * -------------------
 * Users say things like "give agent 42 an 85 for quality" - extracting
 * agentId=42, value=85, tag1="quality" requires understanding context.
 * The LLM handles this better than regex patterns.
 * 
 * Examples:
 * - "Give agent 42 a score of 85 for quality"
 * - "Rate agent 123 as 90 on speed"
 * - "Leave feedback for agent 1: value 75, tags: response, accuracy"
 */

import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, State } from '@elizaos/core';
import { ModelType, logger } from '@elizaos/core';
import { ReputationService } from '../services/reputation-service';
import { SERVICE_NAMES, type AgentId } from '../types';
import { resolveContext, mentionsOtherNetwork } from '../utils/context-resolver';
import { normalizeTag1, normalizeTag2, CANONICAL_TAG1 } from '../utils/feedback-tags';

// Extraction prompt for feedback details. tag1 is normalized to canonical values (see feedback-tags.ts).
const EXTRACT_FEEDBACK_INFO = `
You are extracting feedback information from a user message about rating an agent.
Extract the following fields:

- agentId: The numeric ID of the agent being rated (required)
- value: The feedback score as a number (integer or decimal, e.g. 85 or 4.5; can be negative)
- tag1: Primary category. Prefer one of these (ERC-8004): ${CANONICAL_TAG1.join(', ')}. Or use a short lowercase phrase (e.g. "quality", "speed", "accuracy") and it will be normalized.
- tag2: Secondary category (optional). For yield feedback use: day, week, month, or year.

Respond with valid JSON only. If a field is not mentioned, omit it.

Example:
User: "Give agent 42 a score of 85 for quality"
Response: {"agentId": 42, "value": 85, "tag1": "quality"}

User: "Rate agent 123 as 4.5 for quality"
Response: {"agentId": 123, "value": 4.5, "tag1": "quality"}

User: "Rate agent 123 as -10 for slow response, accuracy was poor"
Response: {"agentId": 123, "value": -10, "tag1": "response", "tag2": "accuracy"}

User message: {{content}}
`;

interface FeedbackInfo {
    agentId?: number;
    value?: number;
    tag1?: string;
    tag2?: string;
}

export const giveFeedbackAction: Action = {
    name: 'GIVE_FEEDBACK',
    similes: [
        'RATE_AGENT',
        'FEEDBACK_AGENT',
        'REVIEW_AGENT',
        'SCORE_AGENT',
        'SUBMIT_FEEDBACK',
    ],
    description: 'Give feedback/rating to an agent on the official ERC-8004 ReputationRegistry',

    validate: async (runtime: IAgentRuntime, message: Memory): Promise<boolean> => {
        const text = message.content?.text || '';

        // Check if this is a feedback request
        const feedbackKeywords = [
            /\bfeedback\b/i,
            /\brate\s+(agent|id)\b/i,
            /\breview\s+agent\b/i,
            /\bscore\s+agent\b/i,
            /\bgive\s+(agent\s+)?\d+\s+a?\s*(score|rating)\b/i,
        ];

        const isFeedbackRequest = feedbackKeywords.some(p => p.test(text));
        if (!isFeedbackRequest) return false;

        // Reject requests for networks handled by other plugins
        if (mentionsOtherNetwork(text)) {
            return false;
        }

        return true;
    },

    handler: async (
        runtime: IAgentRuntime,
        message: Memory,
        state: State | undefined,
        _options: any,
        callback?: HandlerCallback
    ): Promise<ActionResult> => {
        const text = message.content?.text || '';

        // Resolve target chain
        let context;
        try {
            context = await resolveContext(text, runtime);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Get ReputationService
        const service = runtime.getService<ReputationService>(SERVICE_NAMES.REPUTATION);
        if (!service) {
            const msg = 'ReputationService not available. Make sure plugin-8004 is properly initialized.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Check if we can write
        if (!service.canWrite()) {
            const msg = 'No wallet configured for feedback. Set ERC8004_PRIVATE_KEY or EVM_PRIVATE_KEY.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Extract feedback info from message
        let info: FeedbackInfo = {};
        try {
            const extractPrompt = EXTRACT_FEEDBACK_INFO.replace('{{content}}', text);

            const response = await runtime.useModel(ModelType.TEXT_SMALL, {
                prompt: extractPrompt,
                maxTokens: 200,
            });

            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                info = JSON.parse(jsonMatch[0]);
            }
        } catch (error) {
            logger.debug(`Feedback info extraction failed: ${error}`);
        }

        // Validate required fields
        if (info.agentId === undefined || info.agentId === null) {
            const msg = 'Could not determine which agent to give feedback to. Please specify the agent ID.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }
// Review: allows null/undefined for agentId but treats 0 as a valid input for feedback.

        if (info.value === undefined) {
            const msg = 'Could not determine feedback value/score. Please specify a numeric score.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        if (info.value === undefined) {
            const msg = 'Could not determine feedback value/score. Please specify a numeric score.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        const agentIdNum = Math.trunc(Number(info.agentId));
        if (!Number.isFinite(agentIdNum) || agentIdNum < 0) {
            const msg = 'Invalid agent ID. Agent ID must be a non-negative integer.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }
        const agentId = BigInt(agentIdNum) as AgentId;

        const tag1 = normalizeTag1(info.tag1);
        const tag2 = normalizeTag2(info.tag2, tag1 || undefined);

        // Send progress message
        if (callback) {
            await callback({
                text: `🔄 Submitting feedback for agent ${agentIdNum}...\n\nValue: ${info.value}\nTags: ${[tag1, tag2].filter(Boolean).join(', ') || 'none'}`,
            });
        }

        // Submit feedback (tags normalized for consistent on-chain filtering)
        try {
            const result = await service.giveFeedback({
                agentId,
                value: info.value,
                tag1: tag1 || undefined,
                tag2: tag2 || undefined,
                chainId: context.chain.chainId,
            });

            if (!result.success) {
                if (callback) await callback({ text: `❌ **Feedback Failed**\n\n${result.error}`, error: true });
                return { success: false, error: result.error };
            }

            const explorerBaseByChain: Record<number, string | undefined> = {
                11155111: 'https://sepolia.etherscan.io',
                1: 'https://etherscan.io',
                8453: 'https://basescan.org',
                84532: 'https://sepolia.basescan.org',
            };
            const explorerBase = explorerBaseByChain[context.chain.chainId];
            const explorerUrl = explorerBase ? `${explorerBase}/tx/${result.txHash}` : undefined;

            const responseText = `✅ **Feedback Submitted!**

🎯 **Agent ID:** \`${agentIdNum}\`
📊 **Score:** ${info.value}
🏷️ **Tags:** ${[tag1, tag2].filter(Boolean).join(', ') || 'none'}
📝 **Feedback Index:** \`${result.feedbackIndex}\`

🔗 **Transaction:** [View on Explorer](${explorerUrl})

Your feedback has been recorded on the ERC-8004 ReputationRegistry!`;

            if (callback) await callback({ text: responseText });

            return {
                success: true,
                data: {
                    agentId: agentIdNum.toString(),
                    value: info.value,
                    feedbackIndex: result.feedbackIndex?.toString(),
                    txHash: result.txHash,
                    chainId: context.chain.chainId,
                },
            };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error(`Feedback failed: ${msg}`);
            if (callback) await callback({ text: `❌ **Feedback Failed**\n\n${msg}`, error: true });
            return { success: false, error: msg };
        }
    },

    examples: [
        [
            {
                name: '{{user1}}',
                content: { text: 'Give agent 42 a score of 85 for quality' },
            },
            {
                name: '{{agent}}',
                content: {
                    text: '✅ **Feedback Submitted!**\n\n🎯 **Agent ID:** `42`\n📊 **Score:** 85\n🏷️ **Tags:** quality',
                    action: 'GIVE_FEEDBACK',
                },
            },
        ],
        [
            {
                name: '{{user1}}',
                content: { text: 'Rate agent 123 as 90 for speed and reliability' },
            },
            {
                name: '{{agent}}',
                content: {
                    text: '✅ **Feedback Submitted!**\n\n🎯 **Agent ID:** `123`\n📊 **Score:** 90\n🏷️ **Tags:** speed, reliability',
                    action: 'GIVE_FEEDBACK',
                },
            },
        ],
    ] as ActionExample[][],
};
