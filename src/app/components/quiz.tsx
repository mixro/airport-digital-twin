import { useState } from 'react';
import { mix } from '@/learn/faults';
import { PER_SYSTEM, SKILLS, type Skill } from '@/learn/skills';
import { useLearn } from '@/learn/store';
import { t } from '@/i18n';
import { Rich } from './rich';
import { Section, Status } from './ui';

interface Run { of: string; list: string[]; old: string[]; word: string }
/** A quiz has the six questions of a system and up to three old mistakes. The mixed quiz has twelve questions. */
export function makeQuiz(of: string, wrong: string[], word: string): Run {
  const all = SKILLS.flatMap((s) => Array.from({ length: PER_SYSTEM }, (_, i) => `${s}.${i}`)), own = of === 'mixed' ? [] : all.filter((q) => q.startsWith(`${of}.`)), old = mix(wrong.filter((w) => !own.includes(w)), word).slice(0, of === 'mixed' ? 8 : 3);
  const list = of === 'mixed' ? [...old, ...mix(all.filter((q) => !old.includes(q)), word)].slice(0, 12) : [...own, ...old]; return { of, list: mix(list, `${word}q`), old: wrong.filter((w) => list.includes(w)), word };
}
export function Quiz({ of, onClose }: { of: string; onClose: () => void }) {
  const make = () => makeQuiz(of, useLearn.getState().wrong, String(Date.now()));
  const [run, setRun] = useState(make), [i, setI] = useState(0), [got, setGot] = useState<Record<string, boolean>>({}), [pick, setPick] = useState<string | null>(null), q = run.list[i], good = Object.values(got).filter(Boolean).length;
  const choose = (a: string) => {
    if (pick) return; const ok = a === 'r', s = useLearn.getState(); setPick(a); const now = { ...got, [q!]: ok }; setGot(now);
    const wrong = ok ? s.wrong.filter((w) => w !== q) : [...new Set([...s.wrong, q!])]; s.set({ wrong });
    if (i === run.list.length - 1 && of !== 'mixed') { const mine = Object.entries(now).filter(([k]) => k.startsWith(`${of}.`)), was = s.quiz[of]; s.set({ quiz: { ...s.quiz, [of]: { best: Math.max(was?.best ?? 0, mine.filter(([, v]) => v).length), of: PER_SYSTEM, n: (was?.n ?? 0) + 1, at: new Date().toISOString() } } }); }
  };
  if (!q) return (
    <div role="status" data-quizend={good}><p className="text-lg font-semibold">{t('qz.result', { a: good, b: run.list.length })}</p><p className="my-2">{t(good / run.list.length > 0.8 ? 'qz.good' : good / run.list.length >= 0.5 ? 'qz.mid' : 'qz.low')}</p>
      <div className="flex gap-2"><button className="btn text-sm" onClick={() => { setRun(make()); setI(0); setGot({}); setPick(null); }}>{t('qz.again')}</button><button className="btn btn-on text-sm" onClick={onClose}>{t('qz.close')}</button></div></div>);
  const key = `qz.${q}`, sys = q.split('.')[0] as Skill;
  return (
    <div className="max-w-2xl space-y-3" data-question={q}>
      <p className="text-sm text-muted">{t('qz.of', { n: i + 1, m: run.list.length })} · {t(`system.${sys}`)}{run.old.includes(q) && <> · <Status tone="info">{t('qz.repeat')}</Status></>}</p>
      <h3 className="text-lg font-semibold">{t(key)}</h3>
      <div className="grid gap-2">{mix(['r', 'x', 'y'], q + run.word).map((a) => <button key={a} data-a={a} aria-pressed={pick === a} className={`btn h-auto min-h-11 justify-start py-2 text-left whitespace-normal ${pick && a === 'r' ? 'border-ok' : pick === a ? 'border-warn' : ''}`} onClick={() => choose(a)}>{t(`${key}.${a}`)}</button>)}</div>
      {pick && <div className="rounded border border-line bg-panel2 p-3" role="status"><Status tone={pick === 'r' ? 'ok' : 'warn'}>{pick === 'r' ? t('qz.right') : t('qz.wrong', { a: t(`${key}.r`) })}</Status><p className="mt-1"><Rich>{t(`${key}.e`)}</Rich></p></div>}
      <div className="flex justify-between"><button className="btn text-sm" onClick={onClose}>{t('qz.close')}</button>{pick && <button className="btn btn-on text-sm" onClick={() => { setPick(null); setI(i + 1); }}>{t(i === run.list.length - 1 ? 'qz.end' : 'qz.next')}</button>}</div>
    </div>
  );
}
export function QuizTab() {
  const [of, setOf] = useState<string | null>(null), s = useLearn();
  if (of) return <Section id="quiz" title={of === 'mixed' ? t('qz.mixed') : `${t('lc.tab.quiz')}: ${t(`system.${of}`)}`}><Quiz key={of} of={of} onClose={() => setOf(null)} /></Section>;
  return (
    <Section id="quizzes" title={t('lc.tab.quiz')}><p className="mb-3 text-sm text-muted">{t('qz.intro')}</p>
      <button className="btn btn-on mb-3 h-auto min-h-10 whitespace-normal" onClick={() => setOf('mixed')}>{t('qz.mixed')}{s.wrong.length > 0 && ` (${t('qz.wrongN', { n: s.wrong.length })})`}</button>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{SKILLS.map((k) => { const r = s.quiz[k], w = s.wrong.filter((x) => x.startsWith(`${k}.`)).length; return (
        <li key={k}><button data-quiz={k} className="flex h-full min-h-16 w-full flex-col rounded-lg border border-line bg-panel2 p-3 text-left hover:border-accent" onClick={() => setOf(k)}><b>{t(`system.${k}`)}</b><span className="text-sm text-muted">{r ? t('qz.best', { a: r.best, b: r.of }) : t('qz.start')}{w > 0 && ` · ${t('qz.wrongN', { n: w })}`}</span></button></li>); })}</ul>
    </Section>);
}
