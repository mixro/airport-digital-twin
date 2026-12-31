import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleCheck, CircleSlash, OctagonAlert, TriangleAlert, Info } from 'lucide-react';
import { create } from 'zustand';
import { usePrefs } from '@/twin/prefs';
import { t, assetName } from '@/i18n';
import { bagTag } from '@/seed/baggage';
import { REGISTRY } from '@/seed/registry';
import type { PointValue, Priority } from '@/engine/types';
import { useTwin } from '@/twin/store';
import type { TrafficState } from '@/engine/systems/traffic';

/** Name of an asset, an aircraft, a vehicle or a stand. */
export function nameOf(id: string): string {
  const a = REGISTRY.assets.get(id);
  if (a) return assetName(a, id);
  const [k, x, n] = id.split('-');
  if (k === 'AC') { const f = (useTwin.getState().snap?.mods.traffic as TrafficState | undefined)?.flights[id]; return f ? (f.aibt ? f.depNo : f.arrNo) : id; }
  if (k === 'VH') return `${t(`veh.${x}`)} ${n}`;
  if (k === 'BG') return `${t('bg.one')} ${bagTag(Number(x))}`;
  if (k === 'PX') return t('pers.title');
  if (k === 'ALARM' || !id.includes('/')) return id;
  const [code, asset] = id.split('/'); // an alarm key
  return `${t(`alarm.${code}`)}, ${nameOf(asset ?? '')}`;
}

const PageCtx = createContext<{ page: string; register(id: string): void }>({ page: '', register: () => {} });

/** Page frame: title, Collapse all and Expand all. Section state is remembered for each page. */
export function Page({ id, title, children, tools }: { id: string; title?: string; children: ReactNode; tools?: ReactNode }) {
  const set = usePrefs((s) => s.set);
  const [ids] = useState(() => new Set<string>());
  useEffect(() => { document.title = `${title ?? t(`page.${id}`)} · MR0`; }, [id, title]);
  const all = (v: boolean) => { const c = { ...usePrefs.getState().collapsed }; for (const s of ids) c[`${id}/${s}`] = v; set({ collapsed: c }); };
  return (
    <PageCtx.Provider value={{ page: id, register: (s) => { ids.add(s); } }}>
      <div className="mx-auto w-full max-w-[1800px] p-3 md:p-4">
        <header className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 max-md:flex-nowrap max-md:gap-x-2">
          <h1 className="min-w-0 text-xl leading-tight font-semibold">{title ?? t(`page.${id}`)}</h1>
          {tools}
          <div className="noprint ml-auto flex shrink-0 gap-2 max-md:gap-1">
            <button className="btn text-sm max-md:border-line max-md:px-2.5" aria-label={t('sec.collapseAll')} title={t('sec.collapseAll')} onClick={() => all(true)}><ChevronsDownUp size={18} aria-hidden className="md:hidden" /><span className="max-md:hidden">{t('sec.collapseAll')}</span></button>
            <button className="btn text-sm max-md:border-line max-md:px-2.5" aria-label={t('sec.expandAll')} title={t('sec.expandAll')} onClick={() => all(false)}><ChevronsUpDown size={18} aria-hidden className="md:hidden" /><span className="max-md:hidden">{t('sec.expandAll')}</span></button>
          </div>
        </header>
        {children}
      </div>
    </PageCtx.Provider>
  );
}

export function Section({ id, title, children, tools, className = '' }: { id: string; title: string; children: ReactNode; tools?: ReactNode; className?: string }) {
  const { page, register } = useContext(PageCtx);
  const key = `${page}/${id}`;
  const closed = usePrefs((s) => s.collapsed[key] ?? false);
  const set = usePrefs((s) => s.set);
  useEffect(() => register(id), [id, register]);
  return (
    <section data-section={id} className={`min-w-0 rounded-lg border border-line bg-panel ${className}`}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <h2 className="min-w-0 text-base font-semibold">
          <button className="sechead flex items-center gap-1 text-left" aria-expanded={!closed} onClick={() => set({ collapsed: { ...usePrefs.getState().collapsed, [key]: !closed } })}>
            {closed ? <ChevronRight size={18} aria-hidden className="shrink-0" /> : <ChevronDown size={18} aria-hidden className="shrink-0" />}{title}
          </button>
        </h2>
        {!closed && tools && <div className="noprint ml-auto flex flex-wrap items-center gap-2">{tools}</div>}
      </div>
      {!closed && <div className="px-3 pb-3">{children}</div>}
    </section>
  );
}

export type Tone = 'ok' | 'warn' | 'crit' | 'off' | 'info';
const TONE = { ok: 'text-ok', warn: 'text-warn', crit: 'text-crit', off: 'text-off', info: 'text-accent' } as const;
const ICON = { ok: CircleCheck, warn: TriangleAlert, crit: OctagonAlert, off: CircleSlash, info: Info } as const;
/** A state is always an icon and a word, never a colour alone. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  const I = ICON[tone];
  return <span className={`inline-flex items-center gap-1 font-semibold ${TONE[tone]}`}><I size={16} aria-hidden className="shrink-0" />{children}</span>;
}
export const prioTone = (p: Priority): Tone => (p === 1 ? 'crit' : p === 2 ? 'warn' : p === 3 ? 'info' : 'off');

export function fmt(v: number, digits = 1): string {
  return v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function pointText(id: string, p: PointValue | undefined): string {
  const d = REGISTRY.points.get(id);
  if (!p || !d) return '–';
  if (d.type === 'DI' || d.type === 'DO') return p.v ? t('c.on') : t('c.off');
  return `${fmt(p.v, d.digits ?? 1)}${d.unit ? ` ${d.unit}` : ''}`;
}
/** Source and quality of a reading. */
export function Provenance({ id }: { id: string }) {
  const q = useTwin((s) => s.snap?.points[id]?.q ?? 'stale');
  const d = REGISTRY.points.get(id);
  return <span className={`text-xs whitespace-nowrap ${q === 'good' ? 'text-muted' : 'font-semibold text-warn'}`}>{q === 'good' ? '' : '⚠ '}{t(`src.${d?.source ?? 'simulated'}`)}, {t(`q.${q}`)}</span>;
}
/** The reading whose way from the sensor to the screen is open. */
export const useTrace = create<{ id: string | null; open(id: string | null): void }>((set) => ({ id: null, open: (id) => set({ id }) }));
export function PointList({ ids }: { ids: string[] }) {
  const trace = useTrace((s) => s.open);
  const points = useTwin((s) => s.snap?.points);
  const level = usePrefs((s) => s.level);
  return (
    <table className="text-sm">
      <tbody>
        {ids.filter((id) => (REGISTRY.points.get(id)?.tech ?? 1) <= level).map((id) => {
          const d = REGISTRY.points.get(id)!;
          return (
            <tr key={id}>
              <td className="cell"><button className="text-left underline decoration-dotted underline-offset-4 hover:text-accent" title={t('trace.open')} onClick={() => trace(id)}>{t(`point.${d.name}`)}</button></td>
              <td className="cell text-right font-semibold whitespace-nowrap">{pointText(id, points?.[id])}</td>
              <td className="cell"><Provenance id={id} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
export function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2">
      <div className="text-sm text-muted">{label}</div>
      <div className="text-lg font-semibold break-words">{tone ? <Status tone={tone}>{value}</Status> : value}</div>
      {sub && <div className="text-sm text-muted">{sub}</div>}
    </div>
  );
}
export function Labeled({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return <label className="flex min-w-0 flex-col gap-1 text-sm"><span className="text-muted">{label}</span>{children}{help && <span className="text-xs text-muted">{help}</span>}</label>;
}
