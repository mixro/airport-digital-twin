import { EXERCISE, EXERCISES } from './faults';
import { LESSONS } from './lessons';
import { SCENARIO } from './plans';
import { SHIFT } from './shifts';
import { SKILLS, type Skill } from './skills';
import { EMPTY, type Results } from './store';

export const PASS = 60; // marks that count as found
export interface SkillState { skill: Skill; lesson: boolean; quiz: number | null; fault: boolean | null; run: boolean; wrong: number; score: number } // score 0 to 1; fault null: this system has no exercise
export function skillMap(r: Results): SkillState[] {
  const ran = [...Object.keys(r.runs), ...Object.keys(r.shifts)];
  return SKILLS.map((skill) => {
    const lesson = LESSONS.filter((l) => l.system === skill).some((l) => r.results[l.id]), q = r.quiz[skill], quiz = q ? Math.round((100 * q.best) / q.of) : null;
    const own = EXERCISES.filter((e) => e.skill === skill), fault = own.length ? own.some((e) => (r.faults[e.id]?.best ?? 0) >= PASS) : null;
    const run = skill === 'operations' ? Object.keys(r.shifts).length > 0 : skill === 'maintenance' ? Object.keys(r.repairs).length > 0 : ran.some((id) => (SCENARIO.get(id)?.systems as string[] | undefined)?.includes(skill));
    const parts = [lesson ? 1 : 0, (quiz ?? 0) / 100, ...(fault === null ? [] : [fault ? 1 : 0]), run ? 1 : 0];
    return { skill, lesson, quiz, fault, run, wrong: r.wrong.filter((w) => w.startsWith(`${skill}.`)).length, score: parts.reduce((a, b) => a + b, 0) / parts.length };
  });
}
/** Topics with mistakes: open quiz questions, a weak quiz or an exercise that was not solved. The weakest one is first. */
export function weak(r: Results): SkillState[] {
  const bad = (m: SkillState) => m.wrong * 10 + (m.quiz !== null && m.quiz < 70 ? 70 - m.quiz : 0) + 25 * EXERCISES.filter((e) => e.skill === m.skill && r.faults[e.id] && r.faults[e.id]!.best < PASS).length;
  return skillMap(r).filter((m) => bad(m) > 0).sort((a, b) => bad(b) - bad(a));
}
export type Next = { do: 'lesson' | 'quiz' | 'fault' | 'shift'; id: string };
/** One suggestion: first the day lesson, then the weak topics, then the systems in their order, then the shifts. */
export function next(r: Results): Next {
  if (!r.results.day1) return { do: 'lesson', id: 'day1' };
  const w = weak(r)[0]; if (w) return w.lesson ? { do: 'quiz', id: w.skill } : { do: 'lesson', id: LESSONS.find((l) => l.system === w.skill)!.id };
  const m = skillMap(r), begun = m.find((x) => x.lesson && x.quiz === null); if (begun) return { do: 'quiz', id: begun.skill };
  const f = m.find((x) => x.lesson && x.fault === false), e = f && EXERCISES.filter((x) => x.skill === f.skill).sort((a, b) => a.level - b.level)[0]; if (e) return { do: 'fault', id: e.id };
  const l = m.find((x) => !x.lesson); if (l) return { do: 'lesson', id: LESSONS.find((x) => x.system === l.skill)!.id };
  const s = [...SHIFT.keys()].find((k) => (r.shifts[k]?.best ?? 0) < 70); return s ? { do: 'shift', id: s } : { do: 'quiz', id: 'mixed' };
}

// ---------------------------------------------------------------- result files
export interface ResultFile extends Results { app: 'mr0-results'; v: 1; name: string; saved: string }
export const toFile = (name: string, r: Results, saved: string): ResultFile => ({ app: 'mr0-results', v: 1, name: name.trim() || '?', saved, ...pick(r) });
export const pick = (r: Results): Results => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k as keyof Results]])) as unknown as Results;
const rec = (x: unknown): x is Record<string, Record<string, unknown>> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), every = (x: unknown, f: (v: Record<string, unknown>) => boolean) => x === undefined || (rec(x) && Object.values(x).every((v) => rec(v) && f(v)));
/** Reads a result file from outside. It accepts only the known fields with the right kinds of values. */
export function fromFile(text: string): ResultFile | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown> | null; if (!o || typeof o !== 'object' || o.app !== 'mr0-results' || typeof o.name !== 'string') return null;
    const ok = every(o.results, (v) => num(v.first) && num(v.of)) && every(o.quiz, (v) => num(v.best) && num(v.of) && Number(v.of) > 0) && every(o.faults, (v) => num(v.best)) && every(o.repairs, (v) => num(v.wrong)) && every(o.shifts, (v) => num(v.best)) && (o.wrong === undefined || (Array.isArray(o.wrong) && o.wrong.every((x) => typeof x === 'string'))) && [o.journeys, o.runs].every((x) => x === undefined || rec(x));
    if (!ok) return null; const r = o as unknown as Partial<ResultFile>;
    return { app: 'mr0-results', v: 1, name: o.name.slice(0, 80), saved: typeof o.saved === 'string' ? o.saved.slice(0, 40) : '', results: r.results ?? {}, quiz: r.quiz ?? {}, wrong: r.wrong ?? [], faults: r.faults ?? {}, repairs: r.repairs ?? {}, shifts: r.shifts ?? {}, journeys: r.journeys ?? {}, runs: r.runs ?? {} };
  } catch { return null; }
}
/** Key figures of one student, used by the summary, the class table and the CSV file. */
export function summary(r: Results) {
  const q = Object.values(r.quiz), sum = (l: number[]) => l.reduce((a, b) => a + b, 0), m = skillMap(r), w = weak(r)[0];
  return { lessons: Object.keys(r.results).length, quiz: q.length ? Math.round((100 * sum(q.map((x) => x.best))) / sum(q.map((x) => x.of))) : 0, quizzes: q.length, faults: Object.entries(r.faults).filter(([id, f]) => EXERCISE.has(id) && f.best >= PASS).length, repair: Object.keys(r.repairs).length, shift: Math.max(0, ...Object.values(r.shifts).map((s) => s.best)), journeys: Object.keys(r.journeys).length, runs: Object.keys(r.runs).length, score: Math.round((100 * sum(m.map((x) => x.score))) / m.length), weak: w?.skill ?? null };
}
/** One cell of a CSV file. A text that looks like a formula gets a quote, so a spreadsheet does not run it. */
export const cell = (v: string | number) => { const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
