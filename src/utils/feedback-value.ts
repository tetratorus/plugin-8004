/**
 * Feedback value: float ↔ Solidity fixed-point (value, valueDecimals)
 *
 * Solidity has no floating point. The ReputationRegistry stores feedback as
 * (int128 value, uint8 valueDecimals). The real score is value / (10 ** valueDecimals).
 * These helpers let callers use normal numbers (e.g. 4.5) and we convert to/from
 * the contract representation.
 */

const MAX_DECIMALS = 18;

/**
 * Convert a floating-point feedback score to contract (value, valueDecimals).
 * Uses minimal decimals needed to represent the number (e.g. 4.5 → 45, 1).
 */
export function floatToFixedPoint(score: number): { value: bigint; valueDecimals: number } {
  if (!Number.isFinite(score)) {
    throw new Error('Feedback score must be a finite number');
  }
  const rounded = roundToDecimals(score, MAX_DECIMALS);
  if (rounded === 0) {
    return { value: BigInt(0), valueDecimals: 0 };
  }
  const decimals = countDecimalPlaces(rounded);
  const factor = 10 ** decimals;
  const value = BigInt(Math.round(rounded * factor));
  return { value, valueDecimals: decimals };
}

/**
 * Convert contract (value, valueDecimals) to a floating-point score.
 */
export function fixedPointToFloat(value: bigint, valueDecimals: number): number {
  if (valueDecimals === 0) {
    return Number(value);
  }
  const divisor = 10 ** Math.min(valueDecimals, MAX_DECIMALS);
  return Number(value) / divisor;
}

function roundToDecimals(n: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function countDecimalPlaces(n: number): number {
  if (!Number.isFinite(n) || Math.floor(n) === n) return 0;
  const s = String(n).toLowerCase();
  if (s.includes('e')) {
    const [coeff, expRaw] = s.split('e');
    const exp = Number(expRaw);
    const decimalsInCoeff = (coeff.split('.')[1] ?? '').replace(/0+$/, '').length;
    const adjusted = decimalsInCoeff - exp;
    return Math.min(Math.max(adjusted, 0), MAX_DECIMALS);
  }
  const i = s.indexOf('.');
  if (i === -1) return 0;
  const after = s.slice(i + 1).replace(/0+$/, '');
  return Math.min(after.length, MAX_DECIMALS);
}
