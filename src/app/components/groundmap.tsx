import { memo } from 'react';
import type { TrafficState } from '@/engine/systems/traffic';
import { PARKED, type Flight } from '@/engine/flights';
import { getPath, poseAt } from '@/engine/motion';
import { AIRLINE, TYPES } from '@/seed/fleet';
import { BUILDINGS, RUNWAY, STANDS, TAXI_EDGES, TAXI_NODE } from '@/seed/site';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { usePhone } from '../phone';
import { nameOf } from './ui';
import { Diagram } from './diagram';
import { useWidth } from './chart';
import { flightNo } from './flight';

const Fixed = memo(function Fixed({ fs, stands }: { fs: number; stands: boolean }) {
  return (
    <g>
      {BUILDINGS.map((b) => <rect key={b.id} x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill="var(--panel2)" stroke="var(--line)" strokeWidth={fs * 0.08} />)}
      <rect x={-RUNWAY.half} y={-22} width={RUNWAY.length} height={45} fill="var(--off)" opacity={0.55} /><line x1={-1700} x2={1700} y1={0} y2={0} stroke="var(--ink)" strokeWidth={4} strokeDasharray="50 30" />
      <text x={-1790} y={-34} fontSize={fs * 1.3} fontWeight={700}>09</text><text x={1790} y={-34} fontSize={fs * 1.3} fontWeight={700} textAnchor="end">27</text>
      {stands && STANDS.map((s) => <text key={s.id} x={s.nose[0] + s.heading[0] * (Math.min(fs, 18) * 0.75)} y={s.nose[1] + fs * 0.3 + s.heading[1] * fs} fontSize={Math.min(fs, 18) * 0.9} textAnchor="middle" fill="var(--muted)">{s.id}</text>)}
    </g>
  );
});
export type MapArea = 'all' | 'apron';
/** Live map of the runway, taxiways and stands. */
export function GroundMap({ tr, area, onFlight }: { tr: TrafficState; area: MapArea; onFlight?: (f: Flight) => void }) {
  const [box, w] = useWidth<HTMLDivElement>(), select = useTwin((s) => s.select), selected = useTwin((s) => s.selected), now = useTwin((s) => s.snap!.t), faults = useTwin((s) => s.snap!.faults);
  const k = usePhone() ? (area === 'all' ? 2 : 1.5) : 1;
  const [x0, z0, W, H] = area === 'all' ? [-1950, -160, 3900, 900] : [-480, 130, 960, 500], fs = Math.min(area === 'all' ? 95 : 34, (W / (w * k)) * 12.5);
  const shut = new Set([...tr.closed, ...faults.filter((f) => f.active && f.target.startsWith('TWY-')).map((f) => f.target.slice(4))]);
  const shutRwy = tr.rwy.closedBy !== undefined;
  return (
    <div ref={box}>
      <Diagram w={W} h={H} label={t('tf.map')} height={520} start={k} middle>
        <g transform={`translate(${-x0} ${-z0})`}>
          <Fixed fs={fs} stands={area === 'apron'} />
          {shutRwy && <rect x={-RUNWAY.half} y={-26} width={RUNWAY.length} height={53} fill="none" stroke="var(--crit)" strokeWidth={fs * 0.35} strokeDasharray={`${fs} ${fs * 0.6}`} />}
          {TAXI_EDGES.map((e) => {
            const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!, id = `TWY-${e.id}`, stand = e.name.startsWith('Stand'), by = tr.occ[e.id], off = shut.has(e.id), p = [[a.x, a.z], ...(e.curve ?? []), [b.x, b.z]].map((q) => q.join(',')).join(' ');
            const col = off ? 'var(--crit)' : selected === id ? 'var(--ink)' : by ? 'var(--accent)' : 'var(--line)';
            return <g key={e.id} {...(stand ? {} : { role: 'button', tabIndex: 0, 'aria-label': `${nameOf(id)}: ${off ? t('st.closed') : by ? t('tf.occ', { no: by }) : t('tf.free')}`, onClick: () => select(id), onKeyDown: (k: React.KeyboardEvent) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); select(id); } }, style: { cursor: 'pointer' } })}>
              <polyline points={p} fill="none" stroke={col} strokeWidth={area === 'all' ? 17 : 9} strokeDasharray={off ? `${fs * 0.5} ${fs * 0.4}` : undefined} strokeLinecap="round" /><polyline points={p} fill="none" stroke="transparent" strokeWidth={area === 'all' ? 50 : 24} /></g>;
          })}
          {area === 'all' && ['A', 'B'].map((n) => <text key={n} x={-1080} y={n === 'A' ? 180 - fs * 0.4 : 280 - fs * 0.4} fontSize={fs} fill="var(--muted)">{n}</text>)}
          {Object.values(tr.flights).filter((f) => f.m).map((f) => {
            const T = TYPES[f.type]!, po = poseAt(f.m!, now, T.ng + T.wheelbase, f.m!.p.startsWith('P|')), parked = PARKED.includes(f.st), k = area === 'all' ? 1.9 : 1.1;
            if (Math.abs(po.x) > 2100 || Math.abs(po.z) > 2000) return null;
            const c = AIRLINE.get(f.airline)!, L = T.len * k, warn = f.hold || f.why === 'twy_closed';
            return (
              <g key={f.id} transform={`translate(${po.x} ${po.z})`} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${flightNo(f)}: ${t(`fs.${f.st}`)}`} onClick={() => onFlight?.(f)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFlight?.(f); } }}>
                <g transform={`rotate(${(-po.yaw * 180) / Math.PI}) scale(${L / 40})`}><path d="M0 0 L-4 -2.2 L-14 -2.2 L-24 -18 L-28 -18 L-23 -2.2 L-34 -2 L-39 -7.5 L-41 -7.5 L-39 0 L-41 7.5 L-39 7.5 L-34 2 L-23 2.2 L-28 18 L-24 18 L-14 2.2 L-4 2.2 Z" fill={selected === f.id ? 'var(--ink)' : c.accent} stroke="var(--bg)" strokeWidth={1} /></g>
                {(!parked || area === 'apron') && <text x={0} y={-fs * 0.9} fontSize={fs} textAnchor="middle" fontWeight={600} stroke="var(--panel)" strokeWidth={fs * 0.28} paintOrder="stroke" fill={warn ? 'var(--warn)' : 'var(--ink)'}>{warn ? '⚠ ' : ''}{flightNo(f)}</text>}
              </g>
            );
          })}
        </g>
      </Diagram>
    </div>
  );
}

/** The final approach from the side: who is where and how much distance the next aircraft must keep. */
export function FinalView({ tr, need }: { tr: TrafficState; need: (lead: string, follow: string) => number }) {
  const [box, w] = useWidth<HTMLDivElement>(), H = 170, L = 26, R = 40, X = (nm: number) => w - R - ((w - L - R) * nm) / 12, Y = (nm: number) => H - 26 - (H - 60) * (nm / 12);
  const list = Object.values(tr.flights).filter((f) => f.st === 'final').map((f) => ({ f, nm: Math.max(0, (getPath(f.m!.p).mark.thr! - f.m!.s) / 1852) })).sort((a, b) => a.nm - b.nm);
  return (
    <div ref={box}>
      <svg width={w} height={H} role="img" aria-label={t('tf.radar')} className="block" fontSize={12} fill="var(--ink)">
        <line x1={L} x2={w - R} y1={Y(12)} y2={Y(0)} stroke="var(--line)" strokeWidth={2} strokeDasharray="6 5" /><rect x={w - R} y={H - 28} width={R - 4} height={5} fill="var(--off)" />
        {[0, 2, 4, 6, 8, 10, 12].map((n) => <g key={n}><line x1={X(n)} x2={X(n)} y1={H - 26} y2={H - 20} stroke="var(--muted)" /><text x={X(n)} y={H - 6} textAnchor="middle" fill="var(--muted)">{n}{n === 12 ? ' NM' : ''}</text></g>)}
        {list.map(({ f, nm }, i) => {
          const lead = list[i - 1], sep = lead ? need(TYPES[lead.f.type]!.wake, TYPES[f.type]!.wake) : 0, gap = lead ? nm - lead.nm : 0;
          return <g key={f.id}>{lead && <g><rect x={X(Math.min(12, lead.nm + sep))} y={Y(lead.nm) - 3} width={Math.max(0, X(lead.nm) - X(Math.min(12, lead.nm + sep)))} height={6} rx={3} fill="var(--warn)" opacity={0.55} /><text x={(X(lead.nm) + X(nm)) / 2} y={H - 34} textAnchor="middle" fill="var(--muted)">{t('tf.gap', { gap: gap.toFixed(1), need: sep })}</text></g>}
            <path transform={`translate(${X(nm)} ${Y(nm)})`} d="M8 0 L-7 -5 L-4 0 L-7 5 Z" fill={AIRLINE.get(f.airline)!.accent} stroke="var(--bg)" /><text x={Math.min(w - 42, Math.max(42, X(nm)))} y={Y(nm) - 12} textAnchor="middle" fontWeight={600}>{f.arrNo} ({TYPES[f.type]!.wake})</text></g>;
        })}
        {!list.length && <text x={w / 2} y={24} textAnchor="middle" fill="var(--muted)">{t('tf.nofinal')}</text>}
      </svg>
    </div>
  );
}
