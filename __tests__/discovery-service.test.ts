import { describe, expect, it, mock, beforeEach } from 'bun:test';
import { DiscoveryService } from '../src/services/discovery-service';
import { SUBGRAPH_ENDPOINTS, getSubgraphId, getSubgraphChainIds } from '../src/chain-registry';

// Mock runtime
function createMockRuntime(apiKey?: string) {
    const cache = new Map<string, any>();
    return {
        getSetting: (key: string) => {
            if (key === 'ERC8004_SUBGRAPH_API_KEY') return apiKey;
            return undefined;
        },
        logger: {
            info: () => {},
            warn: () => {},
            error: () => {},
            debug: () => {},
        },
        getCache: async <T>(key: string): Promise<T | null> => cache.get(key) ?? null,
        setCache: async (key: string, value: any) => { cache.set(key, value); },
    } as any;
}

describe('chain-registry subgraph helpers', () => {
    it('getSubgraphId returns ID for known chains', () => {
        expect(getSubgraphId(11155111)).toBe('6wQRC7geo9XYAhckfmfo8kbMRLeWU8KQd3XsJqFKmZLT');
        expect(getSubgraphId(1)).toBe('FV6RR6y13rsnCxBAicKuQEwDp8ioEGiNaWaZUmvr1F8k');
        expect(getSubgraphId(56)).toBe('D6aWqowLkWqBgcqmpNKXuNikPkob24ADXCciiP8Hvn1K');
    });

    it('getSubgraphId returns null for unknown chains', () => {
        expect(getSubgraphId(99999)).toBeNull();
    });

    it('getSubgraphChainIds returns all 9 chains', () => {
        const ids = getSubgraphChainIds();
        expect(ids).toContain(1);
        expect(ids).toContain(8453);
        expect(ids).toContain(56);
        expect(ids).toContain(137);
        expect(ids).toContain(143);
        expect(ids).toContain(11155111);
        expect(ids).toContain(84532);
        expect(ids).toContain(97);
        expect(ids).toContain(10143);
        expect(ids.length).toBe(9);
    });

    it('SUBGRAPH_ENDPOINTS has names for all chains', () => {
        for (const [chainId, info] of Object.entries(SUBGRAPH_ENDPOINTS)) {
            expect(info.name).toBeTruthy();
            expect(info.subgraphId).toBeTruthy();
        }
    });
});

describe('DiscoveryService', () => {
    it('initializes without API key (logs warning)', async () => {
        const runtime = createMockRuntime();
        const service = new DiscoveryService(runtime);
        await service.initialize();
        // Should not throw
    });

    it('initializes with API key', async () => {
        const runtime = createMockRuntime('test-api-key');
        const service = new DiscoveryService(runtime);
        await service.initialize();
    });

    it('query throws without API key', async () => {
        const runtime = createMockRuntime();
        const service = new DiscoveryService(runtime);
        await service.initialize();

        await expect(
            service.query(11155111, '{ agents { id } }')
        ).rejects.toThrow('ERC8004_SUBGRAPH_API_KEY is required');
    });

    it('query throws for unknown chain', async () => {
        const runtime = createMockRuntime('test-key');
        const service = new DiscoveryService(runtime);
        await service.initialize();

        await expect(
            service.query(99999, '{ agents { id } }')
        ).rejects.toThrow('No subgraph deployment for chain 99999');
    });

    it('query constructs correct URL and sends POST', async () => {
        const runtime = createMockRuntime('my-api-key');
        const service = new DiscoveryService(runtime);
        await service.initialize();

        // Mock global fetch
        const originalFetch = globalThis.fetch;
        let capturedUrl: string | undefined;
        let capturedBody: any;

        globalThis.fetch = (async (url: string, opts: any) => {
            capturedUrl = url;
            capturedBody = JSON.parse(opts.body);
            return {
                ok: true,
                json: async () => ({
                    data: { agents: [{ id: '11155111:1', agentId: '1' }] },
                }),
            };
        }) as any;

        try {
            const result = await service.query(11155111, '{ agents { id } }', { first: 10 });

            expect(capturedUrl).toBe(
                'https://gateway.thegraph.com/api/my-api-key/subgraphs/id/6wQRC7geo9XYAhckfmfo8kbMRLeWU8KQd3XsJqFKmZLT'
            );
            expect(capturedBody.query).toBe('{ agents { id } }');
            expect(capturedBody.variables).toEqual({ first: 10 });
            expect(result.agents).toHaveLength(1);
        } finally {
            globalThis.fetch = originalFetch;
        }
    });

    it('query throws on GraphQL errors', async () => {
        const runtime = createMockRuntime('key');
        const service = new DiscoveryService(runtime);
        await service.initialize();

        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async () => ({
            ok: true,
            json: async () => ({
                errors: [{ message: 'Field "bad" not found' }],
            }),
        })) as any;

        try {
            await expect(
                service.query(11155111, '{ bad }')
            ).rejects.toThrow('Field "bad" not found');
        } finally {
            globalThis.fetch = originalFetch;
        }
    });

    it('query throws on HTTP error', async () => {
        const runtime = createMockRuntime('key');
        const service = new DiscoveryService(runtime);
        await service.initialize();

        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async () => ({
            ok: false,
            status: 401,
            text: async () => 'Unauthorized',
        })) as any;

        try {
            await expect(
                service.query(11155111, '{ agents { id } }')
            ).rejects.toThrow('Subgraph query failed (401)');
        } finally {
            globalThis.fetch = originalFetch;
        }
    });

    it('caches search results', async () => {
        const runtime = createMockRuntime('key');
        const service = new DiscoveryService(runtime);
        await service.initialize();

        let fetchCount = 0;
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async () => {
            fetchCount++;
            return {
                ok: true,
                json: async () => ({
                    data: { agentRegistrationFiles: [] },
                }),
            };
        }) as any;

        try {
            await service.searchAgents('test', 11155111);
            await service.searchAgents('test', 11155111);
            // Second call should use cache
            expect(fetchCount).toBe(1);
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});
