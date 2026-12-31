import { useEffect, useSyncExternalStore } from 'react';

/** Phones and small windows. The styles use the same width. */
const PHONE = '(max-width: 767px)', LOW = '(max-height: 500px)';
function useMedia(q: string) {
  return useSyncExternalStore((f) => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(q).matches);
}
export const usePhone = () => useMedia(PHONE);
/** A phone that lies on its side. */
export const useLow = () => useMedia(LOW);

/** On a phone a detail panel is often below the picture. This brings it into view when the user has chosen something, and only when it cannot be seen. */
export function reveal(id: string) {
  if (!matchMedia(PHONE).matches) return;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector(`[data-section="${id}"]`), main = document.getElementById('main'); if (!el || !main) return;
    const top = el.getBoundingClientRect().top, box = main.getBoundingClientRect();
    if (top > box.top && top < box.top + box.height * 0.6) return;
    main.scrollBy({ top: top - box.top - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }));
}

/** On a phone a table with the class "cards" shows each row as a card. Each value then needs the name of its column. */
export function useCardLabels() {
  useEffect(() => {
    let wait = 0;
    const label = () => {
      wait = 0;
      for (const table of document.querySelectorAll<HTMLTableElement>('table.cards')) {
        const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map((x) => x.textContent ?? '');
        for (const row of table.tBodies[0]?.rows ?? []) [...row.cells].forEach((c, i) => { if (c.dataset.l !== heads[i]) c.dataset.l = heads[i] ?? ''; });
      }
    };
    const watch = new MutationObserver(() => { wait ||= requestAnimationFrame(label); });
    label(); watch.observe(document.body, { childList: true, subtree: true });
    return () => { watch.disconnect(); cancelAnimationFrame(wait); };
  }, []);
}
