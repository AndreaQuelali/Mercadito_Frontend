export interface SalesPoint {
  start: string;
  total: string;
  orders: number;
}

export interface Variation {
  /** Rounded percentage, signed */
  pct: number;
  direction: 'up' | 'down' | 'flat';
  label: string;
}

/**
 * Change against the previous period. Returns null when there is nothing to compare
 * with (all-time range, or the previous period was zero: dividing by zero says nothing).
 */
export function variation(current: number, previous: number | null | undefined): Variation | null {
  if (previous === null || previous === undefined || !Number.isFinite(previous) || previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { pct: 0, direction: 'flat', label: '0 %' };
  return pct > 0
    ? { pct, direction: 'up', label: `↑ +${pct} %` }
    : { pct, direction: 'down', label: `↓ −${Math.abs(pct)} %` };
}

/** Bs amount with two decimals and es-BO separators: 1.284,50 */
export function formatMoney(value: string | number): string {
  return Number(value).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export interface ChartBar {
  x: number;
  y: number;
  width: number;
  height: number;
  best: boolean;
  point: SalesPoint;
}

/** Bars of one series scaled into a width x height box. The best bar is the first maximum. */
export function layoutBars(points: SalesPoint[], width: number, height: number): {
  bars: ChartBar[];
  max: number;
  average: number;
  bestIndex: number;
} {
  const values = points.map((p) => Number(p.total));
  const max = Math.max(0, ...values);
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const bestIndex = max > 0 ? values.indexOf(max) : -1;
  const slot = points.length ? width / points.length : width;
  const barWidth = Math.max(2, slot * 0.7);
  const bars = points.map((point, i) => {
    const h = max > 0 ? Math.max(values[i] > 0 ? 2 : 0, (values[i] / max) * height) : 0;
    return { x: i * slot + (slot - barWidth) / 2, y: height - h, width: barWidth, height: h, best: i === bestIndex, point };
  });
  return { bars, max, average, bestIndex };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "2026-03-05" -> "5 mar" (month buckets: "mar 2026") */
export function formatBucket(start: string, bucket: 'day' | 'week' | 'month'): string {
  const [y, m, d] = start.split('-').map(Number);
  if (bucket === 'month') return `${MONTHS[m - 1]} ${y}`;
  return `${d} ${MONTHS[m - 1]}`;
}
