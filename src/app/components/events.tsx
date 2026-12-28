import type { SimEvent } from '@/engine/types';
import { hms } from '@/engine/time';
import { eventText, t } from '@/i18n';
import { nameOf } from './ui';
import { useWhy } from './why';

export function EventTable({ events }: { events: SimEvent[] }) {
  const { open, locked } = useWhy();
  return (
    <table className="text-sm">
      <thead className="sr-only"><tr><th>{t('al.time')}</th><th>{t('ev.kind')}</th><th>{t('ev.title')}</th></tr></thead>
      <tbody>{events.map((e) => (
        <tr key={e.id}>
          <td className="cell w-20 text-muted">{hms(e.t)}</td>
          <td className="cell hidden w-28 text-muted sm:table-cell">{t(`evk.${e.kind}`)}</td>
          <td className="cell">{eventText(e, nameOf)}{e.cause && !locked ? <> <button className="text-accent underline underline-offset-2" onClick={() => open(e.id)}>{t('al.why')}</button></> : null}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
