/**
 * Feedback tag normalization for ERC-8004.
 *
 * Tags are normalized to a canonical set so the same use case always maps to
 * the same on-chain tag (consistent filtering and aggregation). Canonical tag1
 * values are from https://eips.ethereum.org/EIPS/eip-8004 (Examples of value/valueDecimals).
 */

/** Canonical tag1 values from EIP-8004. Use these for filtering and display. */
export const CANONICAL_TAG1 = [
  'starred',           // Quality rating (0-100)
  'reachable',         // Endpoint reachable (binary)
  'ownerVerified',     // Endpoint owned by agent owner (binary)
  'uptime',            // Endpoint uptime (%)
  'successRate',       // Endpoint success rate (%)
  'responseTime',     // Response time (ms)
  'blocktimeFreshness', // Avg block delay (blocks)
  'revenues',          // Cumulative revenues (e.g. USD)
  'tradingYield',      // Yield (use tag2: day, week, month, year)
] as const;

export type CanonicalTag1 = (typeof CANONICAL_TAG1)[number];

/** tag2 values recommended for tradingYield (EIP-8004). */
export const TAG2_TRADING_YIELD = ['day', 'week', 'month', 'year'] as const;

/** Map common LLM/user phrases (lowercase) to canonical tag1. */
const TAG1_SYNONYMS: Record<string, CanonicalTag1> = {
  quality: 'starred',
  rating: 'starred',
  score: 'starred',
  speed: 'responseTime',
  response: 'responseTime',
  latency: 'responseTime',
  time: 'responseTime',
  accuracy: 'successRate',
  success: 'successRate',
  reliability: 'uptime',
  availability: 'uptime',
  reachability: 'reachable',
  verified: 'ownerVerified',
  owner: 'ownerVerified',
  freshness: 'blocktimeFreshness',
  blocktime: 'blocktimeFreshness',
  revenue: 'revenues',
  yield: 'tradingYield',
};

function normalizeCase(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Normalize tag1 to a canonical value. Maps known synonyms to EIP-8004 tag1;
 * if already canonical (any case), returns the canonical form; otherwise
 * returns the trimmed lowercased string for consistency.
 */
export function normalizeTag1(raw: string | undefined | null): string {
  if (raw == null || raw.trim() === '') return '';
  const key = normalizeCase(raw);
  const canonical = TAG1_SYNONYMS[key];
  if (canonical) return canonical;
  const canonicalEntry = CANONICAL_TAG1.find((t) => t.toLowerCase() === key);
  if (canonicalEntry) return canonicalEntry;
  return key;
}

/**
 * Normalize tag2. For tag1=tradingYield, maps to day/week/month/year when
 * possible; otherwise returns trimmed lowercased string.
 */
export function normalizeTag2(
  raw: string | undefined | null,
  tag1?: string
): string {
  if (raw == null || raw.trim() === '') return '';
  const key = normalizeCase(raw);
  if (tag1 != null && normalizeCase(tag1) === 'tradingyield') {
    const period = TAG2_TRADING_YIELD.find((p) => p === key || key.startsWith(p));
    if (period) return period;
  }
  return key;
}
