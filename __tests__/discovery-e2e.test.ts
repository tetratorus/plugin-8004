import { describe, it, expect, beforeAll } from 'bun:test';
import { DiscoveryService } from '../src/services/discovery-service';
import { SUBGRAPH_ENDPOINTS } from '../src/chain-registry';

/**
 * E2E Integration Tests for DiscoveryService
 *
 * These hit the real The Graph Gateway endpoints.
 *
 * Requires: ERC8004_SUBGRAPH_API_KEY env var
 *
 * Run:
 *   ERC8004_SUBGRAPH_API_KEY=<key> npx bun test __tests__/discovery-e2e.test.ts
 */

const API_KEY = process.env.ERC8004_SUBGRAPH_API_KEY || '';
const RUN_E2E = API_KEY.length > 0;
const describeE2E = RUN_E2E ? describe : describe.skip;

function createRuntime(apiKey: string) {
    const cache = new Map<string, any>();
    return {
        getSetting: (key: string) => {
            if (key === 'ERC8004_SUBGRAPH_API_KEY') return apiKey;
            return undefined;
        },
        logger: {
            info: (...args: any[]) => console.log('[INFO]', ...args),
            warn: (...args: any[]) => console.warn('[WARN]', ...args),
            error: (...args: any[]) => console.error('[ERROR]', ...args),
            debug: () => {},
        },
        getCache: async <T>(key: string): Promise<T | null> => cache.get(key) ?? null,
        setCache: async (key: string, value: any) => { cache.set(key, value); },
    } as any;
}

