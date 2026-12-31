import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Trash2 } from 'lucide-react';
import { Tabs } from '../components/tabs';
import { ShiftScore } from '../components/shift';
import { EventTable } from '../components/events';
import { Rich } from '../components/rich';
import { LineChart } from '../components/chart';
import { Decisions, SYSTEM_PATH, useSlow } from '../components/status';
import { fmt, Labeled, nameOf, Page, pointText, Section, Status } from '../components/ui';
import { hm } from '@/engine/time';
import { fig, FIGURES, result, type Extra, type RunKind } from '@/learn/run';
import { SCENARIO } from '@/learn/plans';
import { GROUPS_SC, SCENARIOS, type Figure, type Scenario } from '@/learn/scenarios';
import { SHIFT } from '@/learn/shifts';
import { REGISTRY } from '@/seed/registry';
import { WEATHER } from '@/seed/weather';
import { t } from '@/i18n';
import type { RunReport, RunView } from '@/twin/protocol';
import { useCompare } from '@/twin/compare';
import { control, DEFAULT_CFG, query, useTwin } from '@/twin/store';

const Live3D = lazy(() => import('../components/live3d'));
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const DIG: Partial<Record<Figure, number>> = { wait: 0 };
const val = (f: Figure, v: number) => (f === 'cost' ? `$${fmt(v, 0)}` : `${fmt(v, DIG[f] ?? 0)}${t(`fig.u.${f}`) ? ` ${t(`fig.u.${f}`)}` : ''}`);
const diff = (f: Figure, v: number) => (Math.round(v) === 0 ? t('sim.same') : `${v > 0 ? '+' : '−'}${val(f, Math.abs(v))}`);

export default function Simulation() {
  const run = useTwin((s) => s.snap?.run);
  return run && SCENARIO.has(run.id) ? <Running run={run} s={SCENARIO.get(run.id)!} /> : <Pick />;
}

