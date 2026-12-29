import { Link } from 'react-router';
import type { NavState } from '@/engine/systems/navaids';
import type { PaxView } from '@/engine/systems/pax';
import type { WeatherState } from '@/engine/systems/weather';
import type { AlarmState, FaultState, SystemId } from '@/engine/types';
import { cutoff, notReady } from '@/engine/systems/cargo';
import { GONE } from '@/engine/flights';
import { CARGO } from '@/seed/cargo';
import { REGISTRY } from '@/seed/registry';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { CmdButton } from './asset';
import { useCargo } from './cargo';
import { useTraffic } from './flight';
import { canRepair, RepairButton, useMaint } from './maint';
import { mainSource, usePower } from './power';
import { usePunctuality } from './punctuality';
import { nameOf, prioTone, Status, type Tone } from './ui';
import { useEffect, useMemo, useState } from 'react';

/** The page that belongs to a system. */
export const SYSTEM_PATH: Record<SystemId, string> = { traffic: '/traffic', agl: '/agl', navaids: '/navaids', weather: '/navaids', stands: '/stands', pax: '/pax', baggage: '/baggage', fuel: '/fuel', electrical: '/electrical', hvac: '/hvac', water: '/water', fire: '/fire', rescue: '/rescue', security: '/security', lifts: '/lifts', it: '/it', energy: '/energy', cargo: '/cargo', landside: '/cargo', core: '/assets' };

const count = (list: AlarmState[]) => { const on = list.filter((a) => a.active); return { active: on.length, by: [1, 2, 3, 4].map((p) => on.filter((a) => a.prio === p).length), worst: Math.min(9, ...on.map((a) => a.prio)) }; };
/** The header, the overview and the reports all count alarms here. */
export function useAlarmCount() { const list = useTwin((s) => s.snap?.alarms); return useMemo(() => count(list ?? []), [list]); }

/** All status figures of the airport. Every page that shows one of them takes it from here. */
export function useStatus() {
  const tr = useTraffic(), nav = useMod<NavState>('navaids'), wx = useMod<WeatherState>('weather'), pw = usePower(), al = useAlarmCount(), p = usePunctuality(), pts = useTwin((s) => s.snap?.points), val = (id: string) => pts?.[id]?.v ?? 0;
  const source = pw ? mainSource(pw) : undefined, cat = nav?.cat[tr?.rwy.use ?? '09'] ?? 0, wait = Math.max(val('SEC-W.wait'), val('SEC-E.wait'));
  const state: { key: 'normal' | 'watch' | 'disrupted' | 'closed'; tone: Tone } = tr?.rwy.closedBy ? { key: 'closed', tone: 'crit' } : al.by[0]! > 0 || p.pct < 70 || (source && source.tone !== 'ok') ? { key: 'disrupted', tone: 'warn' } : al.by[1]! + al.by[2]! > 0 ? { key: 'watch', tone: 'info' } : { key: 'normal', tone: 'ok' };
  return { state, tr, wx, cat, source, alarms: al, punct: p, wait, val, fireCat: val('CREW-1.category') };
}

