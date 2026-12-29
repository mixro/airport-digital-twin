import { Link } from 'react-router';
import { REGISTRY } from '@/seed/registry';
import type { SystemId } from '@/engine/types';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { useAlarms } from './alarms';
import { Spark } from './chart';
import { pointText, Status } from './ui';
import { useTrend } from './useTrend';

/** One value stands for each system page. The trend shows three hours. */
export const SYSTEM_TILES: { page: string; systems: SystemId[]; point: string; label?: string }[] = [
  { page: 'traffic', systems: ['traffic'], point: 'RWY-1.moves', label: 'os.k.traffic' }, { page: 'stands', systems: ['stands'], point: 'GSE-1.standsused' }, { page: 'pax', systems: ['pax'], point: 'BLD-T.people', label: 'os.k.pax' }, { page: 'baggage', systems: ['baggage'], point: 'BHS-1.inside' },
  { page: 'fuel', systems: ['fuel'], point: 'FUEL-1.bar' }, { page: 'electrical', systems: ['electrical'], point: 'MV-A.kw' }, { page: 'agl', systems: ['agl'], point: 'CCR-RE-1.amps' }, { page: 'navaids', systems: ['navaids', 'weather'], point: 'WX-1.vis' },
  { page: 'hvac', systems: ['hvac'], point: 'CHP-1.chws' }, { page: 'water', systems: ['water'], point: 'P-W1.bar' }, { page: 'fire', systems: ['fire'], point: 'FP-1.bar' }, { page: 'rescue', systems: ['rescue'], point: 'CREW-1.category' },
  { page: 'security', systems: ['security'], point: 'SCR-1.calls' }, { page: 'lifts', systems: ['lifts'], point: 'LMS-1.waitW' }, { page: 'it', systems: ['it'], point: 'AODB-1.answer' }, { page: 'energy', systems: ['energy'], point: 'EMS-1.mw' },
  { page: 'cargo', systems: ['cargo', 'landside'], point: 'ROAD-1.roaddelay' }, { page: 'assets', systems: ['core'], point: 'WSH-1.openjobs' },
];
export function SystemTiles() {
  const data = useTrend(SYSTEM_TILES.map((x) => x.point), 3), pts = useTwin((s) => s.snap!.points), alarms = useAlarms();
  return (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">{SYSTEM_TILES.map((x) => { const p = REGISTRY.points.get(x.point)!, on = alarms.filter((a) => a.active && x.systems.includes(REGISTRY.assets.get(a.asset)?.system ?? 'core')), worst = Math.min(9, ...on.map((a) => a.prio)); return (
      <li key={x.page} className="min-w-0"><Link to={`/${x.page}`} data-tile={x.page} className="block h-full rounded-lg border border-line bg-panel2 px-3 py-2 no-underline hover:border-accent" style={worst < 3 ? { borderColor: `var(--${worst === 1 ? 'crit' : 'warn'})` } : undefined}>
        <span className="flex items-start justify-between gap-2 text-sm"><b>{t(`page.${x.page}`)}</b>{on.length ? <Status tone={worst === 1 ? 'crit' : worst === 2 ? 'warn' : 'info'}>{on.length}</Status> : <Status tone="ok"><span className="sr-only">{t('sel.normal')}</span></Status>}</span>
        <span className="block text-sm text-muted">{x.label ? t(x.label) : t(`point.${p.name}`)}</span><span className="block font-semibold">{pointText(x.point, pts[x.point])}</span><Spark v={data[x.point]?.v ?? []} />
      </Link></li>); })}</ul>
  );
}
