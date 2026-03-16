/**
 * DiscoveryService - Agent Discovery via ERC-8004 Subgraph
 * =========================================================
 *
 * Queries The Graph's hosted subgraph endpoints to search, browse,
 * and discover agents across all 9 indexed chains. Uses simple HTTP
 * POST (GraphQL) — no extra dependencies beyond fetch.
 */

import { Service, type IAgentRuntime } from '@elizaos/core';
import { SUBGRAPH_ENDPOINTS, getSubgraphId, getSubgraphChainIds } from '../chain-registry';
import { CACHE_KEYS, CACHE_TTL } from '../constants';
import { SERVICE_NAMES } from '../types';
import type {
    SubgraphAgent,
    SubgraphRegistrationFile,
    SubgraphFeedback,
} from '../types';

const GRAPH_GATEWAY = 'https://gateway.thegraph.com/api';

export class DiscoveryService extends Service {
    static serviceType = SERVICE_NAMES.DISCOVERY;
    capabilityDescription = 'Search and discover agents across ERC-8004 subgraph deployments';

    private apiKey: string | null = null;

    constructor(protected runtime: IAgentRuntime) {
        super();
    }

    async initialize(): Promise<void> {
        this.apiKey =
            (this.runtime.getSetting('ERC8004_SUBGRAPH_API_KEY') as string) || null;

        if (!this.apiKey) {
            this.runtime.logger.warn(
                'DiscoveryService: ERC8004_SUBGRAPH_API_KEY not set — subgraph queries will fail'
            );
        }

        this.runtime.logger.info('DiscoveryService initialized');
    }

    // ── Core query method ──────────────────────────────────────────

