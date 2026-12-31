import { useEffect } from 'react';
import { Link } from 'react-router';
import { Flag, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import { SCENARIO } from '@/learn/plans';
import { SHIFT } from '@/learn/shifts';
import { useLearn } from '@/learn/store';
import { t } from '@/i18n';
import { compare } from '@/twin/compare';
import { control, useTwin } from '@/twin/store';
import { Status } from './ui';

const SPEEDS = [1, 2, 5, 10, 20, 50, 100];
let last = 20;
/** The control bar of a scenario. It stays on the screen on every page while a scenario is open. */
export function SimBar() {
  const run = useTwin((s) => s.snap?.run), cfg = run?.cfg, speed = useTwin((s) => s.snap?.speed ?? 0), now = useTwin((s) => Math.floor((s.snap?.t ?? 0) / 60));
  const id = run?.id, extras = JSON.stringify(run?.extras ?? []);
  useEffect(() => { if (id && cfg) compare(cfg, { id, mode: 'auto', kind: 'normal', extras: JSON.parse(extras) }); }, [id, cfg?.seed, cfg?.startLocalHour, cfg?.traffic, cfg?.weather, extras]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (speed) last = speed; }, [speed]);
  const done = run?.over !== undefined && run.over - run.t0 > 600;
  useEffect(() => { if (id && done && !SHIFT.has(id)) { const s = useLearn.getState(); if (!s.runs[id]) s.set({ runs: { ...s.runs, [id]: new Date().toISOString() } }); } }, [id, done]);
  if (!run || !cfg || !SCENARIO.has(run.id)) return null;
  const go = (v: number) => void control({ op: 'speed', speed: v }), over = run.over !== undefined, min = Math.max(0, now - Math.floor(run.t0 / 60)), len = Math.round((run.end - run.t0) / 60);
  const B = 'btn min-h-10 text-sm';
  return (
    <section aria-label={t('sim.bar')} className="noprint relative z-20 border-b border-line bg-panel2 px-2 py-1.5 md:px-4" data-run={run.id} data-stage={run.stage} data-over={over ? 1 : 0}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 max-md:flex-1 md:contents"><Link to="/sim" className="block min-w-0 truncate font-semibold text-accent underline underline-offset-2" title={t('sim.open')}>{t(`sc.${run.id}`)}</Link>
        <span className="text-sm whitespace-nowrap">{over ? <Status tone="ok">{t('sim.over')}</Status> : <><b>{t(`sim.stage.${run.stage}`)}</b> · <span className="tabular-nums">{t('sim.minute', { a: min, b: len })}</span></>}</span></div>
        {(run.jump || run.replaying) && <span className="text-sm text-muted">{t(run.jump ? 'sim.jumping' : 'sim.replaying')}</span>}
        <div className="flex flex-wrap items-center gap-1.5 max-md:order-last max-md:basis-full md:ml-auto" role="group" aria-label={t('sim.bar')}>
          {!over && <button className={`${B} btn-on`} onClick={() => go(speed ? 0 : last)}>{speed ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{t(speed ? 'sim.pause' : 'sim.run')}</button>}
          {!over && <button className={B} disabled={run.jump} onClick={() => void control({ op: 'next' })}><SkipForward size={16} aria-hidden />{t('sim.next')}</button>}
          {!over && <button className={B} onClick={() => void control({ op: 'finish' })}><Flag size={16} aria-hidden /><span className="max-sm:sr-only">{t('sim.finish')}</span></button>}
          <button className={B} onClick={() => void control({ op: 'run', cfg, spec: { id: run.id, mode: run.mode, kind: 'student', extras: run.extras }, speed: last })}><RotateCcw size={16} aria-hidden /><span className="max-sm:sr-only">{t('sim.reset')}</span></button>
          {!over && <select className="field text-sm max-md:hidden" aria-label={t('speed.label')} value={SPEEDS.includes(speed || last) ? speed || last : 20} onChange={(e) => { last = Number(e.target.value); if (speed) go(last); }}>{SPEEDS.map((s) => <option key={s} value={s}>×{s}</option>)}</select>}
          {!over && <select className="field text-sm max-sm:hidden" aria-label={t('sim.mode')} value={run.mode} onChange={(e) => void control({ op: 'mode', mode: e.target.value as 'auto' })}>{['auto', 'guided'].map((m) => <option key={m} value={m}>{t(`sim.mode.${m}`)}</option>)}</select>}
        </div>
        <button className={`${B} px-2 max-md:ml-auto`} aria-label={t('sim.leave')} title={t('sim.leave')} onClick={() => void control({ op: 'leave' })}><X size={16} aria-hidden /></button>
      </div>
      <div className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden>{(() => { const s = SCENARIO.get(run.id)!, e = [0, ...s.stages, Math.max(len, s.stages[2] + 1)]; return e.slice(1).map((x, i) => { const w = x - e[i]!, f = Math.min(1, Math.max(0, ((over ? len : min) - e[i]!) / w)); return <span key={i} className="overflow-hidden rounded bg-line" style={{ flexGrow: w }}><span className="block h-full bg-accent" style={{ width: `${f * 100}%` }} /></span>; }); })()}</div>
    </section>
  );
}
