/**
 * SEARCH_AGENTS Action
 * ====================
 *
 * Search, browse, and discover agents across ERC-8004 subgraph deployments.
 * Routes to the appropriate DiscoveryService method based on extracted params.
 */

import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, State } from '@elizaos/core';
import { ModelType, logger } from '@elizaos/core';
import { DiscoveryService } from '../services/discovery-service';
import { SERVICE_NAMES } from '../types';
import type { SubgraphRegistrationFile } from '../types';
import { SUBGRAPH_ENDPOINTS } from '../chain-registry';

const EXTRACT_SEARCH_INFO = `
You are extracting search parameters from a user message about finding or discovering agents.
Extract the following fields:

- query: A name or keyword to search agents by (optional)
- protocol: If the user wants agents that support a specific protocol, one of: "mcp", "a2a", "oasf" (optional)
- trustModel: If filtering by trust model, e.g. "reputation", "crypto-economic", "tee-attestation" (optional)
- chainId: If a specific chain is mentioned, the numeric chain ID (optional)
- topAgents: true if the user wants to see top/best/popular agents (optional)

Respond with valid JSON only. If a field is not mentioned, omit it.

Example:
User: "search for MCP agents"
Response: {"protocol": "mcp"}

User: "find agents named weather"
Response: {"query": "weather"}

User: "show me top agents on sepolia"
Response: {"topAgents": true, "chainId": 11155111}

User: "which agents support A2A on base?"
Response: {"protocol": "a2a", "chainId": 8453}

User message: {{content}}
`;

interface SearchInfo {
    query?: string;
    protocol?: 'mcp' | 'a2a' | 'oasf';
    trustModel?: string;
    chainId?: number;
    topAgents?: boolean;
}

/** Map common chain name mentions to chainIds for the LLM extraction fallback */
const CHAIN_NAME_MAP: Record<string, number> = {
    mainnet: 1, ethereum: 1,
    base: 8453,
    bsc: 56, binance: 56,
    polygon: 137,
    monad: 143,
    sepolia: 11155111,
    'base sepolia': 84532,
    'bsc chapel': 97, chapel: 97,
    'monad testnet': 10143,
};

export const searchAgentsAction: Action = {
    name: 'SEARCH_AGENTS',
    similes: ['FIND_AGENTS', 'DISCOVER_AGENTS', 'LIST_AGENTS', 'BROWSE_AGENTS'],
    description: 'Search and discover agents across ERC-8004 subgraph deployments',

    validate: async (_runtime: IAgentRuntime, message: Memory): Promise<boolean> => {
        const text = message.content?.text || '';
        const keywords = [
            /\bsearch\s+(for\s+)?agents?\b/i,
            /\bfind\s+agents?\b/i,
            /\bdiscover\s+agents?\b/i,
            /\bwhich\s+agents?\b/i,
            /\blist\s+agents?\b/i,
            /\bbrowse\s+agents?\b/i,
            /\btop\s+agents?\b/i,
            /\bbest\s+agents?\b/i,
            /\bpopular\s+agents?\b/i,
            /\bagents?\s+(that|which|with|supporting)\b/i,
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

        // 1. Get service
        const service = runtime.getService<DiscoveryService>(SERVICE_NAMES.DISCOVERY);
        if (!service) {
            const msg = 'DiscoveryService not available. Ensure ERC8004_SUBGRAPH_API_KEY is configured.';
            if (callback) await callback({ text: `❌ ${msg}`, error: true });
            return { success: false, error: msg };
        }

        // 2. Extract search params via LLM
        let info: SearchInfo = {};
        try {
            const prompt = EXTRACT_SEARCH_INFO.replace('{{content}}', text);
            const response = await runtime.useModel(ModelType.TEXT_SMALL, {
                prompt,
                maxTokens: 200,
            });
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                info = JSON.parse(jsonMatch[0]);
            }
        } catch (error) {
            logger.debug(`Search extraction failed: ${error}`);
        }

        // 3. Progress message
        if (callback) {
            await callback({ text: '🔄 Searching agents across indexed chains...' });
        }

        try {
            let resultText: string;

            if (info.topAgents) {
                // Top agents
                const results = await service.getTopAgents(info.chainId, 20);
                resultText = formatTopAgents(results);
            } else if (info.protocol) {
                // Protocol filter
                const results = await service.getAgentsByProtocol(info.protocol, info.chainId);
                resultText = formatRegistrationResults(results, `${info.protocol.toUpperCase()} agents`);
            } else if (info.trustModel) {
                // Trust model filter
                const results = await service.getAgentsByTrustModel(info.trustModel, info.chainId);
                resultText = formatRegistrationResults(results, `agents with "${info.trustModel}" trust`);
            } else if (info.query) {
                // Name search
                const results = await service.searchAgents(info.query, info.chainId);
                resultText = formatRegistrationResults(results, `agents matching "${info.query}"`);
            } else {
                // Default: top agents
                const results = await service.getTopAgents(info.chainId, 20);
                resultText = formatTopAgents(results);
            }

            if (callback) await callback({ text: resultText });
            return { success: true };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error(`Agent search failed: ${msg}`);
            if (callback) await callback({ text: `❌ Search failed: ${msg}`, error: true });
            return { success: false, error: msg };
        }
    },

    examples: [
        [
            { name: '{{user1}}', content: { text: 'Search for MCP agents' } },
            { name: '{{agent}}', content: { text: 'Found 5 agents with MCP endpoints...', action: 'SEARCH_AGENTS' } },
        ],
        [
            { name: '{{user1}}', content: { text: 'Show me top agents on sepolia' } },
            { name: '{{agent}}', content: { text: 'Top agents on Ethereum Sepolia...', action: 'SEARCH_AGENTS' } },
        ],
        [
            { name: '{{user1}}', content: { text: 'Find agents named weather' } },
            { name: '{{agent}}', content: { text: 'Found 2 agents matching "weather"...', action: 'SEARCH_AGENTS' } },
        ],
    ] as ActionExample[][],
};

