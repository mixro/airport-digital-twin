import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minus, Plus, X, Scan } from 'lucide-react';
import { t } from '@/i18n';

/** SVG diagram with zoom, pan, pinch and a full view that closes with Esc. */
export function Diagram({ w, h, label, children, height }: { w: number; h: number; label: string; children: ReactNode; height?: number }) {
  const [full, setFull] = useState(false);
  const [v, setV] = useState({ x: 0, y: 0, k: 1 });
  const svg = useRef<SVGSVGElement>(null);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const clamp = (n: { x: number; y: number; k: number }) => { const k = Math.min(8, Math.max(1, n.k)); return { k, x: Math.min(w - w / k, Math.max(0, n.x)), y: Math.min(h - h / k, Math.max(0, n.y)) }; };
  const zoom = (f: number, cx = 0.5, cy = 0.5) => setV((o) => { const k = Math.min(8, Math.max(1, o.k * f)); return clamp({ k, x: o.x + cx * (w / o.k - w / k), y: o.y + cy * (h / o.k - h / k) }); });
  useEffect(() => {
    if (!full) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [full]);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const f = (e: WheelEvent) => { if (!full && !e.ctrlKey) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  });
  const move = (e: React.PointerEvent) => {
    const p = ptrs.current, old = p.get(e.pointerId), r = svg.current!.getBoundingClientRect();
    if (!old) return;
    const others = [...p.entries()].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
    if (others[0]) { const d = (q: { x: number; y: number }) => Math.hypot(q.x - others[0]!.x, q.y - others[0]!.y); zoom(d({ x: e.clientX, y: e.clientY }) / Math.max(1, d(old))); }
    else if (v.k > 1) { const s = Math.min(r.width / (w / v.k), r.height / (h / v.k)); const dx = e.clientX - old.x, dy = e.clientY - old.y; if (Math.abs(dx) + Math.abs(dy) > 1) moved.current = true; setV((o) => clamp({ ...o, x: o.x - dx / s, y: o.y - dy / s })); }
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId); };
  const bar = (
    <div className="noprint flex gap-1">
      <button className="btn px-2" onClick={() => zoom(1.4)} aria-label={t('dia.in')}><Plus size={16} aria-hidden /></button>
      <button className="btn px-2" onClick={() => zoom(1 / 1.4)} aria-label={t('dia.out')}><Minus size={16} aria-hidden /></button>
      <button className="btn px-2" onClick={() => setV({ x: 0, y: 0, k: 1 })} aria-label={t('dia.fit')}><Scan size={16} aria-hidden /></button>
      <button className="btn text-sm" onClick={() => setFull(!full)}>{full ? <X size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}{t(full ? 'dia.leave' : 'dia.full')}</button>
    </div>
  );
  return (
    <div className={full ? 'fixed inset-0 z-50 flex flex-col bg-panel p-2' : 'relative'} role={full ? 'dialog' : undefined} aria-label={full ? label : undefined}>
      <div className="mb-2 flex justify-end">{bar}</div>
      <svg ref={svg} viewBox={`${v.x} ${v.y} ${w / v.k} ${h / v.k}`} role="group" aria-label={label} fontSize={14} fill="var(--ink)"
        className={full ? 'min-h-0 w-full flex-1 touch-none' : `block w-full ${v.k > 1 ? 'touch-none' : 'touch-pan-y'}`} style={full ? undefined : { maxHeight: height ?? 560 }}
        onPointerDown={(e) => { moved.current = false; ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
        onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); moved.current = false; } }}>
        {children}
      </svg>
    </div>
  );
}
