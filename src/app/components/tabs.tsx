import { useEffect, useRef, type ReactNode } from 'react';

/** A row of choices. On a phone it is one line that moves sideways, and the chosen button is always in view. */
export function Tabs({ label, value, children, className = '' }: { label: string; value: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { showInRow(ref.current, ref.current?.querySelector('[aria-pressed="true"]')); }, [value]);
  return <div ref={ref} role="group" aria-label={label} className={`noprint swipe noscroll flex flex-wrap gap-1.5 max-md:flex-nowrap max-md:overflow-x-auto ${className}`}>{children}</div>;
}
/** Moves a row sideways only, so that the page itself does not jump. */
export function showInRow(row: Element | null | undefined, item: Element | null | undefined) {
  if (!row || !item) return;
  const r = row.getBoundingClientRect(), b = item.getBoundingClientRect();
  if (b.left < r.left + 8 || b.right > r.right - 24) row.scrollLeft += b.left - r.left - (r.width - b.width) / 2;
}