// ── Formatting helpers ─────────────────────────────────────────

function formatRegistrationResults(
    results: { chainId: number; agents: SubgraphRegistrationFile[] }[],
    label: string
): string {
    const total = results.reduce((sum, r) => sum + r.agents.length, 0);
    if (total === 0) return `No ${label} found.`;

    const lines: string[] = [`✅ **Found ${total} ${label}**\n`];

    for (const { chainId, agents } of results) {
        const chainName = SUBGRAPH_ENDPOINTS[chainId]?.name ?? `Chain ${chainId}`;
        lines.push(`**${chainName}** (${agents.length}):`);
        for (const a of agents.slice(0, 10)) {
            const name = a.name || 'Unnamed';
            const desc = a.description ? ` — ${truncate(a.description, 80)}` : '';
            const protocols = getProtocols(a);
            const id = a.agentId ? ` (ID: ${a.agentId.split(':').pop()})` : '';
            lines.push(`  - **${name}**${id}${desc}${protocols ? ` [${protocols}]` : ''}`);
        }
        if (agents.length > 10) {
            lines.push(`  ... and ${agents.length - 10} more`);
        }
        lines.push('');
    }

    return lines.join('\n');
}

function formatTopAgents(
    results: { chainId: number; agents: any[] }[]
): string {
    const total = results.reduce((sum, r) => sum + r.agents.length, 0);
    if (total === 0) return 'No agents with feedback found.';

    const lines: string[] = [`✅ **Top ${total} agents by feedback count**\n`];

    for (const { chainId, agents } of results) {
        const chainName = SUBGRAPH_ENDPOINTS[chainId]?.name ?? `Chain ${chainId}`;
        lines.push(`**${chainName}**:`);
        for (const a of agents.slice(0, 10)) {
            const name = a.registrationFile?.name || 'Unnamed';
            const fb = a.totalFeedback || '0';
            const id = a.agentId ?? '';
            lines.push(`  - **${name}** (ID: ${id}) — ${fb} feedback`);
        }
        lines.push('');
    }

    return lines.join('\n');
}

function getProtocols(a: SubgraphRegistrationFile): string {
    const p: string[] = [];
    if (a.mcpEndpoint) p.push('MCP');
    if (a.a2aEndpoint) p.push('A2A');
    if (a.oasfEndpoint || a.oasfSkills?.length || a.oasfDomains?.length) p.push('OASF');
    return p.join(', ');
}

function truncate(s: string, max: number): string {
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
