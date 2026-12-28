import type { Module } from '../context';
import { BOARDS } from '@/seed/core';

/** First version of the supply check: every board is alive unless it trips. The network model replaces it in phase 5. */
export const supply: Module<Record<string, never>> = {
  id: 'supply',
  init(ctx) {
    for (const b of BOARDS) ctx.state.supply[b.id] = { on: true, src: 'grid', ev: 1, since: ctx.t };
    return {};
  },
  step(ctx) {
    for (const b of BOARDS) {
      const s = ctx.state.supply[b.id]!;
      const on = !ctx.fault(b.id, 'board_trip');
      if (on !== s.on) {
        s.on = on; s.src = on ? 'grid' : 'none'; s.since = ctx.t;
        s.ev = ctx.emit(on ? 'board_on' : 'board_off', b.id, undefined, { cause: ctx.faultEvent(b.id, 'board_trip') ?? s.ev });
      }
      ctx.alarm(b.id, 'EL_BOARD_DEAD', !on, s.ev);
    }
  },
};
