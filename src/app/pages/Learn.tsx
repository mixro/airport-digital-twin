import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Box, Check, Compass, GraduationCap, Search, Timer, type LucideIcon } from 'lucide-react';
import { EXERCISES, KITS, type Kit } from '@/learn/faults';
import { GLOSSARY } from '@/learn/glossary';
import { JOURNEYS } from '@/learn/journeys';
import { LESSONS } from '@/learn/lessons';
import { next, PASS, skillMap, summary, toFile, weak, type Next } from '@/learn/progress';
import { SHIFTS } from '@/learn/shifts';
import { EMPTY, useLearn } from '@/learn/store';
import { usePrefs, type Level } from '@/twin/prefs';
import { t } from '@/i18n';
import { Tabs } from '../components/tabs';
import { startExercise } from '../components/exercise';
import { startJourney } from '../components/journey';
import { startLesson } from '../components/lesson';
import { QuizTab } from '../components/quiz';
import { Repair } from '../components/repair';
import { word } from '../components/rich';
import { startShift } from '../components/shift';
import { CodeEntry, Teacher } from '../components/teacher';
import { Labeled, Page, Section, Status } from '../components/ui';
import { download } from '../download';

const TABS = ['start', 'lessons', 'journeys', 'faults', 'repair', 'shifts', 'quiz', 'glossary', 'teacher'] as const;
const CARD = 'flex flex-col rounded-lg border border-line bg-panel2 p-3', GRID = 'grid gap-3 md:grid-cols-2 2xl:grid-cols-3';
export default function Learn() {
  const [q, setQ] = useSearchParams(), tab = TABS.find((x) => x === q.get('tab')) ?? 'start', go = (x: string) => setQ(x === 'start' ? {} : { tab: x });
  return (
    <Page id="learn">
      <Tabs label={t('page.learn')} value={tab} className="mb-3">{TABS.map((x) => <button key={x} data-tab={x} aria-pressed={tab === x} className={`btn text-sm ${tab === x ? 'btn-on' : ''}`} onClick={() => go(x)}>{t(`lc.tab.${x}`)}</button>)}</Tabs>
      {tab === 'start' ? <Start go={go} /> : tab === 'lessons' ? <Lessons /> : tab === 'journeys' ? <Journeys /> : tab === 'faults' ? <Faults /> : tab === 'repair' ? <Repairs /> : tab === 'shifts' ? <Shifts /> : tab === 'quiz' ? <QuizTab /> : tab === 'glossary' ? <Glossary /> : <Teacher />}
    </Page>);
}
function useStart() {
  const nav = useNavigate();
  return {
    lesson: (id: string) => { startLesson(id); const go = LESSONS.find((l) => l.id === id)!.steps[0]!.go; if (typeof go === 'string') void nav(go); },
    journey: (id: string) => void nav(startJourney(id)),
    shift: (id: string) => { void startShift(id); void nav('/sim'); },
    fault: (id: string) => { void startExercise(id); void nav('/'); },
  };
}