// ---------------------------------------------------------------- choose
function Pick() {
  const [g, setG] = useState<string>('all'), [q, setQ] = useState(''), [id, setId] = useState('fog_light');
  const hit = SCENARIOS.filter((s) => (g === 'all' || s.group === g) && `${t(`sc.${s.id}`)} ${t(`sc.${s.id}.about`)} ${s.systems.map((x) => t(`system.${x}`)).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));
  const choose = (x: string) => { setId(x); if (innerWidth < 1280) setTimeout(() => document.getElementById('setup')?.scrollIntoView({ block: 'start' }), 50); };
  return (
    <Page id="sim">
      <p className="mb-3 max-w-prose text-sm text-muted">{t('sim.intro')}</p>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section id="pick" title={t('sim.pick')} tools={<input className="field w-44 text-sm max-md:w-full" type="search" placeholder={t('sim.search')} aria-label={t('sim.search')} value={q} onChange={(e) => setQ(e.target.value)} />}>
          <Tabs label={t('sim.pick')} value={g} className="mb-2">{['all', ...GROUPS_SC].map((x) => <button key={x} className={`btn text-sm ${g === x ? 'btn-on' : ''}`} aria-pressed={g === x} onClick={() => setG(x)}>{t(`sim.group.${x}`)}</button>)}</Tabs>
          <p className="mb-2 text-sm text-muted" aria-live="polite">{hit.length ? t('sim.count', { n: hit.length, m: SCENARIOS.length }) : t('sim.none')}</p>
          <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">{hit.map((s) => (
            <li key={s.id}><button data-sc={s.id} aria-pressed={id === s.id} onClick={() => choose(s.id)} className={`flex h-full w-full flex-col items-start gap-1 rounded-lg border p-3 text-left ${id === s.id ? 'border-accent bg-panel2 outline outline-1 outline-accent' : 'border-line hover:border-accent'}`}>
              <b>{t(`sc.${s.id}`)}</b><span className="text-sm">{t(`sc.${s.id}.about`)}</span><span className="mt-auto pt-1 text-xs text-muted">{t('sim.len', { n: s.min, h: clock(s.hour) })} · {s.systems.map((x) => t(`system.${x}`)).join(', ')}</span></button></li>))}</ul>
        </Section>
        <div id="setup" className="min-w-0 scroll-mt-2 xl:sticky xl:top-2"><Setup key={id} s={SCENARIO.get(id)!} /></div>
      </div>
    </Page>
  );
}
function Setup({ s }: { s: Scenario }) {
  const [hour, setHour] = useState(s.hour), [traffic, setTraffic] = useState(s.traffic ?? 1), [weather, setWeather] = useState(s.weather ?? 'clear'), [seed, setSeed] = useState(DEFAULT_CFG.seed), [mode, setMode] = useState<'auto' | 'guided'>('auto'), [speed, setSpeed] = useState(20), [extras, setExtras] = useState<Extra[]>([]);
  const faults = [...REGISTRY.faults.values()], targets = (type: string) => [...REGISTRY.assets.values()].filter((a) => REGISTRY.faults.get(type)!.kinds.includes(a.kind));
  const put = (i: number, p: Partial<Extra>) => setExtras(extras.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const add = () => { const f = faults[0]!; setExtras([...extras, { type: f.type, target: targets(f.type)[0]!.id, min: s.stages[1], severity: 1 }]); };
  const start = () => { void control({ op: 'run', cfg: { seed, startLocalHour: hour, traffic, weather }, spec: { id: s.id, mode, kind: 'student', extras }, speed }); document.getElementById('main')?.scrollTo(0, 0); };
  return (
    <Section id="setup" title={t(`sc.${s.id}`)}>
      <p className="mb-2">{t(`sc.${s.id}.about`)}</p>
      <ol className="mb-3 space-y-1 text-sm">{([1, 2, 3] as const).map((k) => <li key={k} className="flex gap-2"><b className="w-24 shrink-0 max-md:w-28">{clock(s.hour + s.stages[k - 1]! / 60)} {t(`sim.stage.${k}`)}</b><span>{t(`sc.${s.id}.${k}`)}</span></li>)}</ol>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Labeled label={t('sim.hour')}><select className="field" value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{clock(h)}</option>)}</select></Labeled>
        <Labeled label={t('sim.traffic')}><select className="field" value={traffic} onChange={(e) => setTraffic(Number(e.target.value))}>{[0.5, 0.75, 1, 1.2, 1.25, 1.5].map((x) => <option key={x} value={x}>{fmt(x * 100, 0)} %</option>)}</select></Labeled>
        <Labeled label={t('sim.weather')}><select className="field" value={weather} onChange={(e) => setWeather(e.target.value)}>{Object.keys(WEATHER).map((w) => <option key={w} value={w}>{t(`wx.${w}`)}</option>)}</select></Labeled>
        <Labeled label={t('sim.mode')}><select className="field" value={mode} onChange={(e) => setMode(e.target.value as 'auto')}>{['auto', 'guided'].map((m) => <option key={m} value={m}>{t(`sim.mode.${m}`)}</option>)}</select></Labeled>
        <Labeled label={t('sim.speed')}><select className="field" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{[1, 5, 10, 20, 50, 100].map((x) => <option key={x} value={x}>×{x}</option>)}</select></Labeled>
        <Labeled label={t('sim.seed')}><input className="field w-full" type="number" min={1} max={999999} value={seed} onChange={(e) => setSeed(Math.max(1, Math.round(Number(e.target.value)) || 1))} /></Labeled>
      </div>
      <p className="mt-1 text-xs text-muted">{t(`sim.modeHelp.${mode}`)} {t('sim.seedHelp')}</p>
      <h3 className="mt-3 font-semibold">{t('sim.extra')}</h3><p className="text-sm text-muted">{t('sim.extraHelp')}</p>
      <ul className="space-y-2">{extras.map((x, i) => (
        <li key={i} className="mt-2 grid grid-cols-2 items-end gap-2 rounded border border-line p-2">
          <Labeled label={t('ad.faultType')}><select className="field w-full min-w-0" value={x.type} onChange={(e) => put(i, { type: e.target.value, target: targets(e.target.value)[0]!.id })}>{faults.map((f) => <option key={f.type} value={f.type}>{t(`system.${f.system}`)}: {t(`fault.${f.type}`)}</option>)}</select></Labeled>
          <Labeled label={t('ad.faultTarget')}><select className="field w-full min-w-0" value={x.target} onChange={(e) => put(i, { target: e.target.value })}>{targets(x.type).map((a) => <option key={a.id} value={a.id}>{nameOf(a.id)}</option>)}</select></Labeled>
          <Labeled label={t('sim.extraMin')}><input className="field w-full" type="number" min={0} max={s.min - 1} value={x.min} onChange={(e) => put(i, { min: Math.min(s.min - 1, Math.max(0, Number(e.target.value) || 0)) })} /></Labeled>
          <div className="flex items-end gap-2"><Labeled label={`${t('sim.extraSev')} ${fmt(x.severity * 100, 0)} %`}><input className="w-full min-w-0" type="range" min={0.1} max={1} step={0.1} value={x.severity} onChange={(e) => put(i, { severity: Number(e.target.value) })} /></Labeled><button className="btn ml-auto px-2" aria-label={t('sim.extraDel')} title={t('sim.extraDel')} onClick={() => setExtras(extras.filter((_, k) => k !== i))}><Trash2 size={16} aria-hidden /></button></div>
        </li>))}</ul>
      {extras.length < 5 && <button className="btn mt-2 text-sm" onClick={add}><Plus size={16} aria-hidden />{t('sim.extraAdd')}</button>}
      <div className="mt-4 flex flex-wrap items-center gap-3"><button className="btn btn-on min-h-11 px-4 font-semibold" onClick={start}>{t('sim.start')}</button><span className="text-sm text-muted">{t('sim.startNote')}</span></div>
    </Section>
  );
}

// ---------------------------------------------------------------- run
function useReport(run: RunView): RunReport | null {
  const [r, set] = useState<RunReport | null>(null), k = useSlow(60);
  useEffect(() => { let live = true; void query<RunReport | null>({ q: 'run' }).then((x) => { if (live) set(x); }); return () => { live = false; }; }, [k, run.over, run.id, run.t0]);
  return r;
}
function Running({ run, s }: { run: RunView; s: Scenario }) {
  const report = useReport(run), over = run.over !== undefined, events = useTwin((x) => x.events), speed = useTwin((x) => x.snap!.speed), T = useTwin((x) => Math.floor(x.snap!.t / 60)), n = Math.max(0, Math.min(T, Math.floor(run.end / 60)) - Math.floor(run.t0 / 60));
  const runs = useCompare((c) => c.runs), last = run.now, base = runs.normal?.samples[Math.max(0, n - 1)];
  const story = useMemo(() => events.filter((e) => e.t >= run.t0 && (['fault', 'alarm', 'safety'].includes(e.kind) || e.type === 'command' || e.type === 'repaired') && !e.data?.hidden && e.type !== 'alarm_clear').slice(-60).reverse(), [events, run.t0]);
  const alarms = useTwin((x) => x.snap!.alarms);
  useEffect(() => { if (over) document.getElementById('main')?.scrollTo(0, 0); }, [over]);
  return (
    <Page id="sim" title={t(`sc.${s.id}`)}>
      {over && <Result run={run} s={s} report={report} />}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="min-w-0 space-y-3">
          <Section id="stages" title={t('sim.stages')}>
            <p className="mb-2 text-sm text-muted">{t(`sc.${s.id}.about`)}</p>
            {!over && run.mode === 'guided' && speed === 0 && !run.jump && <p className="mb-2 rounded border border-accent p-2 text-sm">{t('sim.guide')}</p>}
            <ol className="space-y-1.5">{([0, 1, 2, 3] as const).map((k) => { const on = !over && run.stage === k, past = over || run.stage > k; return (
              <li key={k} aria-current={on ? 'step' : undefined} className={`rounded border-l-4 px-3 py-1.5 ${on ? 'border-accent bg-panel2' : past ? 'border-ok' : 'border-line text-muted'}`}><div className="flex justify-between gap-2 text-sm"><b>{t(`sim.stage.${k}`)}</b><span className="tabular-nums">{hm(k ? run.t0 + s.stages[k - 1]! * 60 : run.t0)}</span></div>{(on || past || k === 0) && <div className="text-sm">{t(k ? `sc.${s.id}.${k}` : 'sim.before')}</div>}</li>); })}</ol>
          </Section>
          <Section id="figs" title={t('sim.figures')}><p className="mb-2 text-sm text-muted">{t('sim.minute', { a: n, b: Math.round((run.end - run.t0) / 60) })}, {t('sim.figNow')}</p>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{FIGURES.map((f, i) => { const v = last[i] ?? 0, d = base ? v - (base[i] ?? 0) : undefined; return <div key={f} className="min-w-0 rounded border border-line px-2 py-1.5"><dt className="text-xs text-muted">{t(`fig.${f}`)}</dt><dd className="font-semibold" data-fig={f}>{val(f, v)}</dd><dd className="text-xs text-muted">{d === undefined ? '…' : diff(f, d)}</dd></div>; })}</dl>
          </Section>
          {!over && <Section id="act" title={t('sim.act')}><Decisions /></Section>}
          <Rewind run={run} />
        </div>
        <div className="min-w-0 space-y-3">
          <Section id="view" title={t('sim.view')} tools={<Link className="btn text-sm" to={`/3d?asset=${encodeURIComponent(s.look)}`}>{t('sim.view3d')}</Link>}><View3D look={s.look} /></Section>
          <Section id="sys" title={t('sim.systems')}><ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{s.systems.map((x) => { const on = alarms.filter((a) => a.active && REGISTRY.assets.get(a.asset)?.system === x), w = Math.min(9, ...on.map((a) => a.prio)); return (
            <li key={x}><Link to={SYSTEM_PATH[x]} className="flex min-h-11 items-center justify-between gap-2 rounded border border-line px-3 py-1.5 text-sm no-underline hover:border-accent"><span>{t(`system.${x}`)}</span>{on.length ? <Status tone={w === 1 ? 'crit' : w === 2 ? 'warn' : 'info'}>{on.length}</Status> : <Status tone="ok"><span className="sr-only">{t('sel.normal')}</span></Status>}</Link></li>); })}</ul></Section>
          <Section id="trends" title={t('sim.trends')}><Trends s={s} run={run} see={report?.see} /></Section>
          <Section id="timeline" title={t('sim.timeline')}><div className="max-h-96 overflow-auto" tabIndex={0}><EventTable events={story} /></div></Section>
        </div>
      </div>
    </Page>
  );
}
function View3D({ look }: { look: string }) {
  const [on, setOn] = useState(() => innerWidth >= 1024);
  return on ? <Suspense fallback={<div className="flex aspect-video items-center justify-center text-muted" role="status">{t('d3.loading')}</div>}><Live3D look={look} /></Suspense> : <button className="btn" onClick={() => setOn(true)}>{t('sim.view3dShow')}</button>;
}
function Trends({ s, run, see = [] }: { s: Scenario; run: RunView; see?: number[][] }) {
  const pts = useTwin((x) => x.snap!.points), norm = useCompare((c) => c.runs.normal?.see) ?? [], line = (v: number[][], k: number) => ({ t: v.map((_, j) => run.t0 + (j + 1) * 60), v: v.map((x) => x[k]!) });
  return <div className="grid gap-4 md:grid-cols-3">{s.see.map((id, k) => { const p = REGISTRY.points.get(id)!; return (
    <div key={id} className="min-w-0"><h3 className="text-sm font-semibold">{t(`point.${p.name}`)}</h3><p className="text-xs text-muted">{nameOf(p.asset)}: <b className="text-ink">{pointText(id, pts[id])}</b></p><LineChart series={[{ name: t('sim.col.you'), ...line(see, k) }, { name: t('sim.col.normal'), ...line(norm.slice(0, see.length), k) }]} unit={p.unit ?? ''} height={150} digits={p.digits ?? 1} /></div>); })}</div>;
}
function Rewind({ run }: { run: RunView }) {
  const all = useTwin((x) => x.snap!.snapTimes), now = useTwin((x) => Math.floor(x.snap!.t)), times = all.filter((x) => x >= run.t0 && x < now), [at, setAt] = useState<number | null>(null);
  const i = Math.max(0, at === null ? times.length - 1 : times.indexOf(at)), T = times[i];
  const go = (again: boolean) => { if (T === undefined) return; void control({ op: 'rewind', t: T, again }).then(() => { if (again) void control({ op: 'speed', speed: 10 }); }); setAt(null); };
  return (
    <Section id="back" title={t('sim.back')}><p className="mb-2 text-sm text-muted">{t('sim.backHelp')}</p>
      {T === undefined ? <p className="text-sm">{t('sim.backNone')}</p> : <>
        <Labeled label={`${t('sim.backTo')} ${hm(T)}`}><input type="range" className="w-full" min={0} max={times.length - 1} value={i} aria-valuetext={hm(T)} onChange={(e) => setAt(times[Number(e.target.value)]!)} /></Labeled>
        <div className="mt-2 flex flex-wrap gap-2"><button className="btn text-sm" onClick={() => go(true)}>{t('sim.again')}</button><button className="btn text-sm" onClick={() => go(false)}>{t('sim.other')}</button></div></>}
    </Section>
  );
}

// ---------------------------------------------------------------- result
const COLS: RunKind[] = ['student', 'normal', 'alone', 'best'];
function Result({ run, s, report }: { run: RunView; s: Scenario; report: RunReport | null }) {
  const runs = useCompare((c) => c.runs); if (!report || !report.samples.length) return null;
  const n = Math.max(1, Math.ceil((run.over! - run.t0) / 60)), cut = n < s.min, cols = COLS.filter((k) => k !== 'best' || s.best.length), need = cols.length - 1, have = need - cols.filter((k) => k !== 'student' && !runs[k]).length;
  const res = (k: RunKind) => { const x = k === 'student' ? report.samples : runs[k]?.samples; return x && result(x.slice(0, n)); }, you = res('student')!, normal = res('normal'), alone = res('alone'), best = res('best'), cost = FIGURES.indexOf('cost'), safe = FIGURES.indexOf('safety');
  const say = (() => { if (!alone || !normal || (s.best.length && !best)) return null; const tol = Math.max(300, alone[cost]! * 0.04), y = you[cost]!, a = alone[cost]!, b = best?.[cost] ?? a;
    // When the money is the same, the main figure of the scenario decides, for example the litres of fuel on the ground.
    const f = s.proof.worse?.f ?? '', at = s.see.indexOf(f), top = (k: RunKind) => { const x = k === 'student' ? report : runs[k]; return !x || at < 0 ? fig(res(k), f as Figure) : Math.max(0, ...x.see.slice(0, n).map((v) => v[at]!)); };
    const A = top('alone'), B = top('best'), Y = top('student');
    if (y > a + tol || you[safe]! > alone[safe]! + 1) return 'worse'; if (Math.abs(a - b) <= tol) return !s.best.length || A - B < Math.max(1, A * 0.15) ? 'auto' : Y <= B + (A - B) * 0.25 ? 'good' : Y < A - (A - B) * 0.2 ? 'mid' : 'none'; if (y <= b + tol) return 'good'; return y < a - tol ? 'mid' : 'none'; })();
  const d = report.debrief, m = (x: number) => Math.round((x - run.t0) / 60), after = (x: number | undefined, from: number, no = 'sim.never') => (x === undefined ? t(no) : t('sim.after', { n: `${Math.floor((x - from) / 60)}:${String(Math.round(x - from) % 60).padStart(2, '0')}` }));
  const target = (x?: string) => { const [a, c] = (x ?? '').split('|'); return !a ? '' : c ? `: ${t(`alarm.${c}`)}, ${nameOf(a)}` : `: ${nameOf(a)}`; };
  return (
    <div className="mb-3 space-y-3" data-result={say ?? 'wait'}>
      {SHIFT.has(s.id) && <ShiftScore run={run} report={report} />}
      <Section id="result" title={t('sim.result')}>
        {cut && <p className="mb-2 text-sm text-warn">{t('sim.early', { n })}</p>}
        {say && SHIFT.has(s.id) ? null : say ? <p className="mb-2 text-lg font-semibold"><Status tone={say === 'worse' ? 'warn' : say === 'none' ? 'info' : 'ok'}>{t(`sim.sum.${say}`)}</Status></p> : <p className="mb-2 text-sm" role="status">{t('sim.wait', { n: have, m: need })}</p>}
        <div className="overflow-x-auto" tabIndex={0}><table className="stick w-full text-sm"><thead><tr className="text-left text-muted"><th className="cell" />{cols.map((k) => <th key={k} className="cell text-right">{t(`sim.col.${k === 'student' ? 'you' : k}`)}</th>)}<th className="cell text-right">{t('sim.col.diff')}</th></tr></thead>
          <tbody>{FIGURES.map((f, i) => <tr key={f} data-row={f}><th className="cell text-left font-normal">{t(`fig.${f}`)}</th>{cols.map((k) => { const x = res(k); return <td key={k} data-col={k} className={`cell text-right whitespace-nowrap tabular-nums ${k === 'student' ? 'font-semibold' : ''}`}>{x ? val(f, x[i]!) : '…'}</td>; })}<td className="cell text-right whitespace-nowrap tabular-nums">{normal ? diff(f, you[i]! - normal[i]!) : '…'}</td></tr>)}</tbody></table></div>
        <p className="mt-2 text-xs text-muted">{t('sim.resultHelp')}</p>
      </Section>
      <Section id="debrief" title={t('sim.debrief')}>
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          <div className="min-w-0"><h3 className="mb-1 font-semibold">{t('sim.why')}</h3><p className="mb-3 max-w-prose"><Rich>{t(`sc.${s.id}.tip`)}</Rich></p>
            <h3 className="mb-1 font-semibold">{t('sim.advice')}</h3>{d.advice.length ? <ul className="mb-3 text-sm">{d.advice.map((a, i) => <li key={i} className="flex flex-wrap gap-x-3 border-b border-line py-1"><b className="w-20 shrink-0">{t('sim.adviceMin', { n: Math.floor(a.min) })}</b><span className="min-w-40 flex-1 first-letter:uppercase">{t(`cmd.${a.cmd}`)}{target(a.target)}</span>{a.done === undefined ? <Status tone="info">{t('sim.adviceMiss')}</Status> : <Status tone="ok">{t('sim.adviceDone', { n: m(a.done) })}</Status>}</li>)}</ul> : <p className="mb-3 text-sm">{t('sim.adviceNone')}</p>}
            <h3 className="mb-1 font-semibold">{t('sim.mine')}</h3>{d.mine.length ? <ul className="max-h-60 overflow-auto text-sm" tabIndex={0}>{d.mine.map((x, i) => <li key={i} className="border-b border-line py-1"><span className="mr-3 text-muted tabular-nums">{hm(x.t)}</span><span className="inline-block first-letter:uppercase">{t(`cmd.${x.cmd}`)}{target(x.target)}</span>{!x.ok && <span className="text-warn"> ({t('sim.refused')})</span>}</li>)}</ul> : <p className="text-sm">{t('sim.mineNone')}</p>}
          </div>
          <div className="min-w-0">{d.react.length > 0 && <><h3 className="mb-1 font-semibold">{t('sim.react')}</h3><div className="mb-3 overflow-x-auto" tabIndex={0}><table className="w-full text-sm"><thead><tr className="text-left text-muted">{['fault', 'at', 'alarm', 'ack', 'act', 'clear'].map((x) => <th key={x} className="cell">{t(`sim.react.${x}`)}</th>)}</tr></thead>
            <tbody>{d.react.map((r, i) => <tr key={i}><td className="cell min-w-36">{t(`fault.${r.type}`)}: {nameOf(r.target)}</td><td className="cell">{hm(r.t)}</td><td className="cell">{after(r.alarm, r.t, 'sim.noAlarm')}</td><td className="cell">{after(r.ack, r.t)}</td><td className="cell">{after(r.act, r.t)}</td><td className="cell">{after(r.clear, r.t)}</td></tr>)}</tbody></table></div></>}
            <h3 className="mb-1 font-semibold">{t('sim.story')}</h3><div className="max-h-80 overflow-auto" tabIndex={0}><EventTable events={d.story} /></div></div>
        </div>
      </Section>
    </div>
  );
}
