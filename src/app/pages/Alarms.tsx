import { useState } from 'react';
import { Page, Section, Labeled, nameOf } from '../components/ui';
import { AlarmList } from '../components/alarms';
import { EventTable } from '../components/events';
import { send, useTwin } from '@/twin/store';
import { eventText, t } from '@/i18n';
import type { Priority } from '@/engine/types';

export function Alarms() {
  const [prio, setPrio] = useState(0);
  const [group, setGroup] = useState(true);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const events = useTwin((s) => s.events);
  const shown = events.filter((e) => (!kind || e.kind === kind) && (!search || eventText(e, nameOf).toLowerCase().includes(search.toLowerCase()))).slice(-150).reverse();
  return (
    <Page id="alarms">
      <div className="mb-3 grid grid-cols-2 items-end gap-3 rounded-lg border border-line bg-panel p-3 md:flex md:flex-wrap">
        <Labeled label={t('al.search')}><input className="field" value={search} onChange={(e) => setSearch(e.target.value)} /></Labeled>
        <Labeled label={t('al.prio')}><select className="field" value={prio} onChange={(e) => setPrio(Number(e.target.value))}><option value={0}>{t('al.all')}</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{t(`prio.${p}`)}</option>)}</select></Labeled>
        <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />{t('al.group')}</label>
      </div>
      <div className="grid gap-3">
        <Section id="list" title={t('ov.alarms')} tools={<button className="btn text-sm" onClick={() => void send('alarm.ack', '*')}>{t('al.ackAll')}</button>}><AlarmList group={group} prio={(prio || undefined) as Priority | undefined} search={search} /></Section>
        <Section id="log" title={t('ev.title')} tools={<select className="field text-sm" aria-label={t('ev.kind')} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">{t('al.all')}</option>{['info', 'command', 'fault', 'alarm', 'safety'].map((k) => <option key={k} value={k}>{t(`evk.${k}`)}</option>)}</select>}><EventTable events={shown} /></Section>
      </div>
    </Page>
  );
}
