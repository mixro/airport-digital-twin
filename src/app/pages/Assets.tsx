import { useMemo, useState } from 'react';
import { AssetLink } from '../components/asset';
import { useAlarms } from '../components/alarms';
import { DueList, dueShare, Jobs, PartStore, Team, useMaint } from '../components/maint';
import { Selected } from '../components/system';
import { fmt, Labeled, nameOf, Page, Section, Status, Tile } from '../components/ui';
import { PLAN } from '@/seed/maint';
import { REGISTRY } from '@/seed/registry';
import { localHour } from '@/engine/time';
import type { SystemId } from '@/engine/types';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

const ALL = [...REGISTRY.assets.values()], SYSTEMS = [...new Set(ALL.map((a) => a.system))].sort();
const MACHINES = ALL.filter((a) => PLAN[a.kind]);

export default function Assets() {
  const s = useMaint(), [find, setFind] = useState(''), [sys, setSys] = useState(''), alarms = useAlarms(), points = useTwin((x) => x.snap!.points), supply = useTwin((x) => x.snap!.supply), h = localHour(useTwin((x) => x.snap!.t));
  const list = useMemo(() => ALL.filter((a) => (!sys || a.system === sys) && `${nameOf(a.id)} ${a.id}`.toLowerCase().includes(find.toLowerCase())), [find, sys]); if (!s) return <Page id="assets">{null}</Page>;
  const open = s.wo.filter((w) => w.st !== 'done').length, low = points['PRT-1.partlow']?.v ?? 0, due = MACHINES.filter((a) => dueShare(s, a) > 0.9).length;
  return (
    <Page id="assets">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('mt.open')} value={open} sub={t('mt.openSub', { n: s.c.done })} /><Tile label={t('mt.tech')} value={fmt(points['WSH-1.techfree']?.v ?? 0, 0)} sub={t('mt.techSub', { n: h >= 6 && h < 22 ? 8 : 4 })} />
        <Tile label={t('mt.parts')} value={fmt(low, 0)} tone={low ? 'warn' : 'ok'} sub={t('mt.partsSub', { n: s.order.length })} /><Tile label={t('mt.due')} value={due} tone={due > 6 ? 'warn' : 'ok'} sub={t('mt.dueSub')} />
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <Section id="jobs" title={t('mt.jobs')}><Jobs /></Section>
        <Section id="due" title={t('mt.duelist')}><DueList /></Section>
        <Section id="team" title={t('mt.team')}><Team /></Section>
        <Section id="store" title={t('mt.store')}><PartStore /></Section>
      </div>
      <div className="mt-3 grid items-start gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section id="register" title={t('mt.register')}>
          <p className="mb-2 text-sm text-muted">{t('mt.regHelp')}</p>
          <div className="mb-2 flex flex-wrap items-end gap-3"><Labeled label={t('mt.search')}><input className="field" value={find} onChange={(e) => setFind(e.target.value)} /></Labeled>
            <Labeled label={t('mt.sys')}><select className="field" value={sys} onChange={(e) => setSys(e.target.value)}><option value="">{t('mt.all')}</option>{SYSTEMS.map((x) => <option key={x} value={x}>{t(`system.${x}`)}</option>)}</select></Labeled><span className="pb-2 text-sm text-muted">{t('mt.count', { n: ALL.length, m: Math.min(150, list.length) })}</span></div>
          <div className="max-h-[32rem] overflow-auto" tabIndex={0}><table className="w-full text-sm"><thead className="sticky top-0 bg-panel text-muted"><tr>{['mt.id', 'mt.name', 'mt.state', 'mt.feed'].map((k) => <th key={k} className="cell">{t(k)}</th>)}<th className="cell hidden sm:table-cell">{t('mt.kw')}</th></tr></thead>
            <tbody>{list.slice(0, 150).map((a) => { const own = alarms.filter((x) => x.active && x.asset === a.id), dead = supply[a.id] ? !supply[a.id]!.on : a.feed ? supply[a.feed]?.on === false : false, w = s.wo.find((x) => x.asset === a.id && x.st !== 'done'); return (
              <tr key={a.id}><td className="cell whitespace-nowrap text-muted">{a.id}</td><td className="cell"><AssetLink id={a.id} /></td><td className="cell">{w ? <Status tone="info">{t(`mt.st.${w.st}`)}</Status> : dead ? <Status tone="off">{t('sel.noPower')}</Status> : own.length ? <Status tone="warn">{t('sel.alarm')}</Status> : <Status tone="ok">{t('sel.normal')}</Status>}</td><td className="cell">{a.feed ?? '–'}</td><td className="cell hidden sm:table-cell">{a.kw ? `${a.kw} kW` : '–'}</td></tr>); })}</tbody></table></div>
        </Section>
        <Selected systems={SYSTEMS as SystemId[]} first="CH-1" />
      </div>
    </Page>
  );
}
