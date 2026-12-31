import type { MaintState, WorkOrder } from '@/engine/systems/maint';
import type { AssetDef } from '@/engine/types';
import { hm, localHour } from '@/engine/time';
import { NO_REPAIR, PARTS, PLAN, TECHS } from '@/seed/maint';
import { REGISTRY } from '@/seed/registry';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_EXTRA, AssetLink, CmdButton } from './asset';
import { fmt, Status, type Tone } from './ui';

export const useMaint = () => useMod<MaintState>('maint');
const STEPS = ['way', 'isolate', 'work', 'test', 'done'] as const;
const tone = (w: WorkOrder): Tone => (w.st === 'done' ? 'ok' : w.st === 'part' ? 'warn' : w.st === 'wait' ? 'off' : 'info');
/** Minutes until the machine is back. */
export function minutesLeft(w: WorkOrder, now: number): number {
  const i = STEPS.indexOf(w.st as 'way'), rest = [150, w.min * 60, 180]; if (i < 0 || w.st === 'done') return 0;
  return Math.max(1, Math.ceil((w.t1 - now + rest.slice(i).reduce((a, b) => a + b, 0)) / 60));
}
export function JobState({ w }: { w: WorkOrder }) {
  const now = useTwin((x) => x.snap?.t ?? 0), n = minutesLeft(w, now);
  return <span className="inline-flex flex-wrap items-center gap-x-2"><Status tone={tone(w)}>{t(`mt.st.${w.st}`)}</Status>{n > 0 && <span className="text-muted">{t('mt.left', { n })}</span>}</span>;
}
/** The open job of an asset, or the button that orders one. */
export function RepairButton({ id }: { id: string }) {
  const s = useMaint(), w = s?.wo.find((x) => x.asset === id && x.st !== 'done');
  return w ? <JobState w={w} /> : <CmdButton type="wo.new" target={id}>{t('mt.order')}</CmdButton>;
}
export const canRepair = (type: string) => !NO_REPAIR.has(type);

