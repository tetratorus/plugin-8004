import { describe, expect, it } from 'bun:test';
import { floatToFixedPoint, fixedPointToFloat } from '../src/utils/feedback-value';

describe('floatToFixedPoint', () => {
  it('converts integer to (value, 0)', () => {
    expect(floatToFixedPoint(85)).toEqual({ value: 85n, valueDecimals: 0 });
    expect(floatToFixedPoint(-10)).toEqual({ value: -10n, valueDecimals: 0 });
  });

  it('converts one decimal to minimal (value, 1)', () => {
    expect(floatToFixedPoint(4.5)).toEqual({ value: 45n, valueDecimals: 1 });
    expect(floatToFixedPoint(-3.5)).toEqual({ value: -35n, valueDecimals: 1 });
  });

  it('converts two decimals to minimal (value, 2)', () => {
    expect(floatToFixedPoint(85.25)).toEqual({ value: 8525n, valueDecimals: 2 });
  });

  it('converts zero', () => {
    expect(floatToFixedPoint(0)).toEqual({ value: 0n, valueDecimals: 0 });
  });

  it('throws for non-finite', () => {
    expect(() => floatToFixedPoint(Number.NaN)).toThrow('finite');
    expect(() => floatToFixedPoint(Number.POSITIVE_INFINITY)).toThrow('finite');
  });
});

describe('fixedPointToFloat', () => {
  it('converts (value, 0) to integer', () => {
    expect(fixedPointToFloat(85n, 0)).toBe(85);
    expect(fixedPointToFloat(-10n, 0)).toBe(-10);
  });

  it('converts (value, 1) to one decimal', () => {
    expect(fixedPointToFloat(45n, 1)).toBe(4.5);
    expect(fixedPointToFloat(-35n, 1)).toBe(-3.5);
  });

  it('converts (value, 2) to two decimals', () => {
    expect(fixedPointToFloat(8525n, 2)).toBe(85.25);
  });

  it('round-trips with floatToFixedPoint', () => {
    const scores = [0, 1, -1, 4.5, 85.25, -2.5, 100];
    for (const score of scores) {
      const { value, valueDecimals } = floatToFixedPoint(score);
      expect(fixedPointToFloat(value, valueDecimals)).toBe(score);
    }
  });
});
