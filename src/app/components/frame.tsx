import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp, X, type LucideIcon } from 'lucide-react';
import { useLearn } from '@/learn/store';
import { t } from '@/i18n';

/** Frame of every learning panel. It is a part of the page layout, so it never covers the controls. */
export function Frame({ label, title, sub, icon: I, done, leave, onLeave, foot, children, data }: { label: string; title: string; sub?: string; icon: LucideIcon; done?: number; leave?: string; onLeave?: () => void; foot?: ReactNode; children: ReactNode; data?: Record<`data-${string}`, string | number | boolean> }) {
  const folded = useLearn((s) => s.folded), set = useLearn((s) => s.set);
  return (
    <aside className="noprint flex shrink-0 flex-col border-line bg-panel max-md:max-h-[42dvh] max-md:border-b md:order-last md:w-80 md:border-l" aria-label={label} {...data}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <I size={18} aria-hidden className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1 leading-tight"><b className="block truncate text-sm">{title}</b>{sub && <span className="text-xs text-muted">{sub}</span>}</div>
        <button className="btn min-h-8 border-transparent px-1.5" aria-label={t(folded ? 'lp.unfold' : 'lp.fold')} aria-expanded={!folded} onClick={() => set({ folded: !folded })}>{folded ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}</button>
        {onLeave && <button className="btn min-h-8 border-transparent px-1.5" aria-label={leave} title={leave} onClick={onLeave}><X size={18} aria-hidden /></button>}
      </div>
      {done !== undefined && <div className="h-1 bg-panel2" aria-hidden><div className="h-full bg-accent" style={{ width: `${100 * done}%` }} /></div>}
      {!folded && <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm" aria-live="polite" tabIndex={0}>{children}</div>}
      {foot && <div className="flex flex-wrap justify-between gap-2 border-t border-line px-3 py-2">{foot}</div>}
    </aside>
  );
}
