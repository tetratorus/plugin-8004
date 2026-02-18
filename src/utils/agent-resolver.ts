/**
 * Agent resolution for official vs legacy ERC-8004 path.
 *
 * WHY THIS FILE EXISTS:
 * Providers and CHECK_REPUTATION need to know "who is the current agent?" as either a uint256
 * (official contracts) or a string (legacy/custom registries). This module is the single place that
 * decides that. WHY resolver does not call Identity/Reputation: we must avoid circular deps
 * and keep resolution fast and dependency-free of chain state; resolution is purely config +
 * legacy service getAgentId().
 */

import type { IAgentRuntime } from '@elizaos/core';
import type { ResolvedAgent } from '../types';
import { ERC8004_SERVICE_NAME } from '../constants';
import type { ERC8004Service } from '../service';

const ERC8004_AGENT_ID_KEY = 'ERC8004_AGENT_ID';

/**
 * Resolve the "current agent" for providers and CHECK_REPUTATION.
 *
 * - ERC8004_AGENT_ID (string from env): parse as non-negative integer => official mode (bigint).
 * - Otherwise => legacy mode (string from ERC8004Service.getAgentId() or fallback).
 * WHY parseInt(trimmed, 10) + Number.isInteger(n): we only treat true integers as official;
 * Number("42.5") would give 42 and incorrectly switch to official; parseInt + isInteger avoids that.
 *
 * @returns ResolvedAgent or null when no legacy service and no valid config.
 */
export async function resolveCurrentAgent(runtime: IAgentRuntime): Promise<ResolvedAgent | null> {
    const raw = runtime.getSetting(ERC8004_AGENT_ID_KEY);
    const trimmed = typeof raw === 'string' ? raw.trim() : '';

    if (!trimmed) {
        const legacyService = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
        if (legacyService) {
            return { mode: 'legacy', agentId: legacyService.getAgentId() };
        }
        return null;
    }

    const n = parseInt(trimmed, 10);
    if (Number.isInteger(n) && n >= 0) {
        return { mode: 'official', agentId: BigInt(n) };
    }

    const legacyService = runtime.getService<ERC8004Service>(ERC8004_SERVICE_NAME);
    const fallback =
        legacyService?.getAgentId() ??
        runtime.character?.name ??
        runtime.agentId ??
        trimmed;
    return { mode: 'legacy', agentId: String(fallback) };
}
