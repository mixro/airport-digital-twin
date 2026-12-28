import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Box, GraduationCap, MapPin } from 'lucide-react';
import { LESSON, LOOK } from '@/learn/lessons';
import type { LessonCtx } from '@/learn/types';
import { useLearn } from '@/learn/store';
import { control, useTwin } from '@/twin/store';
import { usePrefs } from '@/twin/prefs';
import { has, t } from '@/i18n';
import { ExercisePlayer } from './exercise';
import { JourneyPlayer } from './journey';
import { JOURNEY } from '@/learn/journeys';
import { Frame } from './frame';
import { Rich } from './rich';
import { Status } from './ui';
import { useWhy } from './why';

const abc = ['a', 'b', 'c', 'd'];
export function startLesson(id: string) {
  const { snap, events } = useTwin.getState();
  useLearn.getState().set({ lesson: id, step: 0, done: true, t0: snap?.t ?? 0, ev0: events[events.length - 1]?.id ?? 0, answers: {}, tries: {}, folded: false, ex: null, journey: null });
}
function useCtx(): LessonCtx | null {
  const snap = useTwin((s) => s.snap), events = useTwin((s) => s.events), selected = useTwin((s) => s.selected), why = useWhy((s) => s.id), loc = useLocation(), { t0, ev0, answers } = useLearn();
  if (!snap) return null;
  let i = events.length; while (i > 0 && events[i - 1]!.id > ev0) i--;
  return { snap, events: events.slice(i), path: loc.pathname + loc.search, selected, why, t0, answers };
}