export function Jobs() {
  const s = useMaint(); if (!s) return null; const list = [...s.wo].reverse().sort((a, b) => Number(a.st === 'done') - Number(b.st === 'done'));
  return (
    <div className="text-sm">
      <label className="mb-3 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={s.auto} onChange={(e) => void send('wo.auto', undefined, { on: e.target.checked })} /><span>{t('mt.auto')}<span className="block text-muted">{t('mt.autoHelp')}</span></span></label>
      {!list.length && <p className="text-muted">{t('mt.none')}</p>}
      <ul>{list.slice(0, 20).map((w) => { const at = STEPS.indexOf(w.st as 'way'); return (
        <li key={w.id} className="border-b border-line py-2" data-job={w.asset}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-muted">{hm(w.t0)}</span><AssetLink id={w.asset} /><span>{t(`mt.kind.${w.kind}`)}</span><JobState w={w} />{w.tech && w.st !== 'done' && <span className="text-muted">{w.tech}</span>}{w.part && <span className="text-muted">{t(`mt.part.${w.part}`)}</span>}
            {['wait', 'part', 'way'].includes(w.st) && <button className="btn ml-auto min-h-8 text-sm" onClick={() => void send('wo.cancel', w.asset, { id: w.id })}>{t('mt.cancel')}</button>}</div>
          {w.st !== 'done' && <ol className="mt-1.5 flex gap-1" aria-label={t('mt.steps')}>{STEPS.slice(0, 4).map((k, i) => <li key={k} className={`h-1.5 flex-1 rounded ${i < at ? 'bg-ok' : i === at ? 'bg-accent' : 'bg-panel2'}`} />)}</ol>}
          {w.st === 'done' && !!w.found?.length && <p className="text-muted">{w.found.map((f) => t(`fault.${f}`)).join(', ')}</p>}
        </li>); })}</ul>
      <div className="mt-3 rounded bg-bg p-3"><b>{t('mt.why')}</b><ol className="mt-1 list-decimal pl-5"><li>{t('mt.why1')}</li><li>{t('mt.why2')}</li><li>{t('mt.why3')}</li></ol></div>
    </div>
  );
}
const machines = [...REGISTRY.assets.values()].filter((a) => PLAN[a.kind]);
export const dueShare = (s: MaintState, a: AssetDef) => (s.h[a.id] ?? 0) / PLAN[a.kind]!.every;
export function DueList() {
  const s = useMaint(); if (!s) return null; const list = [...machines].sort((a, b) => dueShare(s, b) - dueShare(s, a));
  return (
    <div className="text-sm"><p className="mb-2 text-muted">{t('mt.dueHelp')}</p>
      <div className="max-h-[26rem] overflow-auto" tabIndex={0}><ul>{list.map((a) => { const v = dueShare(s, a), w = s.wo.find((x) => x.asset === a.id && x.st !== 'done'); return (
        <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5" data-due={a.id}>
          <span className="w-52"><AssetLink id={a.id} /></span><span className="h-2.5 min-w-20 flex-1 rounded bg-panel2"><span className="block h-2.5 rounded" style={{ width: `${Math.min(100, v * 100)}%`, background: v > 0.9 ? 'var(--warn)' : 'var(--s1)' }} /></span>
          <span className="w-32 text-right whitespace-nowrap max-sm:mr-auto max-sm:w-auto max-sm:text-left">{t('mt.of', { a: fmt(s.h[a.id]!, 0), b: fmt(PLAN[a.kind]!.every, 0) })}</span>{w ? <JobState w={w} /> : <CmdButton type="wo.new" target={a.id} args={{ plan: true }}>{t('mt.plan')}</CmdButton>}
        </li>); })}</ul></div>
    </div>
  );
}
export function Team() {
  const s = useMaint(), now = useTwin((x) => x.snap?.t ?? 0), h = localHour(now); if (!s) return null;
  return <table className="w-full text-sm"><tbody>{TECHS.map((x) => { const w = s.wo.find((j) => j.tech === x.id && j.st !== 'done'), on = x.night || (h >= 6 && h < 22); return <tr key={x.id}><td className="cell">{x.id}</td><td className="cell">{t(`mt.skill.${x.skill}`)}</td><td className="cell">{w ? <span className="inline-flex flex-wrap gap-x-2"><AssetLink id={w.asset} /><JobState w={w} /></span> : <Status tone={on ? 'ok' : 'off'}>{t(on ? 'mt.free' : 'mt.off')}</Status>}</td></tr>; })}</tbody></table>;
}
export function PartStore() {
  const s = useMaint(); if (!s) return null;
  return (
    <table className="w-full text-sm"><thead className="text-muted"><tr><th className="cell">{t('mt.part')}</th><th className="cell">{t('mt.stock')}</th><th className="cell">{t('mt.min')}</th><th className="cell" /></tr></thead>
      <tbody>{Object.entries(PARTS).map(([k, p]) => { const o = s.order.find((x) => x.part === k), n = s.parts[k]!; return <tr key={k}><td className="cell">{t(`mt.part.${k}`)}</td><td className="cell">{n < p.min ? <Status tone="warn">{n}</Status> : <b>{n}</b>}</td><td className="cell">{p.min}</td><td className="cell">{o ? <span className="text-muted">{o.n} × {t('mt.coming', { t: hm(o.t) })}</span> : <CmdButton type="part.order" target="PRT-1" args={{ part: k }}>{t('mt.get')}</CmdButton>}</td></tr>; })}</tbody></table>
  );
}
/** Shown in the panel of an asset that has an alarm, a known fault or an open job. */
const JobExtra = ({ asset }: { asset: AssetDef }) => {
  const s = useMaint(), known = useTwin((x) => x.snap!.faults.some((f) => f.active && !f.work && f.target === asset.id && canRepair(f.type))), alarm = useTwin((x) => x.snap!.alarms.some((a) => a.active && a.asset === asset.id && a.code !== 'FI_FIRE')), job = s?.wo.some((w) => w.asset === asset.id && w.st !== 'done');
  return known || alarm || job ? <div className="mt-3 flex flex-wrap items-center gap-2"><RepairButton id={asset.id} />{s?.wo.some((w) => w.asset === asset.id && w.kind === 'plan' && w.st !== 'done') && <span className="text-muted">{t('mt.planned')}</span>}</div> : null;
};
ASSET_EXTRA.push(JobExtra);
