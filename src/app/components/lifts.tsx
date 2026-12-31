import { useState } from 'react';
import type { LiftsState } from '@/engine/systems/lifts';
import type { AssetDef } from '@/engine/types';
import { LIFT_DEFS, LIFT_GROUPS, MOVERS } from '@/seed/lifts';
import { LEVELS, type Level } from '@/seed/site';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';

export const useLifts = () => useMod<LiftsState>('lifts');
const LV: Level[] = ['L2', 'L1', 'L0', 'B1'], Y = (y: number) => 78 + ((12 - y) / 6) * 104;
const tone = (st: string): Tone => (st === 'stuck' ? 'crit' : st === 'recall' || st === 'lower' ? 'warn' : st === 'off' ? 'off' : 'ok');
const Person = ({ x, y }: { x: number; y: number }) => <g fill="var(--ink)"><circle cx={x} cy={y - 21} r={4} /><path d={`M${x - 5} ${y}v-15h10v15Z`} /></g>;
/** All lifts in their shafts, with the people who wait on each floor. */
export function Shafts() {
  const s = useLifts(), sel = useTwin((x) => x.selected); if (!s) return null;
  const gx: Record<string, number> = { W: 130, E: 450, PA: 770, PB: 980 };
  return (
    <Diagram w={1180} h={450} label={t('lf.shaft')}>
      {LV.map((l) => <g key={l}><path d={`M0 ${Y(LEVELS[l]) + 26}H1180`} stroke="var(--line)" strokeDasharray="3 5" /><text x={6} y={Y(LEVELS[l]) + 16} fontSize={15} fill="var(--muted)">{t(`lf.floor.${l}`)}</text></g>)}
      {LIFT_GROUPS.map((g) => { const ds = LIFT_DEFS.filter((d) => d.group === g), x0 = gx[g]!; return (
        <g key={g}><text x={x0} y={24} fontSize={16} fontWeight={700}>{t(`lf.g.${g}`)}</text>
          {ds[0]!.floors.map((l) => { const n = s.q[g]!.filter((c) => c.a === l).reduce((a, c) => a + c.n, 0); return <g key={l}>{Array.from({ length: Math.min(n, 5) }, (_, i) => <Person key={i} x={x0 + ds.length * 82 + 8 + i * 13} y={Y(LEVELS[l]) + 26} />)}{n > 5 && <text x={x0 + ds.length * 82 + 74} y={Y(LEVELS[l]) + 18} fontSize={14}>+{n - 5}</text>}</g>; })}
          {ds.map((d, i) => { const l = s.l[d.id]!, x = x0 + i * 82, top = Y(LEVELS[d.floors[d.floors.length - 1]!]) - 30, bot = Y(LEVELS[d.floors[0]!]) + 26, y = Y(l.y), n = l.in.reduce((a, c) => a + c.n, 0), c = { ok: 'var(--accent)', warn: 'var(--warn)', crit: 'var(--crit)', off: 'var(--off)', info: 'var(--accent)' }[tone(l.st)], open = l.door * 15; return (
            <Pick key={d.id} id={d.id} label={`${nameOf(d.id)}: ${t(`lf.st.${l.out && l.st === 'idle' ? 'out' : l.st}`)}`}><rect x={x} y={top} width={66} height={bot - top} rx={4} fill="var(--panel2)" stroke={sel === d.id ? 'var(--accent)' : 'var(--line)'} strokeWidth={sel === d.id ? 3.5 : 1.5} /><path d={`M${x + 33} ${top}V${y - 26}`} stroke="var(--muted)" strokeWidth={1.5} />
              <g style={{ transform: `translateY(${y}px)`, transition: 'transform 0.9s linear' }}><rect x={x + 6} y={-26} width={54} height={50} rx={3} fill="var(--panel)" stroke={c} strokeWidth={3} /><path d={`M${x + 9} -22h${24 - open}v43h${open - 24}ZM${x + 57} -22h${open - 24}v43h${24 - open}Z`} fill={c} opacity={0.35} />{n > 0 && <text x={x + 33} y={6} textAnchor="middle" fontSize={18} fontWeight={700}>{n}</text>}{Math.abs(l.v) > 0.05 && <path d={l.v > 0 ? `M${x + 26} -30h14l-7-9Z` : `M${x + 26} 29h14l-7 9Z`} fill={c} />}</g>
              <text x={x + 33} y={bot + 20} textAnchor="middle" fontSize={14}>{d.id}</text></Pick>); })}
        </g>); })}
    </Diagram>
  );
}
export function Belts() {
  const s = useLifts(), select = useTwin((x) => x.select); if (!s) return null;
  const det = [s.out.includes('1') && 'lf.detour1', s.out.includes('2') && 'lf.detour2', /[a-d]/.test(s.out) && 'lf.detourW'].filter((x): x is string => !!x);
  return <div className="text-sm"><div className="mb-2 rounded border border-line bg-panel2 px-3 py-2"><b>{t('lf.detour')}: </b>{det.length ? det.map((d) => t(d)).join(' ') : t('lf.noDetour')}</div><div className="overflow-x-auto"><table className="cards w-full"><thead><tr className="text-left text-muted">{['lf.belt', 'lf.dir', 'lf.state', 'point.speed', 'point.load', ''].map((k, i) => <th key={i} className="cell font-medium">{k && t(k)}</th>)}</tr></thead><tbody>{MOVERS.map((d) => { const m = s.m[d.id]!, still = m.v < 0.02; return (
    <tr key={d.id}><td className="cell"><button className="text-left underline underline-offset-2" onClick={() => select(d.id)}>{nameOf(d.id)}</button></td><td className="cell">{t(`lf.${m.dir}`)}</td><td className="cell"><Status tone={still ? (m.why === 'person' ? 'off' : 'crit') : 'ok'}>{t(still ? 'lf.stopped' : m.v < 0.3 ? 'lf.slow' : 'lf.runs')}</Status></td><td className="cell">{fmt(m.v, 2)} m/s</td><td className="cell">{fmt(still ? 0 : m.load, 0)}%</td><td className="cell"><BeltButtons id={d.id} /></td></tr>); })}</tbody></table></div></div>;
}
function BeltButtons({ id }: { id: string }) { const m = useLifts()?.m[id]; if (!m) return null; return <span className="flex gap-1"><CmdButton type="belt.run" target={id} args={{ on: !m.on }}>{t(m.on ? 'lf.stop' : 'lf.start')}</CmdButton><CmdButton type="belt.turn" target={id} disabled={m.v > 0}>{t('lf.turn')}</CmdButton></span>; }
const LiftPanel = ({ asset }: { asset: AssetDef }) => {
  const l = useLifts()?.l[asset.id], d = LIFT_DEFS.find((x) => x.id === asset.id)!, [a, setA] = useState<Level>('L0'), [b, setB] = useState<Level>('L1'); if (!l) return null;
  const n = l.in.reduce((x, c) => x + c.n, 0), pick = (v: Level, set: (x: Level) => void, name: string) => <select aria-label={name} className="field text-sm" value={v} onChange={(e) => set(e.target.value as Level)}>{d.floors.map((f) => <option key={f} value={f}>{t(`lf.floor.${f}`)}</option>)}</select>;
  return <div className="space-y-2"><div className="flex flex-wrap gap-3"><Status tone={tone(l.st)}>{t(`lf.st.${l.out && l.st === 'idle' ? 'out' : l.st}`)}</Status><span>{t('lf.inside', { n })}</span></div><div className="flex flex-wrap items-center gap-2">{t('lf.from')}{pick(a, setA, t('lf.from'))}{t('lf.to')}{pick(b, setB, t('lf.to'))}<button className="btn text-sm" disabled={a === b} onClick={() => void send('lift.call', asset.id, { from: a, to: b })}>{t('lf.call')}</button></div><div className="flex flex-wrap gap-2"><CmdButton type="lift.service" target={asset.id} args={{ on: !!l.out }}>{t(l.out ? 'lf.in' : 'lf.out')}</CmdButton>{l.st === 'stuck' && <CmdButton type="lift.free" target={asset.id}>{t('lf.free')}</CmdButton>}</div></div>;
};
const BeltPanel = ({ asset }: { asset: AssetDef }) => { const m = useLifts()?.m[asset.id]; return m ? <div className="flex flex-wrap items-center gap-3"><Status tone={m.v > 0.02 ? 'ok' : 'off'}>{t(m.v > 0.02 ? 'lf.runs' : 'lf.stopped')}: {t(`lf.${m.dir}`)}</Status><BeltButtons id={asset.id} /></div> : null; };
ASSET_PANELS.lift = LiftPanel; ASSET_PANELS.escalator = BeltPanel; ASSET_PANELS.movingwalk = BeltPanel;
