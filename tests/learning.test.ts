import { describe, expect, it } from 'vitest';
import { pieces } from '@/app/components/rich';
import { makeQuiz } from '@/app/components/quiz';
import { has, t } from '@/i18n';
import { LESSONS, LOOK } from '@/learn/lessons';
import { GLOSSARY } from '@/learn/glossary';
import { JOURNEYS } from '@/learn/journeys';
import { cell, fromFile, next, skillMap, summary, toFile, weak } from '@/learn/progress';
import { debrief } from '@/learn/run';
import { score } from '@/learn/score';
import { SHIFTS } from '@/learn/shifts';
import { EMPTY, type Results } from '@/learn/store';
import { PAGES } from '@/app/nav';
import { REGISTRY } from '@/seed/registry';
import { play } from './scenarios';

const at = '2027-01-01T00:00:00Z', R = (p: Partial<Results>): Results => ({ ...structuredClone(EMPTY), ...p });
describe('learning content', () => {
  it('has a lesson for every system, two for the whole airport, and a place in 3D for each', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(18); expect(LESSONS.filter((l) => l.system === 'operations')).toHaveLength(2);
    for (const l of LESSONS) expect(REGISTRY.assets.has(LOOK[l.id]!), l.id).toBe(true);
  });
  it('has five journeys whose stops exist', () => {
    expect(JOURNEYS.map((j) => j.id)).toEqual(['passenger', 'bag', 'aircraft', 'fuel', 'kwh']);
    for (const j of JOURNEYS) { expect(has(`jo.${j.id}.${j.stops.length}`)).toBe(false); j.stops.forEach((s, i) => { expect(has(`jo.${j.id}.${i}`), `${j.id} ${i}`).toBe(true); expect(REGISTRY.assets.has(s.asset), s.asset).toBe(true); expect(PAGES.some((p) => p.path === s.page), s.page).toBe(true); for (const p of s.points) expect(REGISTRY.points.has(p), p).toBe(true); }); }
  });
  it('explains every word of the glossary and shows it in 3D', () => {
    const keys = Object.keys(GLOSSARY); expect(keys.length).toBeGreaterThan(75);
    for (const k of keys) { expect(has(`gl.${k}`) && has(`gl.${k}.d`), k).toBe(true); expect(REGISTRY.assets.has(GLOSSARY[k]!), `${k} ${GLOSSARY[k]}`).toBe(true); }
    const all = keys.flatMap((k) => t(`gl.${k}`).toLowerCase().split(',').map((w) => w.trim())); expect(new Set(all).size).toBe(all.length);
  });
  it('finds the words in a text once, and keeps the text', () => {
    const s = 'The UPS feeds the runway. The ups and downs of a UPS, the apron and a circuit breaker.', p = pieces(s);
    expect(p.map((x) => (typeof x === 'string' ? x : x.w)).join('')).toBe(s); expect(p.filter((x) => typeof x !== 'string').map((x) => (x as { key: string }).key)).toEqual(['ups', 'apron', 'breaker']);
  });
  it('mixes old mistakes into a quiz', () => {
    const q = makeQuiz('water', ['fuel.1', 'water.2', 'hvac.0', 'it.4', 'pax.1'], 'w'); expect(q.list).toHaveLength(9); expect(q.list.filter((x) => x.startsWith('water.'))).toHaveLength(6); expect(q.old).toContain('water.2');
    const m = makeQuiz('mixed', ['fuel.1'], 'w'); expect(m.list).toHaveLength(12); expect(m.list).toContain('fuel.1'); expect(new Set(m.list).size).toBe(12);
  });
});
describe('progress and result files', () => {
  const done = R({ results: { day1: { at, first: 2, of: 2 }, water1: { at, first: 1, of: 2 } }, quiz: { water: { best: 3, of: 6, n: 1, at } }, wrong: ['water.1', 'water.4'], faults: { tap: { best: 90, n: 1, at } } });
  it('suggests the next step and knows the weak topics', () => {
    expect(next(R({}))).toEqual({ do: 'lesson', id: 'day1' }); expect(next(done)).toEqual({ do: 'quiz', id: 'water' }); expect(weak(done).map((m) => m.skill)).toEqual(['water']);
    const m = skillMap(done).find((x) => x.skill === 'water')!; expect([m.lesson, m.quiz, m.fault, m.run]).toEqual([true, 50, true, false]); expect(m.score).toBeCloseTo(0.625);
    expect(summary(done)).toMatchObject({ lessons: 2, quiz: 50, faults: 1, weak: 'water' });
  });
  it('writes and reads a result file, and refuses other files', () => {
    const f = toFile(' Neema ', done, at); expect(fromFile(JSON.stringify(f))).toEqual(f); expect(f.name).toBe('Neema');
    for (const bad of ['', 'null', '[]', '{"app":"x"}', '{"app":"mr0-results","name":"a","quiz":{"water":{"best":"x","of":6}}}', '{"app":"mr0-results","name":"a","results":5}', '{"app":"mr0-results","name":"a","wrong":[1]}']) expect(fromFile(bad), bad).toBeNull();
    expect(cell('=1+1')).toBe("'=1+1"); expect(cell('a,"b"')).toBe('"a,""b"""');
  });
});
describe('shift challenge', () => {
  for (const S of SHIFTS) it(`${S.id}: good work gets many points and no work gets few`, () => {
    for (const k of ['', '.about', '.1', '.2', '.3', '.tip']) expect(has(`sc.${S.id}${k}`)).toBe(true); S.msgs.forEach((_, i) => { for (const k of ['', '.r', '.x', '.y', '.e']) expect(has(`sc.${S.id}.m${i}${k}`)).toBe(true); });
    const run = (kind: 'alone' | 'best' | 'student') => { const h = play(S, kind); if (kind === 'student') { const jobs = [...S.best]; while (!h.run!.over) { while (jobs.length && h.engine.t >= h.run!.t0 + jobs[0]![0] * 60 + 30) { const [, type, target, args] = jobs.shift()!; h.command({ type, role: 'admin', ...(target ? { target: target as string } : {}), ...(args ? { args: args as Record<string, string> } : {}) }); } h.one(); } } else while (!h.run!.over) h.one(); return h; };
    const a = run('alone'), b = run('best'), y = run('student'), see = SHIFTS.length, ok = { 0: true, 1: true, 2: true }; expect(see).toBe(6);
    const refused = b.engine.state.events.filter((e) => e.type === 'refused').map((e) => `${e.asset} ${String(e.data?.reason)}`); expect(refused).toEqual([]);
    const good = score(S.id, y.run!.samples, a.run!.samples, b.run!.samples, debrief(y.engine, y.run!), ok, y.run!.t0), none = score(S.id, a.run!.samples, a.run!.samples, b.run!.samples, debrief(a.engine, a.run!), {}, a.run!.t0);
    process.stdout.write(''); expect(good.total, JSON.stringify([good, none])).toBeGreaterThanOrEqual(80); expect(none.total, JSON.stringify([none, a.run!.samples.at(-1), b.run!.samples.at(-1)])).toBeLessThanOrEqual(50);
  }, 120_000);
});
