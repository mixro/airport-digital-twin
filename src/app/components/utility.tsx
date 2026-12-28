import type { UtilityState } from '@/engine/systems/utility';
import type { HvacState } from '@/engine/systems/hvac';
import type { AssetDef } from '@/engine/types';
import { BLOWERS, BOOSTERS, SEWAGE, WATER } from '@/seed/utility';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { Flow, Pick } from './system';
import { fmt, nameOf, Status } from './ui';

export const useUtility = () => useMod<UtilityState>('utility');
export function WaterDiagram() {
  const s = useUtility(), hv = useMod<HvacState>('hvac'), sel = useTwin((x) => x.selected), fire = useMod<{ tank: number }>('fire'); if (!s) return null;
  const ring = (id: string, bad = false) => ({ stroke: sel === id ? 'var(--accent)' : bad ? 'var(--crit)' : 'var(--line)', strokeWidth: sel === id || bad ? 3.5 : 1.5 }), f = s.tank / (2 * WATER.tank), out = Object.values(s.use).reduce((a, b) => a + b, 0), k = (v: number) => Math.min(3, v / 25);
  const tank = (id: string, x: number, y: number, w: number, h: number, v: number, c: string, name: string, bad = false) => <Pick id={id} label={`${nameOf(id)}: ${fmt(v * 100, 0)} %`}><rect x={x} y={y} width={w} height={h} rx={6} fill="var(--panel2)" {...ring(id, bad)} /><rect x={x + 3} y={y + 3 + (h - 6) * (1 - Math.min(1, v))} width={w - 6} height={(h - 6) * Math.min(1, v)} rx={4} fill={c} opacity={0.75} /><text x={x + w / 2} y={y + h / 2 + 6} textAnchor="middle" fontSize={17} fontWeight={700} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{fmt(v * 100, 0)} %</text><text x={x + w / 2} y={y - 8} textAnchor="middle" fontSize={14}>{name}</text></Pick>;
  const pump = (id: string, x: number, y: number) => { const on = s.pumps[id]!.on; return <Pick key={id} id={id} label={`${nameOf(id)}: ${t(on ? 'c.on' : 'c.off')}`}><circle cx={x} cy={y} r={17} fill={on ? 'var(--ok)' : 'var(--panel2)'} {...ring(id)} /><path d={`M${x - 6} ${y - 8}l13 8-13 8Z`} fill={on ? 'var(--bg)' : 'var(--off)'} /><text x={x} y={y + 33} textAnchor="middle" fontSize={13}>{id}</text></Pick>; };
  const users = [['toilets', s.use.toilets], ['kitchen', s.use.kitchen], ['aircraft', s.use.aircraft], ['cooling', s.use.cooling], ['fire', s.use.fire], ['leak', s.use.leak]] as const;
  return (
    <Diagram w={1140} h={520} label={t('wa.diagram')}>
      <Pick id="WIN-1"><rect x={10} y={92} width={104} height={62} rx={6} fill="var(--panel2)" {...ring('WIN-1', s.inq < 0.1 && s.fill)} /><text x={62} y={118} textAnchor="middle" fontSize={15} fontWeight={700}>{t('wa.city')}</text><text x={62} y={140} textAnchor="middle" fontSize={15}>{fmt(s.inq, 0)} m³/h</text></Pick>
      <Flow d="M114 123H180" rate={k(s.inq)} tone="s1" /><Flow d="M260 123H300" rate={k(out)} tone="s1" />{tank('WT-1', 180, 66, 78, 116, f, 'var(--s1)', 'WT-1')}{tank('WT-2', 300, 66, 78, 116, f, 'var(--s1)', 'WT-2')}
      <Flow d="M378 123H430V63H470M430 123H470M430 123V183H470" rate={k(out)} tone="s1" />{BOOSTERS.map((id, i) => pump(id, 490, 63 + i * 60))}<Flow d="M508 63H560V123M508 123H560M508 183H560V123H610" rate={k(out)} tone="s1" />
      <text x={560} y={46} textAnchor="middle" fontSize={15} fontWeight={700} fill={s.bar < 2 ? 'var(--crit)' : 'var(--ink)'} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{fmt(s.bar, 1)} bar</text>
      <Flow d="M610 30V262" rate={k(out)} tone="s1" />
      {users.map(([n, v], i) => { const y = 30 + i * 46, back = n === 'toilets' || n === 'kitchen'; return <g key={n}><Flow d={`M610 ${y}H660`} rate={k(v)} tone="s1" w={3} /><rect x={660} y={y - 17} width={210} height={34} rx={5} fill="var(--panel2)" stroke={n === 'leak' && v > 1 ? 'var(--crit)' : 'var(--line)'} /><text x={670} y={y + 5} fontSize={15}>{t(`wa.${n}`)}</text><text x={862} y={y + 5} textAnchor="end" fontSize={15} fontWeight={700}>{fmt(v, 0)}</text>{back && <Flow d={`M870 ${y}H905V350`} rate={k(v)} tone="s4" w={3} />}</g>; })}
      <Pick id="HWT-1"><rect x={950} y={52} width={150} height={52} rx={6} fill="var(--panel2)" {...ring('HWT-1', s.hot < 52)} /><text x={960} y={74} fontSize={14}>{t('wa.hot')}</text><text x={960} y={94} fontSize={16} fontWeight={700}>{fmt(s.hot, 1)} °C</text></Pick><text x={950} y={222} fontSize={14} fill="var(--muted)">{t('wa.fire')}: {fmt(fire?.tank ?? 100, 0)} %</text>
      <Pick id="AWS-1"><rect x={950} y={128} width={150} height={52} rx={6} fill="var(--panel2)" {...ring('AWS-1')} /><text x={960} y={150} fontSize={14}>{t('kind.aircraftwaste').split(' ').slice(0, 2).join(' ')}</text><text x={960} y={170} fontSize={16} fontWeight={700}>{fmt(s.aws, 0)} %</text></Pick>
      {tank('SPS-1', 862, 350, 86, 92, s.sump / WATER.sump, 'var(--s4)', t('kind.sewagestation').split(' ')[0]!, s.sump > WATER.sump * 0.92)}<Flow d="M862 400H700" rate={SEWAGE.some((id) => s.pumps[id]!.on) ? 1.4 : 0} tone="s4" />{SEWAGE.map((id, i) => pump(id, 820 - i * 56, 400))}
      <Pick id="WWT-1"><rect x={490} y={346} width={210} height={104} rx={6} fill="var(--panel2)" {...ring('WWT-1', s.qual < 80)} /><rect x={496} y={384} width={198} height={60} rx={4} fill={s.qual > 80 ? 'var(--s3)' : 'var(--s4)'} opacity={0.45} />{BLOWERS.some((id) => s.pumps[id]!.on) && <g fill="var(--panel)" stroke="var(--ink)" opacity={0.8}>{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={510 + i * 21} cy={432 - ((i * 13) % 36)} r={3.5} />)}</g>}<text x={500} y={370} fontSize={15} fontWeight={700}>{t('wa.clean')}: {fmt(s.qual, 0)} %</text><text x={595} y={418} textAnchor="middle" fontSize={15} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">O₂ {fmt(s.o2, 1)} mg/l</text></Pick>
      {BLOWERS.map((id, i) => pump(id, 560 + i * 70, 480))}
      <Flow d="M490 400H400" rate={k(s.treated)} tone="s3" />{tank('RWT-1', 312, 350, 86, 92, s.reuse / WATER.reuse, 'var(--s3)', 'RWT-1')}<Flow d="M312 380H222" rate={s.irr ? 1.2 : 0} tone="s3" /><Pick id="IRR-1"><rect x={110} y={356} width={112} height={48} rx={6} fill="var(--panel2)" {...ring('IRR-1')} /><text x={120} y={376} fontSize={15}>{t('wa.garden')}</text><text x={120} y={396} fontSize={15} fontWeight={700}>{fmt(s.irr, 0)} m³/h</text></Pick><Flow d="M340 442V484H222" rate={k(s.toPond)} tone="s3" /><text x={214} y={489} textAnchor="end" fontSize={14} fill="var(--muted)">{t('wa.pond')}</text>
      <Flow d="M355 324V300H628V172H660" rate={hv && s.reuse > 60 && s.qual > 80 ? k(s.use.cooling) : 0} tone="s3" w={3} />
    </Diagram>
  );
}
export function WaterUsers() {
  const s = useUtility(); if (!s) return null; const rows = Object.entries(s.use).sort((a, b) => b[1] - a[1]), max = Math.max(1, rows[0]![1]);
  return <div className="text-sm"><p className="mb-2 text-muted">{t('wa.usersHelp')}</p><ul className="space-y-1">{rows.map(([k, v]) => <li key={k} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2"><span>{t(`wa.${k}`)}</span><span className="h-3 rounded bg-panel2"><span className="block h-3 rounded" style={{ width: `${(100 * v) / max}%`, background: 'var(--s1)' }} /></span><b className="text-right">{fmt(v, 0)}</b></li>)}</ul></div>;
}
export function WaterBalance() {
  const s = useUtility(); if (!s) return null;
  return <div className="text-sm"><p className="mb-2 text-muted">{t('wa.balanceHelp')}</p><table className="w-full"><tbody>{(['in', 'used', 'sewage', 'treated', 'irrigated', 'pond'] as const).map((k) => <tr key={k}><td className="cell">{t(`wa.b.${k}`)}</td><td className="cell text-right font-semibold">{fmt(s.sum[k], 0)} m³</td></tr>)}<tr><td className="cell">{t('wa.spill')}</td><td className="cell text-right font-semibold">{fmt(s.spill, 0)} m³</td></tr></tbody></table></div>;
}
export function SolidWaste() {
  const s = useUtility(), now = useTwin((x) => x.snap?.t ?? 0); if (!s) return null;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('wa.wasteHelp')}</p>{([0, 1] as const).map((i) => { const id = `SWC-${i + 1}`; return <div key={id}><div className="flex flex-wrap items-center gap-2"><span className="mr-auto">{nameOf(id)}</span><b>{fmt(s.bins[i], 0)} %</b>{s.pick[i] ? <Status tone="info">{t('wa.coming', { n: Math.max(1, Math.ceil((s.pick[i] - now) / 60)) })}</Status> : <CmdButton type="waste.collect" target={id}>{t('wa.call')}</CmdButton>}</div><div className="mt-1 h-3 rounded bg-panel2"><div className="h-3 rounded" style={{ width: `${s.bins[i]}%`, background: s.bins[i] > 90 ? 'var(--warn)' : 'var(--s3)' }} /></div></div>; })}</div>;
}
const PumpPanel = ({ asset }: { asset: AssetDef }) => { const p = useUtility()?.pumps[asset.id]; if (!p) return null; return <div className="flex flex-wrap items-center gap-2"><Status tone={p.on ? 'ok' : 'off'}>{t(p.on ? 'c.on' : 'c.off')}</Status><CmdButton type="water.pump" target={asset.id} args={{ on: !p.on }}>{t(p.on ? 'ac.stop' : 'ac.start')}</CmdButton>{p.man !== undefined && <CmdButton type="water.pump" target={asset.id} args={{ auto: true }}>{t('ac.auto')}</CmdButton>}</div>; };
for (const k of ['boosterpump', 'sewagepump', 'blower']) ASSET_PANELS[k] = PumpPanel;
const Irrigation = () => <div className="flex flex-wrap gap-2"><CmdButton type="water.irrigate" args={{ on: true }}>{t('wa.irrigate')}</CmdButton><CmdButton type="water.irrigate" args={{ on: false }}>{t('wa.irrStop')}</CmdButton><CmdButton type="water.irrigate" args={{ auto: true }}>{t('wa.irrAuto')}</CmdButton></div>;
ASSET_PANELS.irrigation = Irrigation;
