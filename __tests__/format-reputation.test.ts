import { describe, it, expect } from 'vitest';
import { formatFeedbackSummary } from '../src/utils/format-reputation';

describe('formatFeedbackSummary', () => {
    it('returns "No feedback yet." when count is 0', () => {
        const summary = {
            count: 0n,
            summaryValue: 0n,
            summaryValueDecimals: 0,
        };
        expect(formatFeedbackSummary(summary)).toBe('No feedback yet.');
    });

    it('formats single feedback with zero decimals', () => {
        const summary = {
            count: 1n,
            summaryValue: 85n,
            summaryValueDecimals: 0,
        };
        const out = formatFeedbackSummary(summary);
        expect(out).toContain('1 feedback');
        expect(out).toContain('85');
        expect(out).toContain('0 decimals');
    });

    it('formats multiple feedbacks with total and decimals', () => {
        const summary = {
            count: 3n,
            summaryValue: 250n,
            summaryValueDecimals: 0,
        };
        const out = formatFeedbackSummary(summary);
        expect(out).toContain('3 feedbacks');
        expect(out).toContain('250');
        expect(out).toContain('0 decimals');
    });

    it('handles non-zero decimals', () => {
        const summary = {
            count: 2n,
            summaryValue: 1850n,
            summaryValueDecimals: 1,
        };
        const out = formatFeedbackSummary(summary);
        expect(out).toContain('2 feedbacks');
        expect(out).toContain('185'); // 1850 / 10
        expect(out).toContain('1 decimals');
    });
});
