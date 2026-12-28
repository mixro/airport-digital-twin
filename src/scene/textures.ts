import * as THREE from 'three';
import { makeRng } from '@/engine/rng';

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Grey noise around white. It multiplies the vertex colour, so one texture serves many colours. */
export function noiseTexture(kind: 'grass' | 'asphalt' | 'concrete', metres: number) {
  const r = makeRng(5, kind);
  const t = canvas(512, 512, (g) => {
    g.fillStyle = kind === 'grass' ? '#d9d9d9' : '#e8e8e8'; g.fillRect(0, 0, 512, 512);
    const blobs = kind === 'grass' ? 700 : 260;
    for (let i = 0; i < blobs; i++) {
      const x = r.range(0, 512), y = r.range(0, 512), s = r.range(8, 34), a = r.range(0.02, kind === 'grass' ? 0.08 : 0.05);
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s); const c = r.next() > 0.5 ? 255 : 90; d.addColorStop(0, `rgba(${c},${c},${c},${a})`); d.addColorStop(1, `rgba(${c},${c},${c},0)`); g.fillStyle = d; g.fillRect(x + dx - s, y + dy - s, 2 * s, 2 * s); }
    }
    const img = g.getImageData(0, 0, 512, 512), amp = kind === 'grass' ? 46 : 22;
    for (let i = 0; i < img.data.length; i += 4) { const n = (r.next() - 0.5) * amp; img.data[i]! += n; img.data[i + 1]! += n; img.data[i + 2]! += n; }
    g.putImageData(img, 0, 0);
    if (kind === 'concrete') { g.strokeStyle = 'rgba(60,60,60,0.5)'; g.lineWidth = 1.5; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, 512); g.moveTo(0, k * 128); g.lineTo(512, k * 128); g.stroke(); } }
  });
  t.repeat.set(1 / metres, 1 / metres);
  return t;
}
/** Glass front: one bay of 8 m by one floor of 6 m, repeated. */
export function facade(emissive: boolean) {
  const r = makeRng(9, 'facade');
  return canvas(512, 256, (g) => {
    g.fillStyle = emissive ? '#000' : '#cfd6d8'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4; i++) {
      const x = i * 128;
      if (emissive) { const l = 150 + r.range(0, 90); g.fillStyle = `rgb(${l},${l * 0.84},${l * 0.6})`; g.fillRect(x + 7, 22, 114, 226); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 7, 190, 114, 58); }
      else { const d = g.createLinearGradient(0, 22, 0, 250); d.addColorStop(0, '#5f8296'); d.addColorStop(1, '#3d5b6c'); g.fillStyle = d; g.fillRect(x + 7, 22, 114, 226); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 7, 22, 57, 226); }
      g.fillStyle = emissive ? '#000' : '#aeb9bd'; g.fillRect(x + 62, 22, 4, 226); g.fillRect(x + 7, 132, 114, 4);
    }
  });
}
export function cladding() {
  return canvas(256, 256, (g) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(i * 16, 0, 3, 256); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(i * 16 + 4, 0, 2, 256); } });
}
export function sprite(draw: (g: CanvasRenderingContext2D) => void, w = 256, h = 128) { const t = canvas(w, h, draw); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
