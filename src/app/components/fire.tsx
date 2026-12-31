import type { FireState, ZoneState } from '@/engine/systems/fire';
import type { AssetDef } from '@/engine/types';
import { FANS, FIRE_ZONES, FX, FZONE, PROOF_LIMIT } from '@/seed/fire';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';

export const useFire = () => useMod<FireState>('fire');
export const zoneTone = (z: ZoneState): Tone => (z.st === 'alarm' ? 'crit' : z.st === 'check' ? 'warn' : z.st === 'safe' ? 'info' : 'ok');
const BOX: Record<string, [number, number, number, number]> = { 'FZ-A1': [10, 92, 210, 62], 'FZ-A0': [10, 160, 210, 62], 'FZ-T2': [250, 24, 400, 62], 'FZ-T1': [250, 92, 400, 62], 'FZ-T0': [250, 160, 400, 62], 'FZ-PL': [250, 240, 150, 62], 'FZ-BH': [406, 240, 244, 62], 'FZ-B1': [680, 92, 210, 62], 'FZ-B0': [680, 160, 210, 62] };
/** The building cut open. Every box is one fire zone. */
export function ZoneMap() {
  const s = useFire(), sel = useTwin((x) => x.selected); if (!s) return null;
  return (
    <Diagram w={900} h={330} label={t('fi.zones')} height={420}>
      <rect x={0} y={228} width={900} height={4} fill="var(--line)" />
      {[['L2', 58], ['L1', 126], ['L0', 194], ['B1', 274]].map(([l, y]) => <text key={l} x={236} y={y} textAnchor="middle" fontSize={14} fill="var(--muted)">{l}</text>)}
      {FIRE_ZONES.map((d) => { const z = s.z[d.id]!, [x, y, w, h] = BOX[d.id]!, tone = zoneTone(z), c = tone === 'ok' ? 'var(--line)' : tone === 'info' ? 'var(--accent)' : `var(--${tone})`; return (
        <Pick key={d.id} id={d.id} label={`${nameOf(d.id)}: ${t(`fi.st.${z.st}`)}`}>
          <rect x={x} y={y} width={w} height={h} rx={3} fill="var(--panel2)" stroke={sel === d.id ? 'var(--accent)' : c} strokeWidth={sel === d.id ? 4 : z.st === 'normal' ? 1.5 : 3.5} />{z.sm > 0.5 && <rect x={x + 3} y={y + 3} width={w - 6} height={(h - 6) * Math.min(1, z.sm / 40)} fill="var(--off)" opacity={0.75} />}
          {z.q > 0 && <path transform={`translate(${x + w - 34} ${y + h - 6}) scale(${0.9 + Math.min(0.7, z.q / 1500)})`} d="M0 0C-14 0-16-14-8-22c2 5 4 5 5 3 2-6 0-10 4-16 1 8 14 14 11 25C10-4 6 0 0 0Z" fill="var(--crit)" />}
          {z.spr && <path d={`M${x + w - 74} ${y + 6}l-5 9m11-9v10m6-10l5 9`} stroke="var(--s1)" strokeWidth={3} />}
          <text x={x + 10} y={y + 25} fontSize={16} fontWeight={600} stroke="var(--panel2)" strokeWidth={4} paintOrder="stroke">{d.tag.replace(/^./, (q) => q.toUpperCase())}</text><text x={x + 10} y={y + 47} fontSize={15} stroke="var(--panel2)" strokeWidth={4} paintOrder="stroke" fill={z.st === 'normal' ? 'var(--muted)' : c}>{z.st === 'normal' ? '' : z.st === 'alarm' ? '⚠ ' : 'ⓘ '}{t(`fi.st.${z.st}`)}{z.st !== 'normal' && `, ${fmt(z.temp, 0)} °C`}</text>
        </Pick>); })}
    </Diagram>
  );
}
/** Zone in the panel of the 3D view and of the page. */
export function ZoneControls({ id }: { id: string }) {
  const s = useFire(), z = s?.z[id], d = FZONE.get(id), dirty = useTwin((x) => x.snap?.faults.some((f) => f.active && f.target === id && f.type === 'detector_dirty')); if (!z || !d) return null;
  return (
    <div className="text-sm"><p className="mb-2"><Status tone={zoneTone(z)}>{t(`fi.st.${z.st}`)}</Status></p>
      <dl className="mb-2 grid grid-cols-2 gap-x-4 gap-y-1">{([['fi.detectors', `${z.det} / 2`], ['fi.sprinkler', t(z.spr ? 'fi.sprOpen' : 'fi.sprShut')], ['fi.crew', t(z.crew === undefined ? 'fi.no' : 'fi.yes')]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{t(k)}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-2"><CmdButton type="fire.alarm" target={id} disabled={z.st === 'alarm' || z.st === 'safe'}>{t('fi.start')}</CmdButton><CmdButton type="fire.verify" target={id} disabled={z.st !== 'check'}>{t('fi.false')}</CmdButton><CmdButton type="fire.reset" target={id} disabled={z.st !== 'alarm' && z.st !== 'safe'}>{t('fi.reset')}</CmdButton>{dirty && <CmdButton type="fire.clean" target={id}>{t('fi.clean')}</CmdButton>}</div>
      <p className="mt-2 text-muted"><b>{t('fi.effect')}:</b> {t(`fi.e.${d.effect}`)}</p></div>
  );
}
/** Cause and effect: every command of the alarm and its proof. */
export function EffectTable({ id }: { id: string }) {
  const s = useFire(), now = useTwin((x) => x.snap?.t ?? 0), z = s?.z[id]; if (!z) return null; const run = z.st === 'alarm' || z.st === 'safe';
  return (
    <div className="text-sm"><p className="mb-2">{t('fi.planHelp', { n: PROOF_LIMIT })}</p>{!run && <p className="mb-2 text-muted">{t('fi.idle')}</p>}
      <table className="w-full"><thead><tr className="text-left text-muted"><th className="cell">{t('fi.step')}</th><th className="cell">{t('fi.proof')}</th></tr></thead><tbody>{FX.map((e) => { const x = run ? z.fx[e.k] : undefined, w = x ? now - x.t : 0; return <tr key={e.k}><td className="cell">{t(`fx.${e.k}`)}</td><td className="cell whitespace-nowrap">{!x ? <span className="text-muted">{t('fi.normally', { n: e.s })}</span> : x.ok !== undefined ? <Status tone="ok">{t('fi.after', { n: x.ok - x.t })}</Status> : w > PROOF_LIMIT ? <Status tone="crit">{t('fi.missing')}</Status> : <Status tone="info">{t('fi.wait', { n: w })}</Status>}</td></tr>; })}</tbody></table></div>
  );
}
export function ZoneTable() {
  const s = useFire(), select = useTwin((x) => x.select); if (!s) return null;
  return (
    <div className="overflow-x-auto"><table className="cards w-full text-sm"><thead><tr className="text-left text-muted">{['fi.zone', 'fi.state', 'point.temp', 'point.smoke', 'fi.detectors', 'fi.sprinkler'].map((k) => <th key={k} className="cell">{t(k)}</th>)}</tr></thead>
      <tbody>{FIRE_ZONES.map((d) => { const z = s.z[d.id]!; return <tr key={d.id}><td className="cell"><button className="text-left text-accent underline underline-offset-2 first-letter:uppercase" onClick={() => select(d.id)}>{d.tag}</button></td><td className="cell"><Status tone={zoneTone(z)}>{t(`fi.st.${z.st}`)}</Status></td><td className="cell text-right">{fmt(z.temp, 0)} °C</td><td className="cell text-right">{fmt(z.sm, 0)} %</td><td className="cell">{z.det} / 2</td><td className="cell">{t(z.spr ? 'fi.sprOpen' : 'fi.sprShut')}</td></tr>; })}</tbody></table></div>
  );
}
const MACHINES = [...FANS.map((f) => f.id), 'PA-1', 'FP-1', 'FP-2', ...FIRE_ZONES.map((d) => d.id.replace('FZ', 'FD'))];
export const useMachineFaults = () => useTwin((x) => x.snap?.faults.filter((f) => f.active && MACHINES.includes(f.target)).length ?? 0);
/** Fans, pumps, doors and voice alarm: do they work? */
export function Machines() {
  const s = useFire(), faults = useTwin((x) => x.snap!.faults), select = useTwin((x) => x.select); if (!s) return null;
  const on = (id: string) => (id.startsWith('SF') ? !!s.fans[id] : id.startsWith('FP') ? s.pump === id : false);
  return <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">{MACHINES.map((id) => { const bad = faults.some((f) => f.active && f.target === id); return <li key={id} className="flex items-center gap-2"><button className="mr-auto text-left text-accent underline underline-offset-2" onClick={() => select(id)}>{nameOf(id)}</button><Status tone={bad ? 'warn' : on(id) ? 'info' : 'ok'}>{t(bad ? 'sel.alarm' : on(id) ? 'point.run' : 'sel.normal')}</Status></li>; })}</ul>;
}
function ZonePanel({ asset }: { asset: AssetDef }) { return <ZoneControls id={asset.id} />; }
ASSET_PANELS.firezone = ZonePanel;
