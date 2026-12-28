import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { mix } from '@/learn/faults';
import { PARTS, score, WEIGHT } from '@/learn/score';
import { SHIFT } from '@/learn/shifts';
import { useLearn } from '@/learn/store';
import { useCompare } from '@/twin/compare';
import type { RunReport, RunView } from '@/twin/protocol';
import { control, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { Frame } from './frame';
import { Section, Status } from './ui';

export const startShift = (id: string) => { useLearn.getState().set({ talk: { run: id, r: {} }, lesson: null, ex: null, journey: null, folded: false }); const s = SHIFT.get(id)!; return control({ op: 'run', cfg: { seed: 2027, startLocalHour: s.hour, traffic: s.traffic ?? 1, weather: s.weather ?? 'clear' }, spec: { id, mode: 'auto', kind: 'student', extras: [] }, speed: 5 }); };
/** Messages that people send during a shift. The answers count for communication. */
export function ShiftTalk() {
  const run = useTwin((s) => s.snap?.run), min = useTwin((s) => (s.snap?.run ? Math.floor((s.snap.t - s.snap.run.t0) / 60) : 0)), { talk, set } = useLearn(), [shown, setShown] = useState<number | null>(null), S = run && SHIFT.get(run.id), id = run?.id ?? '';
  const stale = !!S && (talk.run !== id || Object.keys(talk.r).some((k) => S.msgs[Number(k)]! > min)); // a new start or a jump back in time
  useEffect(() => { if (stale) { set({ talk: { run: id, r: talk.run === id ? Object.fromEntries(Object.entries(talk.r).filter(([k]) => S!.msgs[Number(k)]! <= min)) : {} } }); setShown(null); } }, [stale, id, S, min, talk, set]);
  if (!S || run!.over !== undefined || stale) return null;
  const i = shown ?? S.msgs.findIndex((m, k) => m <= min && talk.r[k] === undefined); if (i < 0) return null;
  const key = `sc.${id}.m${i}`, got = talk.r[i], opts = mix([0, 1, 2], key);
  return (
    <Frame label={t('sh.msg')} title={t('sh.msg')} sub={t('sh.msgN', { n: i + 1, m: S.msgs.length })} icon={MessageSquare} data={{ 'data-msg': i }}>
      <p className="rounded border-l-4 border-accent bg-panel2 p-2 text-base">{t(key)}</p>
      {got === undefined ? <div className="grid gap-1.5">{opts.map((o) => <button key={o} data-o={o} className="btn h-auto min-h-10 justify-start py-1.5 text-left whitespace-normal" onClick={() => { set({ talk: { run: id, r: { ...talk.r, [i]: o } } }); setShown(i); }}>{t(`${key}.${'rxy'[o]}`)}</button>)}</div>
        : <div role="status" className="space-y-2">{got === 0 ? <Status tone="ok">{t('sh.good')}</Status> : <p><Status tone="warn">{t('sh.bad')}</Status> {t(`${key}.r`)}</p>}<p>{t(`${key}.e`)}</p><button className="btn btn-on text-sm" onClick={() => setShown(null)}>{t('sh.ok')}</button></div>}
    </Frame>
  );
}
/** Points at the end of a shift. */
export function ShiftScore({ run, report }: { run: RunView; report: RunReport }) {
  const runs = useCompare((c) => c.runs), talk = useLearn((s) => s.talk), n = report.samples.length, ok = Object.fromEntries(Object.entries(talk.run === run.id ? talk.r : {}).map(([k, v]) => [k, v === 0]));
  const S = runs.alone && runs.best ? score(run.id, report.samples, runs.alone.samples.slice(0, n), runs.best.samples.slice(0, n), report.debrief, ok, run.t0) : null, whole = n >= SHIFT.get(run.id)!.min - 1, total = S?.total;
  useEffect(() => { if (total === undefined || !whole) return; const s = useLearn.getState(), was = s.shifts[run.id]; if (was && was.best >= total) return; s.set({ shifts: { ...s.shifts, [run.id]: { best: total, at: new Date().toISOString(), parts: S!.parts } } }); }, [total, whole, run.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!S) return null;
  return (
    <Section id="score" title={t('sh.score', { n: S.total })}>
      <dl className="grid gap-2 sm:grid-cols-5" data-score={S.total}>{PARTS.map((k) => <div key={k} className="rounded border border-line px-2 py-1.5"><dt className="text-sm text-muted">{t(`sh.part.${k}`)}</dt><dd className="font-semibold">{Math.round(S.parts[k] * WEIGHT[k])} / {WEIGHT[k]}</dd><div className="mt-1 h-1.5 rounded bg-line" aria-hidden><div className="h-full rounded bg-accent" style={{ width: `${S.parts[k] * 100}%` }} /></div></div>)}</dl>
      <p className="mt-2 text-xs text-muted">{t('sh.help')}</p>
    </Section>
  );
}
