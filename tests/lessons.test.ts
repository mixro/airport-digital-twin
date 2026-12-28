import { describe, expect, it } from 'vitest';
import { Host } from '@/twin/host';
import { LESSONS } from '@/learn/lessons';
import type { LessonCtx } from '@/learn/types';
import type { SimEvent } from '@/engine/types';
import { has } from '@/i18n';
import { PAGES } from '@/app/nav';

/** Plays every lesson in the engine. It proves that a student can finish each step. */
describe('lessons', () => {
  for (const L of LESSONS) {
    it(`${L.id} can be completed from the start to the end`, () => {
      const h = new Host({ seed: 11, startLocalHour: 8, traffic: 1, weather: 'clear' });
      let path = '/learn', selected: string | null = null, why: number | null = null, log: SimEvent[] = [], ev0 = 0, t0 = 0;
      const ctx = (): LessonCtx => { const snap = h.snapshot(); log.push(...snap.newEvents); return { snap, events: log.filter((e) => e.id > ev0), path, selected, why, t0, answers: {} }; };
      L.steps.forEach((s, i) => {
        const where = `${L.id} step ${i}`;
        t0 = ctx().snap.t; ev0 = log[log.length - 1]?.id ?? 0; why = null;
        if (s.k === 'do' || s.k === 'see') {
          expect(s.solve, where).toBeDefined();
          let ok = false;
          for (let n = 0; n < 60 && !ok; n++) {
            const c = ctx();
            for (const a of n === 0 || s.k === 'see' ? s.solve!(c) : [{ wait: 30 }]) {
              if ('go' in a) path = a.go; else if ('select' in a) selected = a.select; else if ('why' in a) why = a.why; else if ('wait' in a) h.engine.run(a.wait);
              else expect(h.engine.commandNow({ type: a.cmd, role: 'student', ...(a.target ? { target: a.target } : {}), ...(a.args ? { args: a.args } : {}) }).ok, `${where} ${a.cmd}`).toBe(true);
            }
            ok = s.check!(ctx());
          }
          expect(ok, where).toBe(true);
        } else if (s.options) { expect(s.right, where).toBeLessThan(s.options); }
        log = log.slice(-2000);
      });
    });
    it(`${L.id} has all texts and pages`, () => {
      for (const k of ['title', 'goal']) expect(has(`les.${L.id}.${k}`), k).toBe(true);
      L.steps.forEach((s, i) => {
        const k = `les.${L.id}.${i}`;
        expect(has(k), k).toBe(true);
        for (let o = 0; o < (s.options ?? 0); o++) expect(has(`${k}.${'abcd'[o]}`), `${k} answer ${o}`).toBe(true);
        if (s.k !== 'read' && s.k !== 'predict') expect(has(`${k}.ok`), `${k}.ok`).toBe(true);
        if (typeof s.go === 'string') expect(PAGES.some((p) => p.path === (s.go as string).split('?')[0]), s.go).toBe(true);
      });
      expect(L.steps.length).toBeGreaterThanOrEqual(6); expect(L.steps.length).toBeLessThanOrEqual(10);
    });
  }
});
