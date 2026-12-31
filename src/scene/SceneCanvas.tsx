import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { World } from './world';
import { simClock, useTwin } from '@/twin/store';
import { usePrefs } from '@/twin/prefs';
import { t } from '@/i18n';
import { nameOf } from '@/app/components/ui';

export const stats = { fps: 0, calls: 0, tris: 0, geometries: 0, textures: 0 };
type Q = 'low' | 'medium' | 'high';

function Driver({ world, labels }: { world: World; labels: React.RefObject<HTMLDivElement | null> }) {
  const { gl, camera, size, setDpr } = useThree();
  const pref = usePrefs((s) => s.quality);
  const auto = useRef({ q: (matchMedia('(pointer: coarse)').matches ? 'low' : 'medium') as Q, n: 0, t: performance.now(), good: 0 });
  const pool = useRef<HTMLButtonElement[]>([]);
  useEffect(() => {
    const off = world.rig.attach(gl.domElement);
    world.rig.onTap = (x, y) => {
      const r = gl.domElement.getBoundingClientRect(), c = new THREE.Raycaster();
      c.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
      useTwin.getState().select(world.pick(c.ray));
    };
    return off;
  }, [world, gl, camera]);
  useFrame(() => {
    const snap = useTwin.getState().snap;
    if (!snap) return;
    const a = auto.current, now = performance.now();
    a.n++;
    if (now - a.t > 2000) {
      stats.fps = (a.n * 1000) / (now - a.t); a.n = 0; a.t = now;
      if (pref === 'auto') { if (stats.fps < 24 && a.q !== 'low') { a.q = a.q === 'high' ? 'medium' : 'low'; a.good = -20; } else if (stats.fps > 55 && ++a.good > 4 && a.q !== 'high') { a.q = a.q === 'low' ? 'medium' : 'high'; a.good = 0; } }
    }
    const q = new URLSearchParams(location.search).get('quality') as Q | null ?? (pref === 'auto' ? a.q : pref);
    if (world.quality !== q || !world.sky.sun.userData.ready) {
      world.quality = q; world.sky.sun.userData.ready = true;
      setDpr(q === 'high' ? Math.min(2, devicePixelRatio) : q === 'medium' ? Math.min(1.5, devicePixelRatio) : 1);
      const m = q === 'high' ? 4096 : 2048; world.sky.sun.shadow.mapSize.set(m, m); world.sky.sun.shadow.map?.dispose(); world.sky.sun.shadow.map = null;
      gl.shadowMap.enabled = q !== 'low';
    }
    const cam = camera as THREE.PerspectiveCamera;
    world.update(snap, simClock.tick(performance.now()), simClock.cuts, cam, gl, size.height * gl.getPixelRatio());
    gl.info.autoReset = false; gl.info.reset();
    gl.render(world.scene, cam);
    stats.calls = gl.info.render.calls; stats.tris = gl.info.render.triangles; stats.geometries = gl.info.memory.geometries; stats.textures = gl.info.memory.textures;
    drawLabels(world, cam, size.width, size.height, labels.current, pool.current);
  }, 1);
  return null;
}

const used: [number, number, number, number][] = [], v = new THREE.Vector3();
/** Labels are HTML buttons from a fixed pool, so they stay sharp and a keyboard can reach them. */
function drawLabels(world: World, cam: THREE.PerspectiveCamera, w: number, h: number, box: HTMLDivElement | null, pool: HTMLButtonElement[]) {
  if (!box) return;
  used.length = 0;
  let n = 0;
  const max = w < 600 ? 14 : 34, list = [...world.labels].sort((a, b) => a.rank - b.rank);
  for (const l of list) {
    if (n >= max) break;
    v.set(l.x, l.y, l.z).project(cam);
    if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
    const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h, text = l.text || nameOf(l.id), bw = Math.min(180, text.length * 7 + 18), bh = 24;
    const r: [number, number, number, number] = [x - bw / 2, y - bh, x + bw / 2, y];
    if (used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue;
    used.push(r);
    let el = pool[n];
    if (!el) { el = document.createElement('button'); el.className = 'd3label'; el.tabIndex = -1; el.addEventListener('click', () => useTwin.getState().select(el!.dataset.id!)); box.append(el); pool.push(el); }
    if (el.dataset.id !== l.id || el.dataset.tone !== l.tone || el.dataset.text !== text) { el.dataset.id = l.id; el.dataset.tone = l.tone; el.dataset.text = text; el.textContent = l.tone === 'warn' || l.tone === 'crit' ? `⚠ ${text}` : text; }
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; el.style.display = '';
    n++;
  }
  for (let i = n; i < pool.length; i++) pool[i]!.style.display = 'none';
}

const HAS_GL = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } })();

export function SceneCanvas({ world, label }: { world: World; label: string }) {
  const labels = useRef<HTMLDivElement>(null);
  if (!HAS_GL) return <div className="absolute inset-0 flex items-center justify-center p-6 pl-20" role="status"><div className="max-w-md rounded-lg border border-line bg-panel p-4"><h2 className="font-semibold">{t('d3.noGl')}</h2><p className="mt-1 text-muted">{t('d3.noGlT')}</p></div></div>;
  return (
    <div className="absolute inset-0 touch-none overflow-hidden" role="group" aria-label={label}>
      <Canvas shadows="percentage" dpr={1} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: 45, near: 1, far: 16000, position: [300, 400, 1100] }} onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}>
        <Driver world={world} labels={labels} />
      </Canvas>
      <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
