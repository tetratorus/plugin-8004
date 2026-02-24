import { describe, expect, it } from 'bun:test';
import { normalizeTag1, normalizeTag2, CANONICAL_TAG1 } from '../src/utils/feedback-tags';

describe('normalizeTag1', () => {
  it('maps synonyms to canonical tag1', () => {
    expect(normalizeTag1('quality')).toBe('starred');
    expect(normalizeTag1('Quality')).toBe('starred');
    expect(normalizeTag1('speed')).toBe('responseTime');
    expect(normalizeTag1('accuracy')).toBe('successRate');
    expect(normalizeTag1('response')).toBe('responseTime');
    expect(normalizeTag1('reliability')).toBe('uptime');
    expect(normalizeTag1('reachability')).toBe('reachable');
    expect(normalizeTag1('verified')).toBe('ownerVerified');
    expect(normalizeTag1('revenue')).toBe('revenues');
    expect(normalizeTag1('yield')).toBe('tradingYield');
  });

  it('returns canonical form when input is already canonical (any case)', () => {
    expect(normalizeTag1('starred')).toBe('starred');
    expect(normalizeTag1('STARRED')).toBe('starred');
    expect(normalizeTag1('responseTime')).toBe('responseTime');
    expect(normalizeTag1('blocktimeFreshness')).toBe('blocktimeFreshness');
  });

  it('returns empty string for empty/whitespace/null/undefined', () => {
    expect(normalizeTag1('')).toBe('');
    expect(normalizeTag1('   ')).toBe('');
    expect(normalizeTag1(null)).toBe('');
    expect(normalizeTag1(undefined)).toBe('');
  });

  it('returns lowercased string for unknown tags (consistent casing)', () => {
    expect(normalizeTag1('Overall Experience')).toBe('overall experience');
    expect(normalizeTag1('custom-tag')).toBe('custom-tag');
  });
});

describe('normalizeTag2', () => {
  it('returns empty for empty/whitespace/null/undefined', () => {
    expect(normalizeTag2('')).toBe('');
    expect(normalizeTag2(null)).toBe('');
    expect(normalizeTag2(undefined)).toBe('');
  });

  it('normalizes tradingYield periods when tag1 is tradingYield', () => {
    expect(normalizeTag2('day', 'tradingYield')).toBe('day');
    expect(normalizeTag2('Week', 'tradingYield')).toBe('week');
    expect(normalizeTag2('month', 'tradingYield')).toBe('month');
    expect(normalizeTag2('YEAR', 'tradingYield')).toBe('year');
  });

  it('returns lowercased tag2 when tag1 is not tradingYield', () => {
    expect(normalizeTag2('Foo', 'starred')).toBe('foo');
  });
});

describe('CANONICAL_TAG1', () => {
  it('includes all EIP-8004 suggested tag1 values', () => {
    const expected = [
      'starred',
      'reachable',
      'ownerVerified',
      'uptime',
      'successRate',
      'responseTime',
      'blocktimeFreshness',
      'revenues',
      'tradingYield',
    ];
    expect(CANONICAL_TAG1).toEqual(expected);
  });
});
