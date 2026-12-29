/// <reference lib="webworker" />
import { Host } from './host';
import { loadSession, saveSession } from './storage';
import type { FromWorker, ToWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;
let host: Host | undefined;
let build = '';
let last = performance.now();
let lastSnap = 0;
let dirty = false; // the twin moved after the last snapshot
let lastSave = performance.now();
const post = (m: FromWorker) => self.postMessage(m);
const send = () => { if (host) { post({ k: 'snap', s: host.snapshot() }); dirty = false; lastSnap = performance.now(); } };

setInterval(() => {
  const now = performance.now();
  const dt = Math.min(500, now - last);
  last = now;
  if (!host) return;
  try {
    if (host.tick(dt)) dirty = true;
    if (dirty && now - lastSnap >= 240) send();
    if (now - lastSave > 20_000) { lastSave = now; void saveSession(host.save(build)); }
  } catch (e) { post({ k: 'error', message: e instanceof Error ? (e.stack ?? e.message) : String(e) }); host.speed = 0; }
}, 50);

self.onmessage = async (m: MessageEvent<ToWorker>) => {
  const d = m.data;
  try {
    if (d.k === 'init') {
      build = d.build;
      const saved = d.fresh ? undefined : await loadSession();
      host = new Host(d.cfg);
      if (saved) host.restore(saved, build);
      last = performance.now();
      send();
      return;
    }
    if (!host) return;
    let r: unknown;
    if (d.k === 'command') r = host.command(d.cmd);
    else if (d.k === 'control') { r = host.control(d.c); if (['run', 'leave', 'reset'].includes(d.c.op)) lastSave = -1e9; } // save soon, so that a reload finds the run
    else r = host.query(d.q);
    post({ k: 'reply', n: d.n, r });
    if (d.k !== 'query') send();
  } catch (e) { post({ k: 'error', message: e instanceof Error ? (e.stack ?? e.message) : String(e) }); }
};
