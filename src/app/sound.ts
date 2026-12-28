import { useEffect } from 'react';
import { noiseRadius } from '@/scene/noise';
import type { World } from '@/scene/world';
import { usePrefs } from '@/twin/prefs';
import { useTwin } from '@/twin/store';
import type { TrafficState } from '@/engine/systems/traffic';

/** Optional sound. Every sound is made by the browser, so there are no sound files. It is off until the user switches it on. */
let ctx: AudioContext | undefined;
const audio = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); return ctx; };
function tone(freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine') {
  const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at; o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.05);
}
let noise: AudioBuffer | undefined;
function hiss() { const a = audio(); if (!noise) { noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = a.createBufferSource(); s.buffer = noise; s.loop = true; return s; }
export const SOUNDS = {
  alarm: (prio: number) => { for (let i = 0; i < (prio === 1 ? 3 : prio === 2 ? 2 : 1); i++) tone(prio === 1 ? 880 : 660, i * 0.22, 0.16, 0.12, 'triangle'); },
  chime: () => { tone(784, 0, 0.9, 0.09); tone(659, 0.35, 0.9, 0.09); tone(523, 0.7, 1.2, 0.09); },
  radio: () => { const a = audio(), s = hiss(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime; f.type = 'bandpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.05, t); g.gain.setValueAtTime(0, t + 0.12); s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + 0.15); tone(1200, 0.14, 0.08, 0.04, 'square'); },
};
const CHIME = new Set(['fl_boarding']), RADIO = new Set(['fl_landed', 'fl_airborne', 'fl_push', 'fl_goaround']);
/** Plays alarms, chimes and radio tones for new events. At most one sound of a kind in two seconds. */
export function useEventSound() {
  const on = usePrefs((s) => s.sound);
  useEffect(() => {
    if (!on) return; audio(); let last = useTwin.getState().events.at(-1)?.id ?? 0; const free: Record<string, number> = {};
    const play = (k: string, f: () => void) => { const n = performance.now(); if (n < (free[k] ?? 0)) return; free[k] = n + 2000; f(); };
    return useTwin.subscribe((s, old) => {
      if (s.events === old.events) return; const fresh = s.events.filter((e) => e.id > last); last = s.events.at(-1)?.id ?? 0; let prio = 9;
      for (const e of fresh) { if (e.type === 'alarm_on') prio = Math.min(prio, s.snap?.alarms.find((a) => a.ev === e.id)?.prio ?? 3); else if (CHIME.has(e.type)) play('chime', SOUNDS.chime); else if (RADIO.has(e.type)) play('radio', SOUNDS.radio); }
      if (prio < 4) play('alarm', () => SOUNDS.alarm(prio));
    });
  }, [on]);
}
/** Engine noise in the 3D airport. The nearest aircraft with running engines decides how loud it is. */
export function useEngineSound(world: World | null) {
  const on = usePrefs((s) => s.sound);
  useEffect(() => {
    if (!on || !world) return; const a = audio(), s = hiss(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; s.connect(f).connect(g).connect(a.destination); s.start();
    const id = setInterval(() => {
      const snap = useTwin.getState().snap, tr = snap?.mods.traffic as TrafficState | undefined, eye = world.eye; let v = 0;
      if (snap?.speed && tr && !document.hidden) for (const i of world.items()) if (i.id.startsWith('AC-')) { const st = tr.flights[i.id]?.st ?? '', r = noiseRadius(st, 45, 0); if (r) v = Math.max(v, Math.min(1, (r * 0.06) / Math.max(40, Math.hypot(i.x - eye.x, i.y - eye.y, i.z - eye.z)))); }
      g.gain.setTargetAtTime(v * 0.25, a.currentTime, 0.3); f.frequency.setTargetAtTime(250 + v * 900, a.currentTime, 0.3);
    }, 300);
    return () => { clearInterval(id); s.stop(); g.disconnect(); };
  }, [on, world]);
}
