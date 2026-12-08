import { formatBucket, layoutBars, variation } from './sales-math';

describe('sales math', () => {
  it('computes the change and its direction', () => {
    expect(variation(112, 100)).toEqual({ pct: 12, direction: 'up', label: '↑ +12 %' });
    expect(variation(95, 100)).toEqual({ pct: -5, direction: 'down', label: '↓ −5 %' });
    expect(variation(100, 100)?.direction).toBe('flat');
  });

  it('has no variation without a comparison or when the previous period was zero', () => {
    expect(variation(50, null)).toBeNull();
    expect(variation(50, undefined)).toBeNull();
    expect(variation(50, 0)).toBeNull();
    expect(variation(0, 0)).toBeNull();
  });

  it('scales the bars and marks the first maximum as the best moment', () => {
    const pts = [
      { start: '2026-03-01', total: '10.00', orders: 1 },
      { start: '2026-03-02', total: '40.00', orders: 2 },
      { start: '2026-03-03', total: '40.00', orders: 2 },
      { start: '2026-03-04', total: '0.00', orders: 0 },
    ];
    const { bars, max, average, bestIndex } = layoutBars(pts, 400, 100);
    expect(max).toBe(40);
    expect(average).toBe(22.5);
    expect(bestIndex).toBe(1);
    expect(bars.map((b) => b.best)).toEqual([false, true, false, false]);
    expect(bars[1].height).toBe(100);
    expect(bars[0].height).toBe(25);
    expect(bars[3].height).toBe(0);
  });

  it('handles an all-zero series', () => {
    const { bars, bestIndex } = layoutBars([{ start: '2026-03-01', total: '0.00', orders: 0 }], 100, 50);
    expect(bestIndex).toBe(-1);
    expect(bars[0].height).toBe(0);
  });

  it('formats bucket labels', () => {
    expect(formatBucket('2026-03-05', 'day')).toBe('5 mar');
    expect(formatBucket('2026-03-01', 'month')).toBe('mar 2026');
  });
});
