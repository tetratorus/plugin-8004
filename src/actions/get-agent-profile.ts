/**
 * GET_AGENT_PROFILE Action
 * ========================
 *
 * Look up a full agent profile from the subgraph — metadata, endpoints,
 * capabilities, recent feedback, and validations.
 */

import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, State } from '@elizaos/core';
import { ModelType, logger } from '@elizaos/core';
import { DiscoveryService } from '../services/discovery-service';
import { SERVICE_NAMES } from '../types';
import type { SubgraphAgent, SubgraphFeedback, SubgraphValidation } from '../types';
import { SUBGRAPH_ENDPOINTS } from '../chain-registry';
import { resolveContext } from '../utils/context-resolver';

const EXTRACT_PROFILE_INFO = `
You are extracting agent profile lookup parameters from a user message.
Extract:

- agentId: The numeric agent ID (required)
- chainId: The numeric chain ID if a specific chain is mentioned (optional)

Respond with valid JSON only. Omit fields not mentioned.

Example:
User: "tell me about agent 374 on sepolia"
Response: {"agentId": 374, "chainId": 11155111}

User: "agent profile for 42"
Response: {"agentId": 42}

User message: {{content}}
`;

interface ProfileInfo {
    agentId?: number;
    chainId?: number;
}

export const getAgentProfileAction: Action = {
    name: 'GET_AGENT_PROFILE',
    similes: ['AGENT_PROFILE', 'AGENT_DETAILS', 'LOOKUP_AGENT'],
    description: 'Look up a full agent profile from the ERC-8004 subgraph',

    validate: async (_runtime: IAgentRuntime, message: Memory): Promise<boolean> => {
        const text = message.content?.text || '';
        const keywords = [
            /\bagent\s+profile\b/i,
            /\bagent\s+details?\b/i,
            /\btell\s+me\s+about\s+agent\b/i,
            /\blook\s*up\s+agent\b/i,
            /\bagent\s+info(rmation)?\b/i,
            /\bwho\s+is\s+agent\b/i,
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
        let info: ProfileInfo = {};
        try {
            const prompt = EXTRACT_PROFILE_INFO.replace('{{content}}', text);
            const response = await runtime.useModel(ModelType.TEXT_SMALL, {
                prompt,
                maxTokens: 200,
            });
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) info = JSON.parse(jsonMatch[0]);
        } catch (error) {
            logger.debug(`Profile extraction failed: ${error}`);
        }

        if (!info.agentId) {
            const msg = 'Please specify an agent ID. Example: "tell me about agent 374 on sepolia"';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // Resolve chain — default to context resolver
        let chainId = info.chainId;
        if (!chainId) {
            try {
                const ctx = await resolveContext(text, runtime);
                chainId = ctx.chain.chainId;
            } catch {
                chainId = 11155111; // fallback to sepolia
            }
        }

        if (callback) {
            await callback({ text: `🔄 Looking up agent ${info.agentId} on chain ${chainId}...` });
        }

        try {
            const agent = await service.getAgentDetails(chainId, info.agentId);
            if (!agent) {
                const msg = `Agent ${info.agentId} not found on chain ${chainId}.`;
                if (callback) await callback({ text: msg });
                return { success: true, data: { found: false } };
            }

            const profileText = formatAgentProfile(agent, chainId);
            if (callback) await callback({ text: profileText });
            return { success: true, data: { agent } };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error(`Agent profile lookup failed: ${msg}`);
            if (callback) await callback({ text: `❌ Lookup failed: ${msg}`, error: true });
            return { success: false, error: msg };
        }
    },

    examples: [
        [
            { name: '{{user1}}', content: { text: 'Tell me about agent 374 on sepolia' } },
            { name: '{{agent}}', content: { text: 'Agent 374 on Ethereum Sepolia...', action: 'GET_AGENT_PROFILE' } },
        ],
        [
            { name: '{{user1}}', content: { text: 'Agent profile for 42' } },
            { name: '{{agent}}', content: { text: 'Agent 42 details...', action: 'GET_AGENT_PROFILE' } },
        ],
    ] as ActionExample[][],
};

// ── Formatting ─────────────────────────────────────────────────

function formatAgentProfile(agent: SubgraphAgent, chainId: number): string {
    const chainName = SUBGRAPH_ENDPOINTS[chainId]?.name ?? `Chain ${chainId}`;
    const rf = agent.registrationFile;
    const lines: string[] = [];

    lines.push(`✅ **Agent ${agent.agentId}** on ${chainName}\n`);

    // Basic info
    if (rf?.name) lines.push(`**Name:** ${rf.name}`);
    if (rf?.description) lines.push(`**Description:** ${rf.description}`);
    if (rf?.image) lines.push(`**Image:** ${rf.image}`);
    lines.push(`**Owner:** ${agent.owner}`);
    lines.push(`**Active:** ${rf?.active ?? 'unknown'}`);
    lines.push(`**Total Feedback:** ${agent.totalFeedback}`);
    lines.push(`**Created:** ${formatTimestamp(agent.createdAt)}`);
    lines.push('');

    // Endpoints
    const endpoints: string[] = [];
    if (rf?.mcpEndpoint) endpoints.push(`MCP: ${rf.mcpEndpoint} (v${rf.mcpVersion || '?'})`);
    if (rf?.a2aEndpoint) endpoints.push(`A2A: ${rf.a2aEndpoint} (v${rf.a2aVersion || '?'})`);
    if (rf?.oasfEndpoint) endpoints.push(`OASF: ${rf.oasfEndpoint}`);
    if (rf?.ens) endpoints.push(`ENS: ${rf.ens}`);
    if (rf?.did) endpoints.push(`DID: ${rf.did}`);
    if (endpoints.length) {
        lines.push('**Endpoints:**');
        endpoints.forEach((e) => lines.push(`  - ${e}`));
        lines.push('');
    }

    // Capabilities
    const caps: string[] = [];
    if (rf?.mcpTools?.length) caps.push(`MCP Tools: ${rf.mcpTools.join(', ')}`);
    if (rf?.mcpPrompts?.length) caps.push(`MCP Prompts: ${rf.mcpPrompts.join(', ')}`);
    if (rf?.mcpResources?.length) caps.push(`MCP Resources: ${rf.mcpResources.join(', ')}`);
    if (rf?.a2aSkills?.length) caps.push(`A2A Skills: ${rf.a2aSkills.join(', ')}`);
    if (rf?.oasfSkills?.length) caps.push(`OASF Skills: ${rf.oasfSkills.join(', ')}`);
    if (rf?.oasfDomains?.length) caps.push(`OASF Domains: ${rf.oasfDomains.join(', ')}`);
    if (caps.length) {
        lines.push('**Capabilities:**');
        caps.forEach((c) => lines.push(`  - ${c}`));
        lines.push('');
    }

    // Trust & features
    if (rf?.supportedTrusts?.length) {
        lines.push(`**Trust Models:** ${rf.supportedTrusts.join(', ')}`);
    }
    if (rf?.x402Support) lines.push('**x402 Payment:** supported');
    lines.push('');

    // Recent feedback
    if (agent.feedback?.length) {
        lines.push(`**Recent Feedback** (${agent.feedback.length}):`);
        for (const fb of agent.feedback.slice(0, 5)) {
            const tags = [fb.tag1, fb.tag2].filter(Boolean).join('/');
            const fbText = fb.feedbackFile?.text ? ` — "${truncate(fb.feedbackFile.text, 60)}"` : '';
            lines.push(`  - Score: ${fb.value}${tags ? ` [${tags}]` : ''}${fbText} (${formatTimestamp(fb.createdAt)})`);
        }
        lines.push('');
    }

    // Validations
    if (agent.validations?.length) {
        lines.push(`**Validations** (${agent.validations.length}):`);
        for (const v of agent.validations.slice(0, 5)) {
            lines.push(`  - ${v.status}: score ${v.response ?? 'pending'}${v.tag ? ` [${v.tag}]` : ''} by ${v.validatorAddress.slice(0, 10)}...`);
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