describeE2E('DiscoveryService E2E — real subgraph queries', () => {
    let service: DiscoveryService;

    beforeAll(async () => {
        const runtime = createRuntime(API_KEY);
        service = new DiscoveryService(runtime);
        await service.initialize();
    });

    // ── Basic connectivity ──────────────────────────────────────

    it('raw query returns data from Sepolia', async () => {
        const data = await service.query<{ agents: any[] }>(
            11155111,
            `{ agents(first: 1) { id agentId } }`
        );
        expect(data.agents).toBeDefined();
        expect(data.agents.length).toBeGreaterThanOrEqual(0);
    });

    it('raw query returns data from Base Mainnet', async () => {
        const data = await service.query<{ agents: any[] }>(
            8453,
            `{ agents(first: 1) { id agentId } }`
        );
        expect(data.agents).toBeDefined();
    });

    // ── searchAgents ────────────────────────────────────────────

    it('searchAgents across all chains returns results', async () => {
        const results = await service.searchAgents('agent');
        // At least one chain should have agents
        const total = results.reduce((sum, r) => sum + r.agents.length, 0);
        console.log(`searchAgents("agent"): ${total} results across ${results.length} chains`);
        expect(total).toBeGreaterThan(0);
    });

    it('searchAgents on a single chain', async () => {
        const results = await service.searchAgents('Pinata', 11155111);
        console.log(`searchAgents("Pinata", sepolia): ${results.reduce((s, r) => s + r.agents.length, 0)} results`);
        // Pinata MCP is known to exist on Sepolia
        expect(results.length).toBe(1);
        expect(results[0].chainId).toBe(11155111);
        expect(results[0].agents.length).toBeGreaterThan(0);
        expect(results[0].agents[0].name).toContain('Pinata');
    });

    it('searchAgents with no matches returns empty', async () => {
        const results = await service.searchAgents('zzznonexistent12345', 11155111);
        const total = results.reduce((sum, r) => sum + r.agents.length, 0);
        expect(total).toBe(0);
    });

    // ── getAgentDetails ─────────────────────────────────────────

    it('getAgentDetails returns full profile for known agent', async () => {
        // Agent 1073 = Pinata MCP on Sepolia (known from earlier curl test)
        const agent = await service.getAgentDetails(11155111, 1073);
        expect(agent).not.toBeNull();
        expect(agent!.agentId).toBe('1073');
        expect(agent!.registrationFile).not.toBeNull();
        expect(agent!.registrationFile!.name).toContain('Pinata');
        expect(Number(agent!.totalFeedback)).toBeGreaterThan(0);
        console.log(`Agent 1073: ${agent!.registrationFile!.name}, ${agent!.totalFeedback} feedback`);
    });

    it('getAgentDetails returns null for nonexistent agent', async () => {
        const agent = await service.getAgentDetails(11155111, 9999999);
        expect(agent).toBeNull();
    });

    it('getAgentDetails includes feedback array', async () => {
        const agent = await service.getAgentDetails(11155111, 1073);
        expect(agent).not.toBeNull();
        if (agent!.feedback && agent!.feedback.length > 0) {
            const fb = agent!.feedback[0];
            expect(fb.value).toBeDefined();
            expect(fb.clientAddress).toBeDefined();
            expect(fb.createdAt).toBeDefined();
            console.log(`First feedback: score=${fb.value}, tag1=${fb.tag1}`);
        }
    });

    // ── getAgentsByProtocol ─────────────────────────────────────

    it('getAgentsByProtocol("mcp") finds MCP agents', async () => {
        const results = await service.getAgentsByProtocol('mcp', 11155111);
        const total = results.reduce((sum, r) => sum + r.agents.length, 0);
        console.log(`MCP agents on Sepolia: ${total}`);
        expect(total).toBeGreaterThan(0);
        // Every result should have mcpEndpoint
        for (const { agents } of results) {
            for (const a of agents) {
                expect(a.mcpEndpoint).not.toBeNull();
            }
        }
    });

    it('getAgentsByProtocol("a2a") returns results', async () => {
        const results = await service.getAgentsByProtocol('a2a');
        const total = results.reduce((sum, r) => sum + r.agents.length, 0);
        console.log(`A2A agents across all chains: ${total}`);
        // May or may not have A2A agents, but should not throw
        expect(results).toBeDefined();
    });

    // ── getTopAgents ────────────────────────────────────────────

    it('getTopAgents returns agents ordered by feedback', async () => {
        const results = await service.getTopAgents(11155111, 5);
        expect(results.length).toBe(1); // single chain
        expect(results[0].agents.length).toBeGreaterThan(0);

        const agents = results[0].agents;
        // Should be descending by totalFeedback
        for (let i = 1; i < agents.length; i++) {
            expect(Number(agents[i - 1].totalFeedback)).toBeGreaterThanOrEqual(
                Number(agents[i].totalFeedback)
            );
        }
        console.log(`Top agent: ${agents[0].registrationFile?.name ?? 'unnamed'} with ${agents[0].totalFeedback} feedback`);
    });

    it('getTopAgents across all chains', async () => {
        const results = await service.getTopAgents(undefined, 3);
        console.log(`Top agents across ${results.length} chains`);
        expect(results.length).toBeGreaterThan(0);
    });

    // ── getAgentFeedback ────────────────────────────────────────

    it('getAgentFeedback returns feedback entries', async () => {
        const feedback = await service.getAgentFeedback(11155111, 1073);
        console.log(`Agent 1073 feedback entries: ${feedback.length}`);
        expect(feedback.length).toBeGreaterThan(0);

        const fb = feedback[0];
        expect(fb.value).toBeDefined();
        expect(fb.isRevoked).toBe(false);
        expect(fb.clientAddress).toBeTruthy();
    });

    it('getAgentFeedback with minScore filter', async () => {
        const all = await service.getAgentFeedback(11155111, 1073);
        const high = await service.getAgentFeedback(11155111, 1073, 50);
        console.log(`Agent 1073: ${all.length} total, ${high.length} with score >= 50`);
        // Filtered should be <= total
        expect(high.length).toBeLessThanOrEqual(all.length);
    });

    it('getAgentFeedback for nonexistent agent returns empty', async () => {
        const feedback = await service.getAgentFeedback(11155111, 9999999);
        expect(feedback.length).toBe(0);
    });

    // ── Multi-chain connectivity ────────────────────────────────

    it('can query multiple chains', async () => {
        const chainIds = [11155111, 8453, 56]; // Sepolia, Base, BSC
        const results: string[] = [];

        for (const cid of chainIds) {
            try {
                const data = await service.query<{ agents: any[] }>(
                    cid,
                    `{ agents(first: 1) { id } }`
                );
                results.push(`${SUBGRAPH_ENDPOINTS[cid].name}: OK (${data.agents.length} agents)`);
            } catch (e) {
                results.push(`${SUBGRAPH_ENDPOINTS[cid].name}: FAIL (${e})`);
            }
        }

        console.log('Multi-chain connectivity:', results.join(', '));
        // At least Sepolia should work
        expect(results[0]).toContain('OK');
    });

    // ── Caching ─────────────────────────────────────────────────

    it('second call uses cache (no extra fetch)', async () => {
        // Use a fresh runtime with empty cache to guarantee a network call
        const freshRuntime = createRuntime(API_KEY);
        const freshService = new DiscoveryService(freshRuntime);
        await freshService.initialize();

        // Use an uncommon query to avoid cache hits from earlier tests
        const t1 = performance.now();
        await freshService.getAgentFeedback(11155111, 1073, 99);
        const d1 = performance.now() - t1;

        // Second call should be near-instant from cache
        const t2 = performance.now();
        await freshService.getAgentFeedback(11155111, 1073, 99);
        const d2 = performance.now() - t2;

        console.log(`First call: ${d1.toFixed(1)}ms, cached call: ${d2.toFixed(1)}ms`);
        // Cached call should take less than 5ms (memory only)
        expect(d2).toBeLessThan(5);
    });
});
