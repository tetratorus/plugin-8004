/**
 * Format reputation for official ERC-8004 path (feedback summary, not scalar).
 *
 * WHY THIS FILE EXISTS:
 * ReputationRegistry exposes getSummary(agentId) which returns (count, summaryValue, summaryValueDecimals).
 * There is no single "reputation score" like the legacy getAgentReputation(string). So we need a dedicated
 * formatter for the official path so providers and CHECK_REPUTATION can show human-readable text.
 */

import type { FeedbackSummary } from '../types';

/**
 * Format FeedbackSummary for display in providers and CHECK_REPUTATION.
 * WHY separate from legacy formatReputation: official model is (count, sum, decimals), not one number.
 */
export function formatFeedbackSummary(summary: FeedbackSummary): string {
    const count = Number(summary.count);
    if (count === 0) {
        return 'No feedback yet.';
    }
    const sum = summary.summaryValue;
    const decimals = summary.summaryValueDecimals;
    const totalStr = decimals > 0 ? `${Number(sum) / 10 ** decimals}` : String(sum);
    return `${count} feedback${count === 1 ? '' : 's'}, total value ${totalStr} (${decimals} decimals)`;
}