/** The learning panel: an exercise, a journey or a lesson. Only one of them runs. */
export function LessonPlayer() {
  const id = useLearn((s) => s.lesson), ex = useLearn((s) => !!s.ex), jo = useLearn((s) => !!s.journey && JOURNEY.has(s.journey.id));
  if (ex) return <ExercisePlayer />;
  if (jo) return <JourneyPlayer />;
  return id && LESSON.has(id) ? <Player id={id} /> : null;
}
function Player({ id }: { id: string }) {
  const L = LESSON.get(id)!, s = useLearn(), step = L.steps[s.step]!, ctx = useCtx(), nav = useNavigate(), level = usePrefs((p) => p.level);
  const passed = !!ctx && !s.done && (step.k === 'do' || step.k === 'see') && !!step.check?.(ctx);
  useEffect(() => { if (passed) s.set({ done: true }); }, [passed, s]);
  if (!ctx) return null;
  const key = `les.${id}.${s.step}`, last = s.step === L.steps.length - 1, ans = s.answers[s.step], go = typeof step.go === 'function' ? step.go(ctx) : step.go;
  const move = (n: number) => { const ev = useTwin.getState().events, k = L.steps[n]!.k, back = n < s.step; s.set({ step: n, done: back || k === 'read' || (s.answers[n] !== undefined && k !== 'do' && k !== 'see'), t0: ctx.snap.t, ev0: ev[ev.length - 1]?.id ?? 0 }); };
  const answer = (i: number) => {
    if (s.done && step.k === 'quiz') return;
    const right = step.k === 'predict' || i === step.right;
    s.set({ answers: { ...s.answers, [s.step]: i }, done: right, tries: { ...s.tries, [s.step]: (s.tries[s.step] ?? 0) + (step.k === 'quiz' || s.answers[s.step] === undefined ? 1 : 0) } });
  };
  const finish = () => {
    const q = L.steps.map((x, i) => ({ x, i })).filter(({ x }) => x.k === 'quiz' || x.k === 'predict');
    s.set({ lesson: null, results: { ...s.results, [id]: { at: new Date().toISOString(), first: q.filter(({ x, i }) => s.answers[i] === x.right && (s.tries[i] ?? 1) === 1).length, of: q.length } } });
    nav('/learn?tab=lessons');
  };
  // A result step belongs to the last prediction before it.
  let pred = -1; if (step.k === 'see') for (let i = s.step - 1; i >= 0; i--) if (L.steps[i]!.k === 'predict') { pred = i; break; } else if (L.steps[i]!.k === 'see') break;
  return (
    <Frame label={t('lp.lesson')} title={t(`les.${id}.title`)} sub={t('lp.step', { n: s.step + 1, m: L.steps.length })} icon={GraduationCap} done={(s.step + (s.done ? 1 : 0)) / L.steps.length} leave={t('lp.leave')} onLeave={() => s.set({ lesson: null })} data={{ 'data-step': s.step, 'data-done': s.done }}
      foot={<><button className="btn text-sm" disabled={s.step === 0} onClick={() => move(s.step - 1)}>{t('lp.back')}</button>
        {last ? <button className="btn btn-on text-sm" onClick={finish}>{t('lp.finish')}</button> : <button className="btn btn-on text-sm" disabled={!s.done} onClick={() => move(s.step + 1)}>{t('lp.next')}</button>}</>}>
          {s.step === 0 && <p><b>{t('lp.goal')}.</b> <Rich>{t(`les.${id}.goal`)}</Rich></p>}
          <p className="text-base"><Rich>{t(key)}</Rich></p>
          {[2, 3].map((n) => level >= n && has(`${key}.l${n}`) && <p key={n} className="border-l-2 border-accent pl-2 text-muted"><Rich>{t(`${key}.l${n}`)}</Rich></p>)}
          {step.options && <div className="grid gap-1.5" role="group" aria-label={t(key)}>{abc.slice(0, step.options).map((a, i) => { const on = ans === i; return <button key={a} className={`btn h-auto min-h-9 justify-start py-1.5 text-left whitespace-normal ${on ? 'btn-on' : ''}`} aria-pressed={on} onClick={() => answer(i)}>{t(`${key}.${a}`)}</button>; })}</div>}
          {step.k === 'quiz' && ans !== undefined && !s.done && <Status tone="warn">{t('lp.wrong')}</Status>}
          {s.done && step.k !== 'read' && step.k !== 'predict' && (
            <div className="rounded border border-line bg-panel2 p-2"><Status tone="ok">{t(step.k === 'quiz' ? 'lp.right' : step.k === 'see' ? 'lp.result' : 'lp.done')}</Status>
              {has(`${key}.ok`) && <p className="mt-1"><Rich>{t(`${key}.ok`)}</Rich></p>}
              {pred >= 0 && s.answers[pred] !== undefined && <p className="mt-2 border-t border-line pt-2"><span className="text-muted">{t('lp.predicted', { a: t(`les.${id}.${pred}.${abc[s.answers[pred]!]}`) })}</span> <b>{t(s.answers[pred] === L.steps[pred]!.right ? 'lp.match' : 'lp.miss')}</b></p>}</div>)}
          {!s.done && (step.k === 'do' || step.k === 'see') && <p className="text-muted">{t(step.k === 'do' ? 'lp.waiting' : 'lp.running')}…</p>}
          <div className="flex flex-wrap gap-2">
            {go && ctx.path.split('?')[0] !== go.split('?')[0] && <button className="btn text-sm" onClick={() => nav(go)}><MapPin size={16} aria-hidden />{t('lp.show')}</button>}
            {ctx.path.split('?')[0] !== '/3d' && <button className="btn text-sm" onClick={() => nav(`/3d?asset=${encodeURIComponent(LOOK[id]!)}`)}><Box size={16} aria-hidden />{t('gl.show')}</button>}
            {step.fast && !s.done && ctx.snap.speed !== step.fast && <button className="btn text-sm" onClick={() => void control({ op: 'speed', speed: step.fast! })}>{t('lp.fast', { n: step.fast })}</button>}
            {s.done && ctx.snap.speed > 1 && <button className="btn text-sm" onClick={() => void control({ op: 'speed', speed: 1 })}>{t('lp.normal')}</button>}
          </div>
    </Frame>
  );
}
