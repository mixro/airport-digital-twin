import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ChevronDown, ChevronUp, GraduationCap, MapPin, X } from 'lucide-react';
import { LESSON } from '@/learn/lessons';
import type { LessonCtx } from '@/learn/types';
import { useLearn } from '@/learn/store';
import { control, useTwin } from '@/twin/store';
import { usePrefs } from '@/twin/prefs';
import { has, t } from '@/i18n';
import { Status } from './ui';
import { useWhy } from './why';

const abc = ['a', 'b', 'c', 'd'];
export function startLesson(id: string) {
  const { snap, events } = useTwin.getState();
  useLearn.getState().set({ lesson: id, step: 0, done: true, t0: snap?.t ?? 0, ev0: events[events.length - 1]?.id ?? 0, answers: {}, tries: {}, folded: false });
}
function useCtx(): LessonCtx | null {
  const snap = useTwin((s) => s.snap), events = useTwin((s) => s.events), selected = useTwin((s) => s.selected), why = useWhy((s) => s.id), loc = useLocation(), { t0, ev0, answers } = useLearn();
  if (!snap) return null;
  let i = events.length; while (i > 0 && events[i - 1]!.id > ev0) i--;
  return { snap, events: events.slice(i), path: loc.pathname + loc.search, selected, why, t0, answers };
}

/** The running lesson. It is a part of the page layout, so it never covers the controls. */
export function LessonPlayer() {
  const id = useLearn((s) => s.lesson);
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
    nav('/learn');
  };
  // A result step belongs to the last prediction before it.
  let pred = -1; if (step.k === 'see') for (let i = s.step - 1; i >= 0; i--) if (L.steps[i]!.k === 'predict') { pred = i; break; } else if (L.steps[i]!.k === 'see') break;
  return (
    <aside className="noprint flex shrink-0 flex-col border-line bg-panel max-md:max-h-[42dvh] max-md:border-b md:order-last md:w-80 md:border-l" aria-label={t('lp.lesson')} data-step={s.step} data-done={s.done}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <GraduationCap size={18} aria-hidden className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1 leading-tight"><b className="block truncate text-sm">{t(`les.${id}.title`)}</b><span className="text-xs text-muted">{t('lp.step', { n: s.step + 1, m: L.steps.length })}</span></div>
        <button className="btn min-h-8 border-transparent px-1.5" aria-label={t(s.folded ? 'lp.unfold' : 'lp.fold')} aria-expanded={!s.folded} onClick={() => s.set({ folded: !s.folded })}>{s.folded ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}</button>
        <button className="btn min-h-8 border-transparent px-1.5" aria-label={t('lp.leave')} onClick={() => s.set({ lesson: null })}><X size={18} aria-hidden /></button>
      </div>
      <div className="h-1 bg-panel2" aria-hidden><div className="h-full bg-accent" style={{ width: `${(100 * (s.step + (s.done ? 1 : 0))) / L.steps.length}%` }} /></div>
      {!s.folded && (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm" aria-live="polite">
          {s.step === 0 && <p><b>{t('lp.goal')}.</b> {t(`les.${id}.goal`)}</p>}
          <p className="text-base">{t(key)}</p>
          {[2, 3].map((n) => level >= n && has(`${key}.l${n}`) && <p key={n} className="border-l-2 border-accent pl-2 text-muted">{t(`${key}.l${n}`)}</p>)}
          {step.options && <div className="grid gap-1.5" role="group" aria-label={t(key)}>{abc.slice(0, step.options).map((a, i) => { const on = ans === i; return <button key={a} className={`btn h-auto min-h-9 justify-start py-1.5 text-left whitespace-normal ${on ? 'btn-on' : ''}`} aria-pressed={on} onClick={() => answer(i)}>{t(`${key}.${a}`)}</button>; })}</div>}
          {step.k === 'quiz' && ans !== undefined && !s.done && <Status tone="warn">{t('lp.wrong')}</Status>}
          {s.done && step.k !== 'read' && step.k !== 'predict' && (
            <div className="rounded border border-line bg-panel2 p-2"><Status tone="ok">{t(step.k === 'quiz' ? 'lp.right' : step.k === 'see' ? 'lp.result' : 'lp.done')}</Status>
              {has(`${key}.ok`) && <p className="mt-1">{t(`${key}.ok`)}</p>}
              {pred >= 0 && s.answers[pred] !== undefined && <p className="mt-2 border-t border-line pt-2"><span className="text-muted">{t('lp.predicted', { a: t(`les.${id}.${pred}.${abc[s.answers[pred]!]}`) })}</span> <b>{t(s.answers[pred] === L.steps[pred]!.right ? 'lp.match' : 'lp.miss')}</b></p>}</div>)}
          {!s.done && (step.k === 'do' || step.k === 'see') && <p className="text-muted">{t(step.k === 'do' ? 'lp.waiting' : 'lp.running')}…</p>}
          <div className="flex flex-wrap gap-2">
            {go && ctx.path.split('?')[0] !== go.split('?')[0] && <button className="btn text-sm" onClick={() => nav(go)}><MapPin size={16} aria-hidden />{t('lp.show')}</button>}
            {step.fast && !s.done && ctx.snap.speed !== step.fast && <button className="btn text-sm" onClick={() => void control({ op: 'speed', speed: step.fast! })}>{t('lp.fast', { n: step.fast })}</button>}
            {s.done && ctx.snap.speed > 1 && <button className="btn text-sm" onClick={() => void control({ op: 'speed', speed: 1 })}>{t('lp.normal')}</button>}
          </div>
        </div>
      )}
      <div className="flex justify-between gap-2 border-t border-line px-3 py-2">
        <button className="btn text-sm" disabled={s.step === 0} onClick={() => move(s.step - 1)}>{t('lp.back')}</button>
        {last ? <button className="btn btn-on text-sm" onClick={finish}>{t('lp.finish')}</button> : <button className="btn btn-on text-sm" disabled={!s.done} onClick={() => move(s.step + 1)}>{t('lp.next')}</button>}
      </div>
    </aside>
  );
}
