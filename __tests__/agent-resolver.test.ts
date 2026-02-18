import { describe, it, expect, vi } from 'vitest';
import type { IAgentRuntime } from '@elizaos/core';
import { resolveCurrentAgent } from '../src/utils/agent-resolver';

function createMockRuntime(overrides: {
    getSetting?: (key: string) => string | undefined;
    getService?: (name: string) => { getAgentId: () => string } | null;
}): IAgentRuntime {
    return {
        getSetting: overrides.getSetting ?? (() => undefined),
        getService: overrides.getService ?? (() => null),
        agentId: 'runtime-agent-id',
        character: { name: 'TestAgent' },
    } as unknown as IAgentRuntime;
}

describe('resolveCurrentAgent', () => {
    it('returns official mode when ERC8004_AGENT_ID is a positive integer string', async () => {
        const runtime = createMockRuntime({
            getSetting: (key) => (key === 'ERC8004_AGENT_ID' ? '42' : undefined),
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).not.toBeNull();
        expect(result!.mode).toBe('official');
        expect((result as any).agentId).toBe(42n);
    });

    it('returns official mode when ERC8004_AGENT_ID is 0', async () => {
        const runtime = createMockRuntime({
            getSetting: (key) => (key === 'ERC8004_AGENT_ID' ? '0' : undefined),
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).not.toBeNull();
        expect(result!.mode).toBe('official');
        expect((result as any).agentId).toBe(0n);
    });

    it('returns legacy mode when ERC8004_AGENT_ID is a non-numeric string', async () => {
        const runtime = createMockRuntime({
            getSetting: (key) => (key === 'ERC8004_AGENT_ID' ? 'my-bot' : undefined),
            getService: () => ({ getAgentId: () => 'my-bot' }),
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).not.toBeNull();
        expect(result!.mode).toBe('legacy');
        expect((result as any).agentId).toBe('my-bot');
    });

    it('returns legacy mode when ERC8004_AGENT_ID is non-integer string (e.g. agent-123)', async () => {
        const runtime = createMockRuntime({
            getSetting: (key) => (key === 'ERC8004_AGENT_ID' ? 'agent-123' : undefined),
            getService: () => ({ getAgentId: () => 'agent-123' }),
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).not.toBeNull();
        expect(result!.mode).toBe('legacy');
        expect((result as any).agentId).toBe('agent-123');
    });

    it('returns null when ERC8004_AGENT_ID is empty and no legacy service', async () => {
        const runtime = createMockRuntime({
            getSetting: () => '',
            getService: () => null,
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).toBeNull();
    });

    it('returns legacy when ERC8004_AGENT_ID is empty but legacy service exists', async () => {
        const runtime = createMockRuntime({
            getSetting: () => '',
            getService: (name) =>
                name === 'ERC8004_SERVICE' ? { getAgentId: () => 'fallback-agent' } : null,
        });
        const result = await resolveCurrentAgent(runtime);
        expect(result).not.toBeNull();
        expect(result!.mode).toBe('legacy');
        expect((result as any).agentId).toBe('fallback-agent');
    });
});
