import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmt } from './ui';
import { hm } from '@/engine/time';
import { t } from '@/i18n';

export interface Series { name: string; t: number[]; v: number[] }
const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];

function niceTicks(lo: number, hi: number, n = 4): number[] {
  const span = hi - lo || 1;
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let x = Math.floor(lo / step) * step; x < hi + step * 0.999; x += step) out.push(Number(x.toPrecision(10)));
  return out;
}
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const fit = (w: number) => setW(Math.max(120, Math.floor(w))); fit(ref.current.clientWidth); // the right width in the first picture
    const o = new ResizeObserver(([e]) => fit(e!.contentRect.width));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Line chart with one unit, a crosshair and a table view. */
export function LineChart({ series, unit, height = 240, digits = 1, table = true }: { series: Series[]; unit: string; height?: number; digits?: number; table?: boolean }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const R = 12, T = 10, B = 24;
  const m = useMemo(() => {
    const all = series.flatMap((s) => s.v);
    const ts = series.flatMap((s) => (s.t.length ? [s.t[0]!, s.t[s.t.length - 1]!] : []));
    if (!all.length) return null;
    let lo = Infinity, hi = -Infinity;
    for (const v of all) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 0.5) { lo -= 0.5; hi += 0.5; }
    const ticks = niceTicks(lo, hi);
    return { t0: Math.min(...ts), t1: Math.max(Math.max(...ts), Math.min(...ts) + 60), lo: ticks[0]!, hi: ticks[ticks.length - 1]!, ticks };
  }, [series]);
  const label = (y: number) => Number(y.toFixed(3)).toLocaleString('en-GB'), L = m ? Math.max(w < 480 ? 34 : 52, ...m.ticks.map((y) => label(y).length * 6.8 + 12)) : 52;
  if (!m) return <div ref={box} className="py-6 text-muted">{t('tr.wait')}</div>;
  const X = (x: number) => L + ((x - m.t0) / (m.t1 - m.t0)) * (w - L - R);
  const Y = (y: number) => T + (1 - (y - m.lo) / (m.hi - m.lo)) * (height - T - B);
  const step = [300, 600, 900, 1800, 3600, 7200, 10800, 14400].find((s) => (m.t1 - m.t0) / s <= Math.max(2, w / 110)) ?? 21600;
  const xt: number[] = [];
  for (let x = Math.ceil(m.t0 / step) * step; x <= m.t1; x += step) if (X(x) < w - 18) xt.push(x);
  const at = (s: Series, x: number) => { let b = 0, d = Infinity; for (let i = 0; i < s.t.length; i++) { const e = Math.abs(s.t[i]! - x); if (e < d) { d = e; b = i; } } return b; };
  const hx = hover === null || !series[0]?.t.length ? null : series[0].t[at(series[0], hover)]!;
  return (
    <div ref={box}>
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {series.length > 1 && series.map((s, i) => <span key={s.name} className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-[3px] w-4" style={{ background: COLORS[i] }} />{s.name}</span>)}
        {table && <button className="noprint ml-auto text-accent underline underline-offset-2" onClick={() => setAsTable(!asTable)}>{t(asTable ? 'tr.chart' : 'tr.table')}</button>}
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-auto" tabIndex={0}>
          <table className="text-sm"><thead><tr><th className="cell">{t('al.time')}</th>{series.map((s) => <th key={s.name} className="cell">{s.name} ({unit})</th>)}</tr></thead>
            <tbody>{(series[0]?.t ?? []).map((x, i) => <tr key={x}><td className="cell">{hm(x)}</td>{series.map((s) => <td key={s.name} className="cell">{fmt(s.v[i] ?? NaN, digits)}</td>)}</tr>).reverse().slice(0, 200)}</tbody></table>
        </div>
      ) : (
        <div className="relative">
          <svg width={w} height={height} role="img" aria-label={`${series.map((s) => s.name).join(', ')} (${unit})`} className="block touch-pan-y"
            onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(m.t0 + ((e.clientX - r.left - L) / (w - L - R)) * (m.t1 - m.t0)); }} onPointerLeave={() => setHover(null)}>
            {m.ticks.map((y) => <g key={y}><line x1={L} x2={w - R} y1={Y(y)} y2={Y(y)} stroke="var(--line)" strokeWidth={1} opacity={0.7} /><text x={L - 6} y={Y(y) + 4} fontSize={12} textAnchor="end" fill="var(--muted)">{label(y)}</text></g>)}
            {xt.map((x) => <text key={x} x={X(x)} y={height - 6} fontSize={12} textAnchor="middle" fill="var(--muted)">{hm(x)}</text>)}
            {series.map((s, i) => <polyline key={s.name} fill="none" stroke={COLORS[i]} strokeWidth={2} strokeLinejoin="round" points={s.t.map((x, k) => `${X(x).toFixed(1)},${Y(s.v[k]!).toFixed(1)}`).join(' ')} />)}
            {hx !== null && <line x1={X(hx)} x2={X(hx)} y1={T} y2={height - B} stroke="var(--muted)" />}
            {hx !== null && series.map((s, i) => s.t.length ? <circle key={s.name} cx={X(hx)} cy={Y(s.v[at(s, hx)]!)} r={5} fill={COLORS[i]} stroke="var(--panel)" strokeWidth={2} /> : null)}
          </svg>
          {hx !== null && (
            <div className="pointer-events-none absolute top-2 rounded border border-line bg-panel px-2 py-1 text-sm shadow-lg" style={X(hx) < w / 2 ? { left: X(hx) + 12 } : { right: w - X(hx) + 12 }}>
              <div className="text-muted">{hm(hx)} {t('clock.local')}</div>
              {series.map((s, i) => <div key={s.name} className="flex items-center gap-1 whitespace-nowrap"><span aria-hidden className="inline-block h-[3px] w-3" style={{ background: COLORS[i] }} /><b>{fmt(s.v[at(s, hx)] ?? NaN, digits)} {unit}</b>{series.length > 1 ? s.name : ''}</div>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export function Spark({ v, w = 120, h = 28 }: { v: number[]; w?: number; h?: number }) {
  if (v.length < 2) return <svg width={w} height={h} aria-hidden />;
  const lo = Math.min(...v), hi = Math.max(...v), s = hi - lo < 1e-6 ? 1 : hi - lo;
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden><polyline fill="none" stroke="var(--s1)" strokeWidth={2} vectorEffect="non-scaling-stroke" points={v.map((y, i) => `${((i * w) / (v.length - 1)).toFixed(1)},${(h - 3 - ((y - lo) / s) * (h - 6)).toFixed(1)}`).join(' ')} /></svg>;
}