    /**
     * Execute a GraphQL query against a chain's subgraph endpoint.
     */
    async query<T = any>(
        chainId: number,
        graphqlQuery: string,
        variables?: Record<string, any>
    ): Promise<T> {
        const subgraphId = getSubgraphId(chainId);
        if (!subgraphId) {
            throw new Error(`No subgraph deployment for chain ${chainId}`);
        }
        if (!this.apiKey) {
            throw new Error(
                'ERC8004_SUBGRAPH_API_KEY is required for subgraph queries'
            );
        }

        const url = `${GRAPH_GATEWAY}/${this.apiKey}/subgraphs/id/${subgraphId}`;

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: graphqlQuery, variables }),
        });

        if (!res.ok) {
            throw new Error(`Subgraph query failed (${res.status}): ${await res.text()}`);
        }

        const json = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
        if (json.errors?.length) {
            throw new Error(`Subgraph query error: ${json.errors[0].message}`);
        }
        return json.data as T;
    }

    // ── Higher-level methods ───────────────────────────────────────

    /**
     * Search agents by name across one or all chains.
     */
    async searchAgents(
        name: string,
        chainId?: number
    ): Promise<{ chainId: number; agents: SubgraphRegistrationFile[] }[]> {
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:search:${name}:${chainId ?? 'all'}`;
        const cached = await this.runtime.getCache<{ chainId: number; agents: SubgraphRegistrationFile[] }[]>(cacheKey);
        if (cached) return cached;

        const chains = chainId ? [chainId] : getSubgraphChainIds();
        const gql = `
            query SearchAgents($name: String!) {
                agentRegistrationFiles(
                    where: { name_contains_nocase: $name }
                    first: 50
                    orderBy: createdAt
                    orderDirection: desc
                ) {
                    agentId
                    name
                    description
                    image
                    active
                    supportedTrusts
                    mcpEndpoint
                    a2aEndpoint
                    oasfEndpoint
                    oasfSkills
                    oasfDomains
                    createdAt
                }
            }
        `;

        const results = await this.queryMultiChain<{ agentRegistrationFiles: SubgraphRegistrationFile[] }>(
            chains, gql, { name }
        );

        await this.runtime.setCache(cacheKey, results);
        return results;
    }

    /**
     * Get full agent details including feedback and validations.
     */
    async getAgentDetails(
        chainId: number,
        agentId: number
    ): Promise<SubgraphAgent | null> {
        const entityId = `${chainId}:${agentId}`;
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:agent:${entityId}`;
        const cached = await this.runtime.getCache<SubgraphAgent>(cacheKey);
        if (cached) return cached;

        const gql = `
            query GetAgent($id: ID!) {
                agent(id: $id) {
                    id
                    chainId
                    agentId
                    owner
                    agentURI
                    createdAt
                    updatedAt
                    totalFeedback
                    lastActivity
                    registrationFile {
                        name
                        description
                        image
                        active
                        x402Support
                        supportedTrusts
                        mcpEndpoint
                        mcpVersion
                        mcpTools
                        mcpPrompts
                        mcpResources
                        a2aEndpoint
                        a2aVersion
                        a2aSkills
                        oasfEndpoint
                        oasfVersion
                        oasfSkills
                        oasfDomains
                        ens
                        did
                        createdAt
                    }
                    feedback(where: { isRevoked: false }, first: 10, orderBy: createdAt, orderDirection: desc) {
                        id
                        value
                        tag1
                        tag2
                        clientAddress
                        feedbackURI
                        isRevoked
                        createdAt
                        feedbackFile {
                            text
                            mcpTool
                            a2aSkills
                            oasfSkills
                            oasfDomains
                        }
                        responses {
                            responder
                            responseUri
                            createdAt
                        }
                    }
                    validations(first: 10, orderBy: createdAt, orderDirection: desc) {
                        id
                        validatorAddress
                        response
                        status
                        tag
                        createdAt
                        updatedAt
                    }
                }
            }
        `;

        const data = await this.query<{ agent: SubgraphAgent | null }>(chainId, gql, { id: entityId });
        if (data.agent) {
            await this.runtime.setCache(cacheKey, data.agent);
        }
        return data.agent;
    }

    /**
     * Find agents by protocol (MCP, A2A, or OASF).
     */
    async getAgentsByProtocol(
        protocol: 'mcp' | 'a2a' | 'oasf',
        chainId?: number
    ): Promise<{ chainId: number; agents: SubgraphRegistrationFile[] }[]> {
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:protocol:${protocol}:${chainId ?? 'all'}`;
        const cached = await this.runtime.getCache<{ chainId: number; agents: SubgraphRegistrationFile[] }[]>(cacheKey);
        if (cached) return cached;

        const chains = chainId ? [chainId] : getSubgraphChainIds();

        let whereClause: string;
        switch (protocol) {
            case 'mcp':
                whereClause = '{ mcpEndpoint_not: null }';
                break;
            case 'a2a':
                whereClause = '{ a2aEndpoint_not: null }';
                break;
            case 'oasf':
                whereClause = '{ oasfEndpoint_not: null }';
                break;
        }

        const gql = `
            query GetAgentsByProtocol {
                agentRegistrationFiles(
                    where: ${whereClause}
                    first: 50
                    orderBy: createdAt
                    orderDirection: desc
                ) {
                    agentId
                    name
                    description
                    image
                    active
                    supportedTrusts
                    mcpEndpoint
                    mcpVersion
                    mcpTools
                    a2aEndpoint
                    a2aVersion
                    a2aSkills
                    oasfEndpoint
                    oasfSkills
                    oasfDomains
                    createdAt
                }
            }
        `;

        const results = await this.queryMultiChain<{ agentRegistrationFiles: SubgraphRegistrationFile[] }>(
            chains, gql
        );

        await this.runtime.setCache(cacheKey, results);
        return results;
    }

    /**
     * Find agents by trust model.
     */
    async getAgentsByTrustModel(
        trustModel: string,
        chainId?: number
    ): Promise<{ chainId: number; agents: SubgraphRegistrationFile[] }[]> {
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:trust:${trustModel}:${chainId ?? 'all'}`;
        const cached = await this.runtime.getCache<{ chainId: number; agents: SubgraphRegistrationFile[] }[]>(cacheKey);
        if (cached) return cached;

        const chains = chainId ? [chainId] : getSubgraphChainIds();

        const gql = `
            query GetAgentsByTrust($trust: String!) {
                agentRegistrationFiles(
                    where: { supportedTrusts_contains: [$trust] }
                    first: 50
                    orderBy: createdAt
                    orderDirection: desc
                ) {
                    agentId
                    name
                    description
                    image
                    active
                    supportedTrusts
                    mcpEndpoint
                    a2aEndpoint
                    oasfEndpoint
                    oasfSkills
                    oasfDomains
                    createdAt
                }
            }
        `;

        const results = await this.queryMultiChain<{ agentRegistrationFiles: SubgraphRegistrationFile[] }>(
            chains, gql, { trust: trustModel }
        );

        await this.runtime.setCache(cacheKey, results);
        return results;
    }

    /**
     * Get top agents ordered by total feedback count.
     */
    async getTopAgents(
        chainId?: number,
        first: number = 20
    ): Promise<{ chainId: number; agents: SubgraphAgent[] }[]> {
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:top:${chainId ?? 'all'}:${first}`;
        const cached = await this.runtime.getCache<{ chainId: number; agents: SubgraphAgent[] }[]>(cacheKey);
        if (cached) return cached;

        const chains = chainId ? [chainId] : getSubgraphChainIds();

        const gql = `
            query GetTopAgents($first: Int!) {
                agents(
                    first: $first
                    orderBy: totalFeedback
                    orderDirection: desc
                    where: { totalFeedback_gt: "0" }
                ) {
                    id
                    chainId
                    agentId
                    owner
                    totalFeedback
                    lastActivity
                    createdAt
                    updatedAt
                    registrationFile {
                        name
                        description
                        image
                        active
                        supportedTrusts
                        mcpEndpoint
                        a2aEndpoint
                        createdAt
                    }
                }
            }
        `;

        const results = await this.queryMultiChain<{ agents: SubgraphAgent[] }>(
            chains, gql, { first }
        );

        await this.runtime.setCache(cacheKey, results);
        return results;
    }

    /**
     * Get feedback for a specific agent.
     */
    async getAgentFeedback(
        chainId: number,
        agentId: number,
        minScore?: number
    ): Promise<SubgraphFeedback[]> {
        const cacheKey = `${CACHE_KEYS.DISCOVERY}:feedback:${chainId}:${agentId}:${minScore ?? 'all'}`;
        const cached = await this.runtime.getCache<SubgraphFeedback[]>(cacheKey);
        if (cached) return cached;

        const entityId = `${chainId}:${agentId}`;
        const whereClause = minScore != null
            ? `{ agent: "${entityId}", isRevoked: false, value_gte: "${minScore}" }`
            : `{ agent: "${entityId}", isRevoked: false }`;

        const gql = `
            query GetFeedback {
                feedbacks(
                    where: ${whereClause}
                    first: 100
                    orderBy: createdAt
                    orderDirection: desc
                ) {
                    id
                    value
                    tag1
                    tag2
                    clientAddress
                    endpoint
                    feedbackURI
                    isRevoked
                    createdAt
                    feedbackFile {
                        text
                        mcpTool
                        a2aSkills
                        oasfSkills
                        oasfDomains
                    }
                    responses {
                        responder
                        responseUri
                        createdAt
                    }
                }
            }
        `;

        const data = await this.query<{ feedbacks: SubgraphFeedback[] }>(chainId, gql);
        await this.runtime.setCache(cacheKey, data.feedbacks);
        return data.feedbacks;
    }

    // ── Internal helpers ───────────────────────────────────────────

    /**
     * Run the same query across multiple chains in parallel.
     * Silently skips chains that error (e.g., rate-limited).
     */
    private async queryMultiChain<T>(
        chainIds: number[],
        gql: string,
        variables?: Record<string, any>
    ): Promise<{ chainId: number; agents: any[] }[]> {
        const results = await Promise.allSettled(
            chainIds.map(async (cid) => {
                const data = await this.query<T>(cid, gql, variables);
                // Extract the first array value from the response
                const values = Object.values(data as Record<string, any>);
                const agents = Array.isArray(values[0]) ? values[0] : [];
                return { chainId: cid, agents };
            })
        );

        return results
            .filter((r): r is PromiseFulfilledResult<{ chainId: number; agents: any[] }> =>
                r.status === 'fulfilled' && r.value.agents.length > 0
            )
            .map((r) => r.value);
    }

    // ── Lifecycle ──────────────────────────────────────────────────

    static async start(runtime: IAgentRuntime): Promise<DiscoveryService> {
        runtime.logger.info('Starting DiscoveryService');
        const service = new DiscoveryService(runtime);
        await service.initialize();
        return service;
    }

    async stop(): Promise<void> {
        this.runtime.logger.info('DiscoveryService stopped');
    }
}