export interface Decision { key: string; prio: number; title: string; text?: string; path: string; act?: React.ReactNode; since: number }
/** Everything that waits for a person, the most important first. */
export function useDecisions(): Decision[] {
  const alarms = useTwin((s) => s.snap!.alarms), faults = useTwin((s) => s.snap!.faults), now = useTwin((s) => s.snap!.t), mt = useMaint(), tr = useTraffic(), pax = useMod<PaxView>('pax'), cg = useCargo();
  const out: Decision[] = [], used = new Set<string>();
  const why = (a: AlarmState): FaultState | undefined => faults.find((f) => f.active && !f.work && f.ev !== undefined && (f.ev === a.root || f.target === a.asset));
  // One entry for each cause. The most serious alarm gives it its name.
  for (const a of [...alarms].filter((x) => x.active && x.shelvedUntil === undefined).sort((x, y) => x.prio - y.prio || x.since - y.since)) {
    const f = why(a), k = f ? `f${f.id}` : `r${a.root}`; if (used.has(k)) continue; used.add(k); if (!f && a.prio === 4) continue;
    const id = f?.target ?? a.asset, sys = REGISTRY.assets.get(id)?.system ?? 'core', repair = f ? canRepair(f.type) : false, job = mt?.wo.some((w) => w.asset === id && w.st !== 'done');
    out.push({ key: k, prio: a.prio, title: t(`alarm.${a.code}`), text: f && f.target !== a.asset ? `${nameOf(a.asset)}. ${t('why.root')}: ${nameOf(id)}` : nameOf(a.asset), path: SYSTEM_PATH[sys], since: a.since,
      act: repair || job ? <RepairButton id={id} /> : f?.type === 'road_accident' ? <CmdButton type="road.clear" target="ROAD-1">{t('ls.tow')}</CmdButton> : f && ['rwy_disabled', 'twy_blocked'].includes(f.type) ? <CmdButton type="rwy.recover" target="RWY-1">{t('cmd.rwy.recover')}</CmdButton> : f && ['rwy_debris', 'rwy_birds'].includes(f.type) ? <CmdButton type="rwy.inspect" target="RWY-1">{t('os.inspect')}</CmdButton> : undefined });
  }
  for (const f of Object.values(tr?.flights ?? {})) {
    const A = pax?.acc[f.id], miss = A ? A.bk - A.ab - A.ms : 0;
    if (A && !A.closed && now > f.std - 240 && f.tasks?.find((x) => x.k === 'board')?.st === 1 && miss > 0 && miss <= 25) out.push({ key: `p${f.id}`, prio: 3, title: `${f.depNo}: ${t('os.missing', { n: miss })}`, path: `/flights?f=${f.id}`, since: f.std, act: <><CmdButton type="pax.wait" target={f.id} args={{ min: 10 }}>{t('os.waitPax')}</CmdButton><CmdButton type="pax.close" target={f.id}>{t('os.closeGate')}</CmdButton></> });
    const late = cg && f.cargo && cg.seen[f.id] && !GONE.includes(f.st) && !f.aobt ? notReady(cg, f.id) : 0;
    if (cg && late > CARGO.freighter * 0.2 && cutoff(f) - now < 1800) out.push({ key: `c${f.id}`, prio: 3, title: `${f.depNo}: ${t('os.cargoLate', { n: late })}`, path: '/cargo', since: cutoff(f), act: <><CmdButton type="cargo.first" target={f.id}>{t('cg.first')}</CmdButton><CmdButton type="cargo.wait" target={f.id}>{t('cg.wait')}</CmdButton></> });
  }
  return out.sort((a, b) => a.prio - b.prio || a.since - b.since);
}
export function Decisions() {
  const list = useDecisions(), [all, setAll] = useState(false);
  if (!list.length) return <p className="text-sm"><Status tone="ok">{t('os.calm')}</Status></p>;
  return (
    <div className="text-sm"><p className="mb-1 text-muted">{t('os.decideHelp')}</p>
      <ul>{list.slice(0, all ? 60 : 6).map((d) => (
        <li key={d.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2"><div className="min-w-40 flex-1"><Status tone={prioTone(d.prio as 1)}>{d.title}</Status>{d.text && <div className="text-muted">{d.text}</div>}</div>
          <div className="flex flex-wrap items-center gap-2">{d.act}<Link className="btn text-sm" to={d.path}>{t('os.go')}</Link></div></li>))}</ul>
      {!all && list.length > 6 && <button className="mt-2 text-accent underline underline-offset-2" onClick={() => setAll(true)}>{t('sel.more', { n: list.length - 6 })}</button>}</div>
  );
}
/** Refreshes slow data, for example the records, about every 30 simulated seconds and at most once a second. */
export function useSlow(every = 30) { const k = useTwin((s) => Math.floor((s.snap?.t ?? 0) / Math.max(every, s.snap?.speed ?? 1))), [v, set] = useState(k); useEffect(() => { const h = setTimeout(() => set(k), 300); return () => clearTimeout(h); }, [k]); return v; }
