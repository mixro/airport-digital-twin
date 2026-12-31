import { reveal } from '../phone';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Box as Cube } from 'lucide-react';
import { REGISTRY } from '@/seed/registry';
import type { SystemId } from '@/engine/types';
import { send, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { AssetPanel } from './asset';
import { LineChart } from './chart';
import { nameOf, Section, Status } from './ui';
import { useTrend } from './useTrend';

/** A line in a diagram. The dashes move with the flow, and stand still when it stops or the twin is paused. */
export function Flow({ d, rate = 1, tone = 'accent', w = 4, dim }: { d: string; rate?: number; tone?: string; w?: number; dim?: boolean }) {
  const paused = useTwin((s) => s.snap?.speed === 0), on = rate > 0.001;
  return <g fill="none" strokeLinejoin="round"><path d={d} stroke="var(--line)" strokeWidth={w + 2} opacity={dim ? 0.5 : 1} />{on && <path d={d} stroke={`var(--${tone})`} strokeWidth={w} className="flow" style={{ ['--d' as string]: `${(2.6 / Math.min(3, Math.max(0.25, rate))).toFixed(2)}s`, animationPlayState: paused ? 'paused' : 'running' }} />}</g>;
}
/** Selects a part of a diagram with mouse, touch or keyboard. */
export function Pick({ id, label, children }: { id: string; label?: string; children: ReactNode }) {
  const select = useTwin((s) => s.select), ref = useRef<SVGGElement>(null), name = label ?? nameOf(id);
  // A person who speaks to the computer says what is on the screen, so the name also holds the visible text.
  useEffect(() => { const g = ref.current!, seen = [...g.querySelectorAll('text')].map((x) => x.textContent).join(' ').trim(), all = !seen || name.includes(seen) ? name : `${name} (${seen})`; if (g.getAttribute('aria-label') !== all) g.setAttribute('aria-label', all); });
  return <g ref={ref} role="button" tabIndex={0} aria-label={name} data-pick={id} style={{ cursor: 'pointer' }} onClick={() => select(id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); } }}>{children}</g>;
}
/** Values, controls and faults of the equipment that the student chose in the diagram. */
export function Selected({ systems, first, className }: { systems: SystemId[]; first: string; className?: string }) {
  const sel = useTwin((s) => s.selected), a = REGISTRY.assets.get(sel ?? ''), id = a && systems.includes(a.system) ? a.id : first;
  const old = useRef(sel);
  useEffect(() => { if (old.current !== sel && sel === id) reveal('selected'); old.current = sel; }, [sel, id]);
  return (
    <Section id="selected" title={nameOf(id)} {...(className ? { className } : {})} tools={<Link className="btn text-sm" to={`/3d?asset=${id}`} onClick={() => useTwin.getState().select(id)}><Cube size={16} aria-hidden />{t('sys.in3d')}</Link>}>
      <p className="mb-2 text-sm text-muted">{t('sys.pick')}</p><AssetPanel id={id} /><Faults id={id} />
    </Section>
  );
}
/** Faults that a student may start on this equipment. */
export function Faults({ id }: { id: string }) {
  const a = REGISTRY.assets.get(id)!, list = useMemo(() => [...REGISTRY.faults.values()].filter((f) => f.kinds.includes(a.kind)), [a]), active = useTwin((s) => s.snap!.faults);
  if (!list.length) return null;
  return (
    <div className="mt-3 text-sm"><h3 className="mb-1 font-semibold text-muted">{t('sys.fault')}</h3>
      <ul className="space-y-1">{list.map((f) => { const on = active.find((x) => x.active && x.type === f.type && x.target === id); return (
        <li key={f.type} className="flex flex-wrap items-center gap-2"><span className="mr-auto first-letter:uppercase">{t(`fault.${f.type}`)}</span>{on && <Status tone={on.work ? 'info' : 'warn'}>{t(on.work ? 'mt.planned' : 'sys.running')}</Status>}<button className="btn min-h-8 text-sm" onClick={() => void (on ? send('fault.clear', id, { type: f.type }) : send('fault.add', id, { type: f.type }))}>{t(on ? 'sys.clear' : 'sys.start')}</button></li>); })}</ul>
    </div>
  );
}
/** Trend of up to four points with the same unit. The student can choose the group. */
export function TrendBlock({ groups, hours = 3 }: { groups: { name: string; ids: string[] }[]; hours?: number }) {
  const [i, setI] = useState(0), g = groups[i] ?? groups[0]!, data = useTrend(g.ids, hours), d = REGISTRY.points.get(g.ids[0]!)!;
  const same = new Set(g.ids.map((x) => REGISTRY.points.get(x)!.name)).size === 1;
  return (
    <div>{groups.length > 1 && <label className="mb-2 flex items-center gap-2 text-sm"><span className="text-muted">{t('sys.trendPick')}</span><select className="field text-sm" value={i} onChange={(e) => setI(Number(e.target.value))}>{groups.map((x, k) => <option key={x.name} value={k}>{x.name}</option>)}</select></label>}
      <LineChart unit={d.unit} digits={d.digits ?? 1} series={g.ids.map((id) => { const q = REGISTRY.points.get(id)!; return { name: same ? nameOf(q.asset) : t(`point.${q.name}`), t: data[id]?.t ?? [], v: data[id]?.v ?? [] }; })} />
    </div>
  );
}
