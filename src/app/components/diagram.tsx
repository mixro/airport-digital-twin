import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minus, MoveHorizontal, Plus, X, Scan } from 'lucide-react';
import { t } from '@/i18n';
import { useLow, usePhone } from '../phone';
import { useWidth } from './chart';

interface Props { w: number; h: number; label: string; children: ReactNode; height?: number; /** Zoom at the start on a phone. Without it, the text of the diagram decides. */ start?: number; /** Begin in the middle instead of at the left side. */ middle?: boolean }
/** SVG diagram with zoom, pan, pinch and a full view that closes with Esc. */
export function Diagram(p: Props) {
  const [full, setFull] = useState(false), phone = usePhone(), low = useLow();
  useEffect(() => {
    if (!full) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [full]);
  const View = phone || low ? Swipe : Wide;
  return (
    <div className={full ? 'fixed inset-0 z-50 flex flex-col bg-panel p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'relative'} role={full ? 'dialog' : undefined} aria-label={full ? p.label : undefined}>
      <View key={full ? 'full' : 'page'} {...p} full={full} toggle={() => setFull(!full)} />
    </div>
  );
}
type ViewProps = Props & { full: boolean; toggle: () => void };

function Bar({ zoom, fit, full, toggle, hint }: { zoom: (f: number) => void; fit: () => void; full: boolean; toggle: () => void; hint?: boolean }) {
  return (
    <div className="noprint mb-2 flex items-center justify-end gap-1">
      {hint && <span className="mr-auto flex items-center gap-1 text-xs text-muted"><MoveHorizontal size={16} aria-hidden />{t('dia.swipe')}</span>}
      <button className="btn px-2" onClick={() => zoom(1.4)} aria-label={t('dia.in')}><Plus size={16} aria-hidden /></button>
      <button className="btn px-2" onClick={() => zoom(1 / 1.4)} aria-label={t('dia.out')}><Minus size={16} aria-hidden /></button>
      <button className="btn px-2" onClick={fit} aria-label={t('dia.fit')}><Scan size={16} aria-hidden /></button>
      <button className="btn text-sm" onClick={toggle}>{full ? <X size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}{t(full ? 'dia.leave' : 'dia.full')}</button>
    </div>
  );
}

/** Phone: the diagram is as large as its text needs, and the finger moves it like every other list. */
function Swipe({ w, h, label, children, full, toggle, start, middle }: ViewProps) {
  const [box, bw] = useWidth<HTMLDivElement>(), [bh, setBh] = useState(0), [z, setZ] = useState<number | null>(null);
  useLayoutEffect(() => { if (full) setBh(box.current?.clientHeight ?? 0); }, [full, box, bw]);
  const least = Math.min(1, full && bh ? (bh * w) / h / bw : 1);
  const first = full ? Math.max(1, Math.min(((bh || 600) * w) / h, w * 1.1) / bw) : start ?? Math.min(3, Math.max(1, (w * 0.78) / bw));
  const k = Math.max(least, z ?? first), px = Math.round(bw * k), at = useRef({ x: middle ? 0.5 : 0, y: 0, cx: middle ? 0.5 : 0, cy: 0 });
  // The point under the fingers, or the middle of the picture, stays where it is.
  useLayoutEffect(() => { const el = box.current; if (!el) return; const a = at.current; el.scrollLeft = a.x * px - a.cx * el.clientWidth; el.scrollTop = a.y * ((px * h) / w) - a.cy * el.clientHeight; }, [px, h, w, box]);
  const zoom = (f: number, cx = 0.5, cy = 0.5) => { const el = box.current!; at.current = { x: (el.scrollLeft + cx * el.clientWidth) / el.scrollWidth, y: (el.scrollTop + cy * el.clientHeight) / el.scrollHeight, cx, cy }; setZ(Math.min(8, Math.max(least, k * f))); };
  const pinch = useRef(zoom);
  useEffect(() => { pinch.current = zoom; });
  useEffect(() => {
    const el = box.current; if (!el) return; let last = 0;
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const down = (e: TouchEvent) => { if (e.touches.length === 2) { e.preventDefault(); last = gap(e); } };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !last) return; e.preventDefault(); const d = gap(e), r = el.getBoundingClientRect(); if (Math.abs(d / last - 1) < 0.02) return;
      pinch.current(d / last, ((e.touches[0]!.clientX + e.touches[1]!.clientX) / 2 - r.left) / r.width, ((e.touches[0]!.clientY + e.touches[1]!.clientY) / 2 - r.top) / r.height); last = d;
    };
    el.addEventListener('touchstart', down, { passive: false }); el.addEventListener('touchmove', move, { passive: false });
    return () => { el.removeEventListener('touchstart', down); el.removeEventListener('touchmove', move); };
  }, [box]);
  return (
    <>
      <Bar zoom={zoom} fit={() => { at.current = { x: 0, y: 0, cx: 0, cy: 0 }; setZ(1); }} full={full} toggle={toggle} hint={k > 1.02} />
      <div ref={box} className={`overflow-auto overscroll-x-contain ${full ? 'min-h-0 flex-1 overscroll-contain' : 'rounded'}`} tabIndex={0} role="group" aria-label={label}>
        <svg viewBox={`0 0 ${w} ${h}`} width={px} height={(px * h) / w} fontSize={14} fill="var(--ink)" className="block max-w-none touch-manipulation">{children}</svg>
      </div>
    </>
  );
}

function Wide({ w, h, label, children, height, full, toggle }: ViewProps) {
  const [v, setV] = useState({ x: 0, y: 0, k: 1 });
  const svg = useRef<SVGSVGElement>(null);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const clamp = (n: { x: number; y: number; k: number }) => { const k = Math.min(8, Math.max(1, n.k)); return { k, x: Math.min(w - w / k, Math.max(0, n.x)), y: Math.min(h - h / k, Math.max(0, n.y)) }; };
  const zoom = (f: number, cx = 0.5, cy = 0.5) => setV((o) => { const k = Math.min(8, Math.max(1, o.k * f)); return clamp({ k, x: o.x + cx * (w / o.k - w / k), y: o.y + cy * (h / o.k - h / k) }); });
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
  return (
    <>
      <Bar zoom={zoom} fit={() => setV({ x: 0, y: 0, k: 1 })} full={full} toggle={toggle} />
      <svg ref={svg} viewBox={`${v.x} ${v.y} ${w / v.k} ${h / v.k}`} role="group" aria-label={label} fontSize={14} fill="var(--ink)"
        className={full ? 'min-h-0 w-full flex-1 touch-none' : `block w-full ${v.k > 1 ? 'touch-none' : 'touch-pan-y'}`} style={full ? undefined : { maxHeight: height ?? 560 }}
        onPointerDown={(e) => { moved.current = false; ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
        onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); moved.current = false; } }}>
        {children}
      </svg>
    </>
  );
}
