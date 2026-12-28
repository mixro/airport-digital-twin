import { useMemo, useState } from 'react';
import { Page, Section, nameOf } from '../components/ui';
import { LineChart } from '../components/chart';
import { useTrend } from '../components/useTrend';
import { REGISTRY } from '@/seed/registry';
import { t } from '@/i18n';

const POINTS = [...REGISTRY.points.values()].filter((p) => p.trend);

export function Trends() {
  const [ids, setIds] = useState<string[]>(() => { const p = new URLSearchParams(location.search).get('p'); return [POINTS.some((x) => x.id === p) ? p! : POINTS[0]!.id]; });
  const [hours, setHours] = useState(0);
  const [find, setFind] = useState('');
  const data = useTrend(ids, hours || undefined);
  const unit = ids[0] ? REGISTRY.points.get(ids[0])!.unit : '';
  const label = (id: string) => { const p = REGISTRY.points.get(id)!; return `${nameOf(p.asset)}: ${t(`point.${p.name}`)}`; };
  const list = useMemo(() => POINTS.filter((p) => `${label(p.id)} ${p.id}`.toLowerCase().includes(find.toLowerCase())), [find]);
  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-4)));
  return (
    <Page id="trends">
      <div className="grid gap-3 lg:grid-cols-[1fr_22rem]">
        <Section id="chart" title={ids.length === 1 ? label(ids[0]!) : t('tr.chosen')} tools={<div role="group" aria-label={t('tr.range')} className="flex gap-1">{[1, 4, 12, 0].map((h) => <button key={h} className={`btn text-sm ${hours === h ? 'btn-on' : ''}`} aria-pressed={hours === h} onClick={() => setHours(h)}>{h ? t('tr.hour', { n: h }) : t('tr.all')}</button>)}</div>}>
          {ids.length ? <LineChart unit={unit} height={360} series={ids.map((id) => ({ name: label(id), t: data[id]?.t ?? [], v: data[id]?.v ?? [] }))} digits={REGISTRY.points.get(ids[0]!)?.digits} /> : <p className="text-muted">{t('tr.empty')}</p>}
        </Section>
        <Section id="pick" title={t('tr.pick')} tools={<button className="btn text-sm" onClick={() => setIds([])}>{t('tr.clear')}</button>}>
          <input className="field mb-2 w-full" aria-label={t('al.search')} placeholder={t('al.search')} value={find} onChange={(e) => setFind(e.target.value)} />
          <ul className="max-h-96 overflow-auto text-sm">{list.map((p) => {
            const off = ids.length > 0 && !ids.includes(p.id) && p.unit !== unit;
            return <li key={p.id}><label className={`flex min-h-8 items-center gap-2 ${off ? 'text-off' : ''}`} title={off ? t('tr.unit') : undefined}><input type="checkbox" disabled={off} checked={ids.includes(p.id)} onChange={() => toggle(p.id)} />{label(p.id)} ({p.unit})</label></li>;
          })}</ul>
        </Section>
      </div>
    </Page>
  );
}
