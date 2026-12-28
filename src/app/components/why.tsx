import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import type { SimEvent } from '@/engine/types';
import { eventText, t } from '@/i18n';
import { hms } from '@/engine/time';
import { query, useTwin } from '@/twin/store';
import { nameOf } from './ui';

export const useWhy = create<{ id: number | null; locked: boolean; open(id: number | null): void }>((set) => ({ id: null, locked: false, open: (id) => set({ id }) }));
export function WhyButton({ ev }: { ev: number }) {
  const { open, locked } = useWhy();
  return <button className="btn text-sm" disabled={locked} title={locked ? t('why.locked') : undefined} onClick={() => open(ev)}>{t('al.why')}</button>;
}

/** Shows the chain of causes from the event log, first cause at the top. */
export function WhyDialog() {
  const { id, open } = useWhy();
  const [chain, setChain] = useState<SimEvent[]>([]);
  const ref = useRef<HTMLDialogElement>(null);
  const select = useTwin((s) => s.select);
  useEffect(() => {
    if (id === null) { ref.current?.close(); return; }
    void query<SimEvent[]>({ q: 'chain', id }).then((c) => { setChain(c.filter((e) => !e.data?.hidden).reverse()); if (!ref.current?.open) ref.current?.showModal(); });
  }, [id]);
  return (
    <dialog ref={ref} onClose={() => open(null)} className="m-auto w-[min(40rem,94vw)] rounded-lg border border-line bg-panel p-4 text-ink backdrop:bg-black/60" aria-labelledby="why-h">
      <h2 id="why-h" className="mb-3 text-lg font-semibold">{t('why.title')}</h2>
      <ol className="max-h-[60vh] space-y-2 overflow-auto">
        {chain.map((e, i) => (
          <li key={e.id} className="border-l-4 border-accent py-1 pl-3">
            <div className="text-sm text-muted">{i === 0 ? t('why.first') : i === chain.length - 1 ? t('why.result') : t('why.then')} · {hms(e.t)}</div>
            <div>{eventText(e, nameOf)}</div>
            {e.asset && <button className="text-sm text-accent underline underline-offset-2" onClick={() => { select(e.asset!); open(null); }}>{nameOf(e.asset)}</button>}
          </li>
        ))}
      </ol>
      {chain.length <= 1 && <p className="mt-2 text-sm text-muted">{t('why.none')}</p>}
      <div className="mt-4 text-right"><button className="btn" onClick={() => ref.current?.close()}>{t('why.close')}</button></div>
    </dialog>
  );
}
