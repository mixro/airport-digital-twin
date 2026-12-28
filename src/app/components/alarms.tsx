import { useMemo, useState } from 'react';
import type { AlarmState, Priority } from '@/engine/types';
import { REGISTRY } from '@/seed/registry';
import { hm, hms } from '@/engine/time';
import { t } from '@/i18n';
import { send, useTwin } from '@/twin/store';
import { nameOf, prioTone, Status } from './ui';
import { WhyButton } from './why';

export function useAlarms(filter?: { system?: string | string[] }) {
  const alarms = useTwin((s) => s.snap?.alarms);
  const pick = filter?.system, key = pick === undefined ? '' : [pick].flat().join();
  return useMemo(() => (alarms ?? []).filter((a) => !key || key.split(',').some((s) => REGISTRY.alarms.get(a.code)?.system === s || REGISTRY.assets.get(a.asset)?.system === s))
    .sort((a, b) => Number(a.acked) - Number(b.acked) || a.prio - b.prio || b.since - a.since), [alarms, key]);
}

function Row({ a, more }: { a: AlarmState; more: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(a.comment ?? '');
  return (
    <li className="border-b border-line py-2" data-alarm={a.code}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Status tone={a.active ? prioTone(a.prio) : 'off'}>{t(`prio.${a.prio}`)}</Status>
        <span className="text-muted">{hms(a.since)}</span>
        <button className="min-w-0 text-left font-semibold underline-offset-2 hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>{t(`alarm.${a.code}`)}</button>
        <span className="text-muted">{nameOf(a.asset)}</span>
        {!a.active && <span className="text-sm text-muted">{t('al.ended')}</span>}
        {a.shelvedUntil !== undefined && <span className="text-sm text-muted">{t('al.shelved', { t: hm(a.shelvedUntil) })}</span>}
        <span className="noprint ml-auto flex gap-2">
          <WhyButton ev={a.ev} />
          <button className="btn text-sm" disabled={a.acked} onClick={() => void send('alarm.ack', a.key)}>{t(a.acked ? 'al.acked' : 'al.ack')}</button>
        </span>
      </div>
      {more > 0 && <div className="text-sm text-muted">{t('al.more', { n: more })}</div>}
      {open && (
        <div className="mt-2 grid gap-2 rounded bg-bg p-3 text-sm md:grid-cols-2">
          <p><b>{t('al.means')}.</b> {t(`alarm.${a.code}.means`)}</p>
          <p><b>{t('al.check')}.</b> {t(`alarm.${a.code}.check`)}</p>
          <p className="text-muted">{t('al.sim')}: {a.code}. {t('al.system')}: {t(`system.${REGISTRY.alarms.get(a.code)?.system}`)}</p>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void send('alarm.comment', a.key, { text }); }}>
            <input className="field min-w-0 flex-1" aria-label={t('al.comment')} placeholder={t('al.comment')} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn">{t('al.save')}</button>
            <button type="button" className="btn" onClick={() => void send('alarm.shelve', a.key, { minutes: 15 })}>{t('al.shelve')}</button>
          </form>
          {a.comment && <p>{t('al.comment')}: {a.comment}</p>}
        </div>
      )}
    </li>
  );
}
export function AlarmList({ system, limit, group = true, prio, search }: { system?: string | string[]; limit?: number; group?: boolean; prio?: Priority; search?: string }) {
  const list = useAlarms({ system }).filter((a) => (!prio || a.prio === prio) && (!search || `${nameOf(a.asset)} ${a.asset} ${t(`alarm.${a.code}`)}`.toLowerCase().includes(search.toLowerCase())));
  const shown: { a: AlarmState; more: number }[] = [];
  const roots = new Map<number, { a: AlarmState; more: number }>();
  for (const a of list) {
    const g = group ? roots.get(a.root) : undefined;
    if (g) g.more++;
    else { const x = { a, more: 0 }; roots.set(a.root, x); shown.push(x); }
  }
  if (!shown.length) return <Status tone="ok">{t('al.none')}</Status>;
  return <ul>{shown.slice(0, limit).map((x) => <Row key={x.a.key} a={x.a} more={x.more} />)}</ul>;
}
