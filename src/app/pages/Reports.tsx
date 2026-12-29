import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useWidth } from '../components/chart';
import { useSlow } from '../components/status';
import { fmt, Labeled, Page, Section } from '../components/ui';
import { download } from '../download';
import type { Reason } from '@/engine/flights';
import { addRec, type Rec } from '@/engine/systems/records';
import { hm } from '@/engine/time';
import { EXERCISES, KITS } from '@/learn/faults';
import { SHIFTS } from '@/learn/shifts';
import { SKILLS } from '@/learn/skills';
import { LESSONS } from '@/learn/lessons';
import { useLearn } from '@/learn/store';
import { query, useTwin } from '@/twin/store';
import { t } from '@/i18n';

interface Col { k: string; v(r: Rec): number; d?: number }
const n = (k: keyof Rec & string, d = 0): Col => ({ k, v: (r) => r[k] as number, d }), per = (a: number, b: number) => (b ? a / b : NaN);
const REASONS: Reason[] = ['handling', 'late_arrival', 'pax', 'atc', 'bags', 'fuel', 'weather', 'aircraft', 'cargo'];
/** The columns with `chart` are drawn. They must have one unit. */
const REPORTS: Record<string, { cols: Col[]; chart: string[] }> = {
  punct: { cols: [n('dep'), n('late'), { k: 'otp', v: (r) => (r.dep ? 100 * (1 - Math.min(1, r.late / r.dep)) : NaN), d: 1 }, n('delay'), { k: 'avg', v: (r) => per(r.delay, r.dep), d: 1 }], chart: ['otp'] },
  reasons: { cols: REASONS.map((x) => ({ k: `reason.${x}`, v: (r: Rec) => r.reasons[x] ?? 0, d: 0 })), chart: REASONS.slice(0, 4).map((x) => `reason.${x}`) },
  runway: { cols: [n('west'), n('east'), n('closed'), n('diverted'), n('cancelled')], chart: ['west', 'east'] },
  stands: { cols: [n('stands', 1), { k: 'turnN', v: (r) => per(r.turnN, r.nN) }, { k: 'turnW', v: (r) => per(r.turnW, r.nW) }], chart: ['turnN', 'turnW'] },
  pax: { cols: [n('pax'), n('missed'), n('wait', 1)], chart: ['pax'] },
  bags: { cols: [n('bags'), n('left'), { k: 'per', v: (r) => per(1000 * r.left, r.bags), d: 2 }], chart: ['bags'] },
  energy: { cols: [{ k: 'mwh', v: (r) => r.kwh / 1000, d: 1 }, n('cost'), { k: 'co2', v: (r) => r.co2 / 1000, d: 1 }, { k: 'kwhpax', v: (r) => per(r.kwh, r.pax), d: 2 }], chart: ['mwh'] },
  fuel: { cols: [n('fuel'), { k: 'perdep', v: (r) => per(r.fuel, r.dep), d: 1 }], chart: ['fuel'] },
  alarms: { cols: [0, 1, 2, 3].map((i) => ({ k: `p${i + 1}`, v: (r: Rec) => r.alarms[i]!, d: 0 })), chart: ['p1', 'p2', 'p3', 'p4'] },
  maint: { cols: [n('wo'), n('plan')], chart: ['wo', 'plan'] }, safety: { cols: [n('safety')], chart: ['safety'] }, cargo: { cols: [n('cargo')], chart: ['cargo'] },
};
const head = (k: string) => (k.startsWith('reason.') ? t(k) : t(`rp.c.${k}`));
const num = (v: number, d = 0) => (Number.isFinite(v) ? fmt(v, d) : '–');