// ---------------------------------------------------------------- start and progress
const label = (n: Next) => (n.do === 'lesson' ? t('lc.do.lesson', { n: t(`les.${n.id}.title`) }) : n.do === 'quiz' ? t('lc.do.quiz', { n: n.id === 'mixed' ? t('qz.mixed') : t(`system.${n.id}`) }) : n.do === 'fault' ? t('lc.do.fault', { n: t(`ff.${n.id}`) }) : t(`sc.${n.id}`));
function Start({ go }: { go: (x: string) => void }) {
  const s = useLearn(), run = useStart(), nav = useNavigate(), level = usePrefs((p) => p.level), setPref = usePrefs((p) => p.set), [sure, setSure] = useState(false), map = skillMap(s), bad = weak(s).slice(0, 5), n = next(s), sum = summary(s), fresh = !sum.lessons && !sum.quizzes && !sum.faults;
  const open = () => { if (n.do === 'lesson') run.lesson(n.id); else if (n.do === 'fault') run.fault(n.id); else if (n.do === 'shift') run.shift(n.id); else go('quiz'); };
  const WAY: [string, LucideIcon, () => void][] = [['explore', Compass, () => void nav('/3d')], ['lessons', GraduationCap, () => go('lessons')], ['faults', Search, () => go('faults')], ['shifts', Timer, () => go('shifts')]];
  const rows: [string, string][] = [['lc.sum.lessons', t('lc.count', { a: sum.lessons, b: LESSONS.length })], ['lc.sum.quiz', `${sum.quiz} %`], ['lc.sum.faults', t('lc.count', { a: sum.faults, b: EXERCISES.length })], ['lc.sum.repair', t('lc.count', { a: sum.repair, b: KITS.length })], ['lc.sum.shifts', `${sum.shift} / 100`], ['lc.sum.journeys', t('lc.count', { a: sum.journeys, b: JOURNEYS.length })], ['lc.sum.runs', String(sum.runs)]];
  const save = () => download(`mr0-${(s.name.trim() || 'student').replace(/[^\p{L}\p{N}]+/gu, '-')}.json`, JSON.stringify(toFile(s.name, s, new Date().toISOString()), null, 1));
  return (
    <div className="space-y-3">
      {fresh && <Section id="first" title={t('lc.first')} className="noprint"><ol className="list-decimal space-y-1 pl-5">{[1, 2, 3].map((k) => <li key={k}>{t(`lc.first.${k}`)}</li>)}</ol></Section>}
      <Section id="next" title={t('lc.next')} className="noprint"><button className="btn btn-on h-auto min-h-11 text-left whitespace-normal" data-next={`${n.do}:${n.id}`} onClick={open}>{label(n)}</button></Section>
      <Section id="ways" title={t('lc.ways')} className="noprint"><ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{WAY.map(([k, I, f]) => <li key={k}><button className="flex h-full w-full flex-col gap-1 rounded-lg border border-line bg-panel2 p-3 text-left hover:border-accent" onClick={f}><span className="flex items-center gap-2 font-semibold"><I size={20} aria-hidden className="text-accent" />{t(`lc.way.${k}`)}</span><span className="text-sm">{t(`lc.way.${k}.t`)}</span></button></li>)}</ul></Section>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section id="map" title={t('lc.map')}><p className="mb-2 text-sm text-muted">{t('lc.map.help')}</p>
          <ul className="grid gap-x-4 sm:grid-cols-2">{map.map((m) => (
            <li key={m.skill} data-skill={m.skill} data-score={Math.round(m.score * 100)} className="border-b border-line py-1.5"><div className="flex justify-between gap-2"><b className="text-sm">{t(`system.${m.skill}`)}</b><span className="text-xs text-muted">{t(m.score >= 0.75 ? 'lc.strong' : m.score > 0 ? 'lc.some' : 'lc.none')}, {Math.round(m.score * 100)} %</span></div>
              <div className="my-1 h-1.5 rounded bg-line" aria-hidden><div className="h-full rounded bg-accent" style={{ width: `${m.score * 100}%` }} /></div>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted">{([['lesson', m.lesson, t('lc.skill.lesson')], ['quiz', (m.quiz ?? 0) >= 70, m.quiz === null ? t('lc.skill.quiz0') : t('lc.skill.quiz', { n: m.quiz })], ['fault', m.fault, t('lc.skill.fault')], ['run', m.run, t('lc.skill.run')]] as const).filter(([, v]) => v !== null).map(([k, v, x]) => <span key={k} className={`inline-flex items-center gap-0.5 ${v ? 'text-ok' : ''}`}>{v ? <Check size={12} aria-hidden /> : <span aria-hidden>○</span>}{x}</span>)}</div></li>))}</ul>
        </Section>
        <div className="min-w-0 space-y-3">
          <Section id="weak" title={t('lc.weak')}>{bad.length ? <ul className="space-y-1 text-sm">{bad.map((m) => <li key={m.skill}><b>{t(`system.${m.skill}`)}</b>{m.wrong > 0 && `: ${t('qz.wrongN', { n: m.wrong })}`}</li>)}</ul> : <p className="text-sm">{t('lc.weak.none')}</p>}</Section>
          <Section id="mine" title={t('lc.results')}>
            <Labeled label={t('lc.name')}><input className="field" name="student" maxLength={80} autoComplete="off" value={s.name} onChange={(e) => s.set({ name: e.target.value })} /></Labeled>
            <table className="my-2 w-full text-sm"><tbody>{rows.map(([k, v]) => <tr key={k}><th className="cell text-left font-normal">{t(k)}</th><td className="cell text-right font-semibold">{v}</td></tr>)}</tbody></table>
            <div className="noprint flex flex-wrap gap-2"><button className="btn text-sm" onClick={save}>{t('lc.save')}</button><button className="btn text-sm" onClick={() => window.print()}>{t('lc.print')}</button><button className="btn text-sm" onBlur={() => setSure(false)} onClick={() => { if (sure) s.set({ ...EMPTY }); setSure(!sure); }}>{t(sure ? 'lc.resetAsk' : 'lc.reset')}</button></div>
            <p className="mt-2 text-sm">{t('lc.honest')}</p>
          </Section>
          <Section id="level" title={t('lc.level')} className="noprint"><p className="mb-2 text-sm text-muted">{t('lc.level.t')}</p><div className="grid gap-1.5">{([1, 2, 3] as Level[]).map((l) => <button key={l} aria-pressed={level === l} className={`btn h-auto min-h-10 justify-start py-1.5 text-left whitespace-normal ${level === l ? 'btn-on' : ''}`} onClick={() => setPref({ level: l })}><span><b>{t(`level.${l}`)}.</b> {t(`lc.level.${l}`)}</span></button>)}</div></Section>
        </div>
      </div>
    </div>);
}

// ---------------------------------------------------------------- lists
function Lessons() {
  const results = useLearn((s) => s.results), run = useStart();
  return (
    <Section id="lessons" title={t('lp.list')}><p className="mb-3 text-sm text-muted">{t('lp.intro')}</p>
      <ul className={GRID}>{LESSONS.map((l) => { const r = results[l.id]; return (
        <li key={l.id} className={CARD}><div className="text-sm text-muted">{t(`system.${l.system}`)}</div><h3 className="font-semibold">{t(`les.${l.id}.title`)}</h3><p className="mt-1 mb-3 text-sm">{t(`les.${l.id}.goal`)}</p>
          <div className="mt-auto flex flex-wrap items-center gap-3"><button className="btn btn-on text-sm" onClick={() => run.lesson(l.id)}>{t(r ? 'lp.again' : 'lp.start')}</button>{r && <span className="text-sm"><Status tone="ok">{t('lp.completed')}</Status> <span className="text-muted">{t('lp.first', { n: r.first, m: r.of })}</span></span>}</div></li>); })}</ul>
      <p className="mt-3 text-xs text-muted">{t('lp.stored')}</p>
    </Section>);
}
function Journeys() {
  const done = useLearn((s) => s.journeys), run = useStart();
  return <Section id="journeys" title={t('lc.tab.journeys')}><p className="mb-3 text-sm text-muted">{t('jo.intro')}</p><ul className={GRID}>{JOURNEYS.map((j) => <li key={j.id} className={CARD}><h3 className="font-semibold">{t(`jo.${j.id}`)}</h3><p className="mt-1 mb-3 text-sm">{t(`jo.${j.id}.about`)}. {t('jo.stops', { n: j.stops.length })}</p><div className="mt-auto flex items-center gap-3"><button className="btn btn-on text-sm" onClick={() => run.journey(j.id)}>{t('jo.start')}</button>{done[j.id] && <Status tone="ok">{t('lp.completed')}</Status>}</div></li>)}</ul></Section>;
}
function Faults() {
  const got = useLearn((s) => s.faults), run = useStart();
  return (
    <div className="space-y-3"><p className="max-w-prose text-sm">{t('ff.intro')}</p><Section id="code" title={t('in.enter')}><p className="mb-2 text-sm text-muted">{t('in.enterT')}</p><CodeEntry /></Section>
      {[1, 2, 3].map((l) => <Section key={l} id={`level${l}`} title={t(`ff.level.${l}`)}><ul className={GRID}>{EXERCISES.filter((e) => e.level === l).map((e) => { const r = got[e.id]; return (
        <li key={e.id} className={CARD}><h3 className="font-semibold">{t(`ff.${e.id}`)}</h3><p className="mt-1 mb-3 text-sm">{t(`ff.${e.id}.call`)}</p><div className="mt-auto flex flex-wrap items-center gap-3"><button className="btn btn-on text-sm" data-fault={e.id} onClick={() => run.fault(e.id)}>{t(r ? 'ff.again' : 'ff.start')}</button>{r && <Status tone={r.best >= PASS ? 'ok' : 'warn'}>{t('ff.best', { n: r.best })}</Status>}</div></li>); })}</ul></Section>)}
    </div>);
}
function Repairs() {
  const done = useLearn((s) => s.repairs), [kit, setKit] = useState<Kit | null>(null);
  if (kit) return <Section id="kit" title={t(`kit.${kit}`)}><div className="max-w-2xl"><Repair key={kit} kit={kit} onEnd={() => setKit(null)} /></div></Section>;
  return <Section id="kits" title={t('kit.title')}><p className="mb-1 text-sm">{t('kit.intro')}</p><p className="mb-3 text-sm text-muted">{t('kit.rule')}</p><ul className={GRID}>{KITS.map((k) => <li key={k} className={CARD}><h3 className="mb-3 font-semibold">{t(`kit.${k}`)}</h3><div className="mt-auto flex flex-wrap items-center gap-3"><button className="btn btn-on text-sm" onClick={() => setKit(k)}>{t('kit.start')}</button>{done[k] && <Status tone={done[k].wrong ? 'info' : 'ok'}>{done[k].wrong ? t('kit.done2', { n: done[k].wrong }) : t('kit.done')}</Status>}</div></li>)}</ul></Section>;
}
function Shifts() {
  const got = useLearn((s) => s.shifts), run = useStart();
  return <Section id="shifts" title={t('lc.tab.shifts')}><p className="mb-3 max-w-prose text-sm">{t('sh.intro')} {t('sh.help')}</p><ul className={GRID}>{SHIFTS.map((s) => <li key={s.id} className={CARD}><h3 className="font-semibold">{t(`sc.${s.id}`)}</h3><p className="mt-1 mb-3 text-sm">{t(`sc.${s.id}.about`)}</p><div className="mt-auto flex flex-wrap items-center gap-3"><button className="btn btn-on text-sm" data-shift={s.id} onClick={() => run.shift(s.id)}>{t('sh.start')}</button>{got[s.id] && <Status tone={got[s.id]!.best >= 70 ? 'ok' : 'info'}>{t('sh.best', { n: got[s.id]!.best })}</Status>}</div></li>)}</ul></Section>;
}
function Glossary() {
  const [q, setQ] = useState(''), nav = useNavigate(), all = Object.keys(GLOSSARY).sort((a, b) => word(a).localeCompare(word(b))), x = q.trim().toLowerCase(), hit = all.filter((k) => `${t(`gl.${k}`)} ${t(`gl.${k}.d`)}`.toLowerCase().includes(x));
  return (
    <Section id="glossary" title={t('lc.tab.glossary')} tools={<input className="field w-44 text-sm" type="search" aria-label={t('gl.search')} placeholder={t('gl.search')} value={q} onChange={(e) => setQ(e.target.value)} />}><p className="mb-2 text-sm text-muted">{t('gl.intro')} <span aria-live="polite">{t('gl.count', { n: hit.length })}</span></p>
      <dl className="grid gap-x-6 md:grid-cols-2 2xl:grid-cols-3">{hit.map((k) => <div key={k} className="border-b border-line py-2"><dt className="font-semibold">{word(k)}</dt><dd className="flex items-start gap-2 text-sm"><span className="min-w-0 flex-1">{t(`gl.${k}.d`)}</span><button className="btn shrink-0 px-2" aria-label={`${t('gl.show')}: ${word(k)}`} title={t('gl.show')} onClick={() => void nav(`/3d?asset=${encodeURIComponent(GLOSSARY[k]!)}`)}><Box size={16} aria-hidden /></button></dd></div>)}</dl>
    </Section>);
}