function Bars({ rows, cols, label }: { rows: Rec[]; cols: Col[]; label: (r: Rec) => string }) {
  const [box, w] = useWidth<HTMLDivElement>(), [hit, setHit] = useState<number | null>(null), H = 230, L = 52, B = 24, T = 8;
  const max = Math.max(1e-6, ...rows.map((r) => cols.reduce((a, c) => a + (Number.isFinite(c.v(r)) ? c.v(r) : 0), 0))), stack = cols.every((c) => !['turnN', 'turnW'].includes(c.k)), top = stack ? max : Math.max(1e-6, ...rows.flatMap((r) => cols.map((c) => c.v(r) || 0)));
  const mag = 10 ** Math.floor(Math.log10(top / 4)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= top / 4)!, hi = Math.ceil(top / step - 1e-9) * step, Y = (v: number) => T + (1 - v / hi) * (H - T - B), gap = (w - L - 8) / rows.length, bw = Math.min(26, gap * 0.72), every = Math.ceil(58 / gap);
  return (
    <div ref={box} className="relative">{cols.length > 1 && <div className="mb-1 flex flex-wrap gap-x-4 text-sm">{cols.map((c, i) => <span key={c.k} className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: `var(--s${i + 1})` }} />{head(c.k)}</span>)}</div>}
      <svg width={w} height={H} role="img" aria-label={cols.map((c) => head(c.k)).join(', ')} onPointerLeave={() => setHit(null)} onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / gap); setHit(i >= 0 && i < rows.length ? i : null); }}>
        {Array.from({ length: Math.round(hi / step) + 1 }, (_, i) => i * step).map((y) => <g key={y}><line x1={L} x2={w - 8} y1={Y(y)} y2={Y(y)} stroke="var(--line)" opacity={0.7} /><text x={L - 6} y={Y(y) + 4} fontSize={12} textAnchor="end" fill="var(--muted)">{Number(y.toPrecision(4)).toLocaleString('en-GB')}</text></g>)}
        {hit !== null && <rect x={L + hit * gap} y={T} width={gap} height={H - T - B} fill="var(--panel2)" />}
        {rows.map((r, i) => { let acc = 0; return <g key={r.t}>{cols.map((c, k) => { const v = c.v(r) || 0, x0 = L + i * gap + (gap - bw) / 2, bx = stack ? x0 : x0 + (k * bw) / cols.length, y0 = stack ? acc : 0; if (stack) acc += v; const h = Y(y0) - Y(y0 + v); return h > 0.4 && <rect key={c.k} x={bx} y={Y(y0 + v)} width={stack ? bw : bw / cols.length - 1} height={Math.max(1, h - (stack && k ? 1.5 : 0))} rx={2} fill={`var(--s${k + 1})`} />; })}
          {i % every === 0 && <text x={L + i * gap + gap / 2} y={H - 6} fontSize={12} textAnchor="middle" fill="var(--muted)">{label(r)}</text>}</g>; })}
      </svg>
      {hit !== null && rows[hit] && <div className="pointer-events-none absolute top-8 rounded border border-line bg-panel px-2 py-1 text-sm shadow-lg" style={L + hit * gap < w / 2 ? { left: L + (hit + 1) * gap + 8 } : { right: w - L - hit * gap + 8 }}><div className="text-muted">{label(rows[hit])}</div>{cols.map((c) => <div key={c.k} className="whitespace-nowrap"><b>{num(c.v(rows[hit]!), c.d)}</b> {head(c.k)}</div>)}</div>}
    </div>
  );
}
function LearnTable() {
  const s = useLearn(), head = 'text-left text-muted', of = (k: string) => Math.round((100 * s.quiz[k]!.best) / s.quiz[k]!.of);
  const rows: [string, string, string | undefined][] = [
    ...LESSONS.map((l): [string, string, string | undefined] => ['lc.tab.lessons', t(`les.${l.id}.title`), s.results[l.id] && t('lp.first', { n: s.results[l.id]!.first, m: s.results[l.id]!.of })]),
    ...SKILLS.map((k): [string, string, string | undefined] => ['lc.tab.quiz', t(`system.${k}`), s.quiz[k] && `${of(k)} %`]),
    ...EXERCISES.map((e): [string, string, string | undefined] => ['lc.tab.faults', t(`ff.${e.id}`), s.faults[e.id] && t('ff.best', { n: s.faults[e.id]!.best })]),
    ...KITS.map((k): [string, string, string | undefined] => ['lc.tab.repair', t(`kit.${k}`), s.repairs[k] && (s.repairs[k].wrong ? t('kit.done2', { n: s.repairs[k].wrong }) : t('kit.done'))]),
    ...SHIFTS.map((x): [string, string, string | undefined] => ['lc.tab.shifts', t(`sc.${x.id}`), s.shifts[x.id] && t('sh.best', { n: s.shifts[x.id]!.best })]),
  ];
  return <><table className="w-full text-sm"><thead className={head}><tr><th className="cell">{t('rp.c.kind')}</th><th className="cell">{t('rp.c.work')}</th><th className="cell">{t('rp.c.state')}</th></tr></thead><tbody>{rows.map(([k, n, r], i) => <tr key={i} className={r ? 'font-semibold' : 'text-muted'}><td className="cell">{t(k)}</td><td className="cell">{n}</td><td className="cell">{r ?? '–'}</td></tr>)}</tbody></table><p className="mt-2 text-sm">{t('lc.honest')}</p></>;
}
export default function Reports() {
  const [q, setQ] = useSearchParams(), kind = q.get('r') ?? 'punct', range = q.get('d') ?? 'today', R = REPORTS[kind], tick = useSlow(60), [rows, setRows] = useState<Rec[]>([]), start = useTwin((s) => (s.events.length < 2900 ? s.events[0]?.t : undefined)) ?? rows[0]?.t ?? 0;
  useEffect(() => { let on = true; void query<Rec[]>({ q: 'mod', mod: 'records', ...(range === 'today' ? {} : { name: 'days', arg: range }) } as never).then((d) => { if (on) setRows(d); }); return () => { on = false; }; }, [range, tick]);
  const set = (k: string, v: string) => setQ((p) => { p.set(k, v); return p; }, { replace: true }), today = range === 'today', day = (r: Rec) => { const i = rows.indexOf(r) - rows.length + 1; return i === 0 ? t('rp.day0') : t('rp.dayN', { n: -i }); };
  const label = (r: Rec) => (today ? hm(r.t) : day(r)), sum = rows.length ? rows.slice(1).reduce(addRec, rows[0]!) : undefined;
  const csv = () => R && download(`mr0-${kind}-${range}.csv`, [[t('rp.when'), 'source', ...R.cols.map((c) => head(c.k))], ...rows.map((r, i) => [label(r), today || i === rows.length - 1 ? 'live simulation' : 'synthetic history', ...R.cols.map((c) => (Number.isFinite(c.v(r)) ? Number(c.v(r).toFixed(3)) : ''))])].map((l) => l.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(',')).join('\r\n'), 'text/csv');
  return (
    <Page id="reports">
      <div className="noprint mb-3 flex flex-wrap items-end gap-3">
        <Labeled label={t('rp.pick')}><select className="field" value={kind} onChange={(e) => set('r', e.target.value)}>{[...Object.keys(REPORTS), 'learn'].map((k) => <option key={k} value={k}>{t(`rp.${k}`)}</option>)}</select></Labeled>
        {R && <Labeled label={t('rp.range')}><select className="field" value={range} onChange={(e) => set('d', e.target.value)}><option value="today">{t('rp.today')}</option><option value="7">{t('rp.week')}</option><option value="30">{t('rp.month')}</option></select></Labeled>}
        {R && <button className="btn" onClick={csv}>{t('rp.csv')}</button>}<button className="btn" onClick={() => print()}>{t('rp.print')}</button>
      </div>
      <Section id="report" title={t(`rp.${kind}`)}>
        <p className="text-sm">{t(`rp.${kind}.help`)}</p>
        {R && <p className={`mt-1 mb-3 text-sm ${today ? 'text-muted' : 'rounded border border-warn p-2'}`} data-source={today ? 'live' : 'synthetic'}>{today ? t('rp.live', { t: hm(start) }) : t('rp.synthetic')}</p>}
        {!R ? <div className="mt-3"><LearnTable /></div> : sum && <>
          <Bars rows={rows} cols={R.cols.filter((c) => R.chart.includes(c.k))} label={label} />
          <div className="mt-3 overflow-x-auto" tabIndex={0}><table className="w-full text-sm"><thead className="text-muted"><tr><th className="cell">{t('rp.when')}</th>{R.cols.map((c) => <th key={c.k} className="cell text-right">{head(c.k)}</th>)}</tr></thead>
            <tbody>{[...rows].reverse().map((r) => <tr key={r.t}><td className="cell whitespace-nowrap">{label(r)}</td>{R.cols.map((c) => <td key={c.k} className="cell text-right">{num(c.v(r), c.d)}</td>)}</tr>)}
              <tr className="font-semibold"><td className="cell">{t('rp.total')}</td>{R.cols.map((c) => <td key={c.k} className="cell text-right" data-total={c.k}>{num(c.v(sum), c.d)}</td>)}</tr></tbody></table></div></>}
      </Section>
    </Page>
  );
}
