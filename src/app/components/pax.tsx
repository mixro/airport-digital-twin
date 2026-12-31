import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { F, type Party, type PaxView } from '@/engine/systems/pax';
import { GROUP, STAFF, type GroupId, type Pool, GROUPS } from '@/seed/passengers';
import { PARKED, type Flight } from '@/engine/flights';
import { AIRLINE } from '@/seed/fleet';
import { hm } from '@/engine/time';
import { query, send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton, CTL_SPEC, Faceplate, ITEM_PANELS } from './asset';
import { useWidth } from './chart';
import { Diagram } from './diagram';
import { cityName, useTraffic } from './flight';
import { Flow, Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';

export const usePax = () => useMod<PaxView>('pax');
CTL_SPEC.open = (id) => ({ max: GROUP.get(id as GroupId)?.desks ?? 12, unit: '' });
const val = (id: string) => useTwin.getState().snap?.points[id]?.v ?? 0;
const waitTone = (m: number): Tone => (m > 20 ? 'crit' : m > 10 ? 'warn' : 'ok');

interface Node { id: string; c: number; r: number; title: string; people: number; sub: string; tone: Tone | undefined }
/** The way of departing, arriving and transfer passengers with live queues. */
export function PaxFlow() {
  const px = usePax(), [box, w] = useWidth<HTMLDivElement>(), select = useTwin((s) => s.selected);
  useTwin((s) => s.snap?.t);
  if (!px) return null;
  const tall = w < 700, COLS = 7, bw = tall ? 122 : 142, bh = 62;
  const g = (ids: GroupId[], title: string, c: number, r: number): Node => { const q = ids.reduce((a, i) => a + px.g[i].q, 0), m = Math.max(...ids.map((i) => val(`${i}.wait`))); return { id: ids[0]!, c, r, title, people: q, sub: t('px.min', { n: fmt(m, 0) }), tone: waitTone(m) }; };
  const p = (id: string, title: string, c: number, r: number, n: number): Node => ({ id, c, r, title, people: n, sub: '', tone: undefined });
  const waits = Object.keys(useTwin.getState().snap!.points).filter((x) => x.endsWith('.waiting')).reduce((a, x) => a + val(x), 0);
  const nodes: Node[] = [
    p('FIDS-1', t('px.kerb'), 0, 0, 0), g(['KSK-1'], nameOf('KSK-1'), 1, 1), ...([0, 1, 2, 3] as const).slice(0, 1).map(() => g(['CK-1', 'CK-2', 'CK-3', 'CK-4'], t('px.dep') && t('bg.checkin'), 1, 0)),
    g(['SEC-W'], nameOf('SEC-W'), 2, 0), g(['SEC-E'], nameOf('SEC-E'), 2, 1), g(['PPD-1'], nameOf('PPD-1'), 3, 0), p('RM-RTE', t('px.shops'), 4, 0, Math.max(0, val('BLD-T.airside') - waits - px.g['PPD-1'].q)), p('GATE-A1', t('px.gates'), 5, 0, waits), p('BLD-T', t('px.aircraft'), 6, 1, 0),
    g(['TRF-1'], nameOf('TRF-1'), 5, 1), g(['PPA-1'], nameOf('PPA-1'), 5, 2), p('CAR-3', t('px.reclaim'), 3, 2, 0), g(['CUS-1'], nameOf('CUS-1'), 2, 2), p('CARPARK-1', t('px.city'), 0, 2, 0),
  ];
  const W = tall ? 3 * 132 + 8 : COLS * 172, H = tall ? COLS * 104 : 3 * 108, X = (n: Node) => (tall ? 8 + n.r * 132 : 12 + n.c * 172), Y = (n: Node) => (tall ? 6 + n.c * 104 : 10 + n.r * 108);
  const N = new Map(nodes.map((n) => [`${n.c}.${n.r}`, n])), line = (a: string, b: string, rate: number, k: string, tone = 'accent') => {
    const A = N.get(a)!, B = N.get(b)!, flip = tall ? A.c > B.c : A.c > B.c, x1 = tall ? X(A) + bw / 2 : X(A) + (flip ? 0 : A.c === B.c ? bw / 2 : bw), y1 = tall ? Y(A) + (flip ? 0 : A.c === B.c ? bh / 2 : bh) : Y(A) + (A.c === B.c ? (A.r < B.r ? bh : 0) : bh / 2), x2 = tall ? X(B) + (A.c === B.c ? (A.r < B.r ? 0 : bw) : bw / 2) : X(B) + (flip ? bw : A.c === B.c ? bw / 2 : 0), y2 = tall ? Y(B) + (flip ? bh : A.c === B.c ? bh / 2 : 0) : Y(B) + (A.c === B.c ? (A.r < B.r ? 0 : bh) : bh / 2);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return <Flow key={k} rate={rate} tone={tone} d={tall ? `M${x1} ${y1} V${my} H${x2} V${y2}` : `M${x1} ${y1} H${mx} V${y2} H${x2}`} />;
  };
  const sv = (id: string) => val(`${id}.served`) / 500, ck = ['CK-1', 'CK-2', 'CK-3', 'CK-4'].reduce((a, i) => a + sv(i), 0), sec = sv('SEC-W') + sv('SEC-E');
  return (
    <div ref={box}><Diagram w={W} h={H} label={t('px.flow')} height={tall ? 760 : 400}>
      {[line('0.0', '1.0', ck, 'a'), line('0.0', '1.1', sv('KSK-1'), 'b'), line('1.0', '2.0', ck / 2, 'c'), line('1.0', '2.1', ck / 2, 'd'), line('1.1', '2.1', sv('KSK-1') / 2, 'd2'), line('2.0', '3.0', sv('SEC-W'), 'e'), line('2.1', '3.0', sv('SEC-E'), 'f'), line('3.0', '4.0', sec, 'g'), line('4.0', '5.0', sec, 'h'), line('5.0', '6.1', sec, 'i'), line('6.1', '5.1', sv('TRF-1'), 'j', 's2'), line('5.1', '4.0', sv('TRF-1'), 'k', 's2'), line('6.1', '5.2', sv('PPA-1'), 'l', 's3'), line('5.2', '3.2', sv('PPA-1'), 'm', 's3'), line('3.2', '2.2', sv('PPA-1'), 'n', 's3'), line('2.2', '0.2', sv('PPA-1'), 'o', 's3')]}
      {nodes.map((n) => (
        <Pick key={n.title} id={n.id} label={`${n.title}: ${t('px.ppl', { n: n.people })} ${n.sub}`}>
          <rect x={X(n)} y={Y(n)} width={bw} height={bh} rx={7} fill="var(--panel2)" stroke={select === n.id ? 'var(--accent)' : n.tone && n.tone !== 'ok' ? `var(--${n.tone})` : 'var(--line)'} strokeWidth={select === n.id || (n.tone && n.tone !== 'ok') ? 3 : 1.5} />
          <foreignObject x={X(n) + 5} y={Y(n) + 3} width={bw - 10} height={bh - 6}><div className="flex h-full flex-col justify-center text-center leading-tight"><span style={{ fontSize: 13 }}>{n.title}</span>{(n.sub || n.people > 0) && <b style={{ fontSize: 15 }}>{fmt(n.people, 0)}{n.sub && <span style={{ color: n.tone === 'crit' ? 'var(--crit)' : n.tone === 'warn' ? 'var(--warn)' : undefined }}>, {n.sub}</span>}</b>}</div></foreignObject>
        </Pick>))}
    </Diagram>
    <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted">{[['px.dep', 'accent'], ['px.arr', 's3'], ['px.tr', 's2']].map(([k, c]) => <span key={k}><i className="mr-1 inline-block h-1 w-5 align-middle" style={{ background: `var(--${c})` }} />{t(k!)}</span>)}</p></div>
  );
}

const DOT = ['bg-off/40', 'bg-ok', 'bg-accent', 'bg-crit'];
/** Small squares: one for each position. */
export function Positions({ id }: { id: GroupId }) {
  const sv = usePax()?.g[id].sv ?? [], n = [0, 1, 2, 3].map((k) => sv.filter((x) => x === k).length);
  return <span role="img" aria-label={n.map((c, i) => `${c} ${t(`px.st.${i}`)}`).join(', ')} title={n.map((c, i) => `${c} ${t(`px.st.${i}`)}`).join(', ')} className="inline-flex flex-wrap gap-0.5">{sv.map((x, i) => <i key={i} className={`h-3 w-3 rounded-sm ${DOT[x]}`} />)}</span>;
}
/** Opens or closes one position. It switches the control to manual. */
async function setOpen(id: string, n: number) { const c = useTwin.getState().snap?.ctl[`${id}.open`]; if (c?.mode !== 'manual') await send('ctl.mode', `${id}.open`, { mode: 'manual' }); await send('ctl.out', `${id}.open`, { value: n }); }
export function ServiceTable() {
  const px = usePax(), ctl = useTwin((s) => s.snap?.ctl), pts = useTwin((s) => s.snap?.points), select = useTwin((s) => s.select);
  if (!px) return null;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t('px.points')}>
      <table className="cards below text-sm sm:min-w-[38rem]"><thead className="text-muted"><tr>{['name', 'queue', 'wait', 'use', 'space', 'open'].map((k) => <th key={k} className="cell">{t(`px.${k}`)}</th>)}</tr></thead>
        <tbody>{GROUPS.map((d) => {
          const g = px.g[d.id], c = ctl?.[`${d.id}.open`], m = pts?.[`${d.id}.wait`]?.v ?? 0, dens = pts?.[`${d.id}.density`]?.v ?? 99;
          return (
            <tr key={d.id} data-group={d.id}>
              <td className="cell"><button className="text-left text-accent underline underline-offset-2" onClick={() => select(d.id)}>{nameOf(d.id)}</button><div className="mt-1"><Positions id={d.id} /></div></td>
              <td className="cell">{g.q}</td><td className="cell"><Status tone={waitTone(m)}>{t('px.min', { n: fmt(m, 0) })}</Status></td><td className="cell">{fmt(pts?.[`${d.id}.use`]?.v ?? 0, 0)} %</td><td className="cell">{dens > 50 ? '–' : `${fmt(dens, 1)} m²`}</td>
              <td className="cell">{d.desks > 0 && c ? <span className="flex items-center gap-1 whitespace-nowrap"><button className="btn min-h-8 px-2" aria-label={`${t('px.less')}: ${nameOf(d.id)}`} disabled={g.open <= 0} onClick={() => void setOpen(d.id, g.open - 1)}>−</button><b className="w-6 text-center">{g.open}</b><button className="btn min-h-8 px-2" aria-label={`${t('px.more')}: ${nameOf(d.id)}`} disabled={g.open >= d.desks} onClick={() => void setOpen(d.id, g.open + 1)}>+</button>
                <button className={`btn min-h-8 px-2 text-sm ${c.mode === 'auto' ? 'btn-on' : ''}`} aria-pressed={c.mode === 'auto'} onClick={() => void send('ctl.mode', `${d.id}.open`, { mode: c.mode === 'auto' ? 'manual' : 'auto' })}>{t('c.auto')}</button><span className="text-muted">{t('px.plan', { n: g.auto })}</span></span> : null}</td>
            </tr>);
        })}</tbody></table>
    </div>
  );
}
export function Staff() {
  const px = usePax(); if (!px) return null;
  return <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">{(Object.keys(STAFF) as Pool[]).map((k) => { const n = GROUPS.filter((g) => g.pool === k).reduce((a, g) => a + px.g[g.id].open * g.staff, 0); return <div key={k} className="contents"><dt className="text-muted">{t(`px.staff.${k}`)}</dt><dd>{n >= STAFF[k] ? <Status tone="warn">{t('px.staffv', { n, m: STAFF[k] })}</Status> : t('px.staffv', { n, m: STAFF[k] })}</dd></div>; })}</dl>;
}

const PLACES = ['missed', 'connecting', 'home', 'landside', 'airside', 'togate', 'gate', 'aboard'] as const;
const FILL: Record<string, string> = { missed: 'var(--crit)', connecting: 'var(--s2)', home: 'var(--line)', landside: 'var(--warn)', airside: 'var(--s1)', togate: 'var(--accent)', gate: 'var(--s3)', aboard: 'var(--ok)' };
export function FlightPeople({ f, actions }: { f: Flight; actions?: boolean }) {
  const px = usePax(), A = px?.acc[f.id]; if (!px || !A) return null;
  const w: Record<string, number> = { ...(px.where[f.id] ?? {}), aboard: A.ab, missed: A.ms }, text = PLACES.filter((k) => w[k]).map((k) => `${w[k]} ${t(`px.w.${k}`)}`).join(', ');
  const live = PARKED.includes(f.st) && !A.closed;
  return (
    <div className="text-sm"><div className="flex h-4 overflow-hidden rounded bg-panel2" role="img" aria-label={text}>{PLACES.map((k) => (w[k] ? <i key={k} title={`${w[k]} ${t(`px.w.${k}`)}`} style={{ width: `${(100 * w[k]) / A.bk}%`, background: FILL[k] }} className="border-r border-panel last:border-0" /> : null))}</div>
      <p className="mt-0.5 text-muted">{text}{A.closed ? `. ${t('px.closed')}` : ''}</p>
      {actions && live && <div className="mt-1 flex flex-wrap gap-2"><CmdButton type="pax.call" target={f.id}>{t('px.call')}</CmdButton><CmdButton type="pax.wait" target={f.id} args={{ min: 10 }}>{t('px.waitb')}</CmdButton>{f.st === 'boarding' && <CmdButton type="pax.close" target={f.id}>{t('px.close')}</CmdButton>}</div>}
    </div>
  );
}
/** The screen in the hall: it shows what the passengers know, not what is true. */
export function Screens({ rows = 10 }: { rows?: number }) {
  const px = usePax(), tr = useTraffic(), now = useTwin((s) => s.snap!.t); if (!px || !tr) return null;
  const list = Object.entries(px.fids).flatMap(([id, s]) => { const f = tr.flights[id]; return f ? [{ f, s }] : []; }).sort((a, b) => a.f.std - b.f.std).slice(0, rows);
  const remark = (f: Flight, s: { etd: number }) => { const left = s.etd - (now - px.age); if (px.acc[f.id]?.closed && px.link) return 'closed'; if (left < 900) return 'last'; if (left < 2400) return 'board'; if (s.etd > f.std + 300) return 'delay'; return left < 3900 ? 'go' : 'shop'; };
  return (
    <div>{!px.link && <p className="mb-2"><Status tone="warn">{t('px.old', { n: Math.floor(px.age / 60) })}</Status></p>}
      <div className="overflow-x-auto rounded bg-[#0a1216] p-2 text-[#ffd166]" tabIndex={0} role="group" aria-label={t('px.screens')}><table className="text-sm"><thead><tr className="text-[#9fb4bd]">{['px.time', 'fl.no', 'px.to', 'px.gate', 'px.remark'].map((k) => <th key={k} className="px-2 py-1 text-left">{t(k)}</th>)}</tr></thead>
        <tbody>{list.map(({ f, s }) => { const r = remark(f, s); return <tr key={f.id} className="border-t border-[#26363e]"><td className="px-2 py-1">{hm(f.std)}</td><td className="px-2 py-1 whitespace-nowrap"><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: AIRLINE.get(f.airline)!.accent }} />{f.depNo}</td><td className="px-2 py-1">{cityName(f.to)}</td><td className="px-2 py-1 font-bold text-white">{s.g}</td><td className="px-2 py-1">{t(`px.r.${r}`, { t: hm(s.etd) })}</td></tr>; })}</tbody></table></div>
    </div>
  );
}
/** Theory and practice of waiting: the curve of a queue with random arrivals. */
export function QueueCurve() {
  const [box, w] = useWidth<HTMLDivElement>(), pts = useTwin((s) => s.snap?.points), H = 230, L = 40, B = 38, X = (u: number) => L + (u / 100) * (w - L - 14), Y = (m: number) => 12 + (1 - Math.min(30, m) / 30) * (H - 12 - B);
  const line = Array.from({ length: 99 }, (_, i) => `${X(i + 1).toFixed(1)},${Y(((i + 1) / 100 / (1 - (i + 1) / 100)) * 0.36).toFixed(1)}`).join(' ');
  const list = GROUPS.filter((g) => g.desks && g.id !== 'CUS-1').map((g) => ({ id: g.id, u: Math.min(100, pts?.[`${g.id}.use`]?.v ?? 0), m: pts?.[`${g.id}.wait`]?.v ?? 0 }));
  return (
    <div ref={box}><svg width={w} height={H} role="img" aria-label={t('px.curve')} fontSize={12} fill="var(--muted)" className="block">
      {[0, 10, 20, 30].map((m) => <g key={m}><line x1={L} x2={w - 14} y1={Y(m)} y2={Y(m)} stroke="var(--line)" /><text x={L - 6} y={Y(m) + 4} textAnchor="end">{m}</text></g>)}{[0, 25, 50, 75, 100].map((u) => <text key={u} x={X(u)} y={H - 22} textAnchor="middle">{u}</text>)}
      <text x={(w + L) / 2} y={H - 5} textAnchor="middle">{t('px.curveX')}</text><text transform={`translate(11 ${H / 2 - 10}) rotate(-90)`} textAnchor="middle">{t('px.curveY')}</text>
      <polyline points={line} fill="none" stroke="var(--s2)" strokeWidth={2.5} />
      {list.map((p) => <circle key={p.id} cx={X(p.u)} cy={Y(p.m)} r={6} fill="var(--s1)" stroke="var(--panel)" strokeWidth={2}><title>{`${nameOf(p.id)}: ${fmt(p.u, 0)} %, ${t('px.min', { n: fmt(p.m, 0) })}`}</title></circle>)}
      {list.filter((p) => p.u > 60 && p.m > 5).sort((a, b) => b.m - a.m).filter((p, i, l) => !l.slice(0, i).some((q) => Math.abs(q.m - p.m) < 2.5)).map((p) => <text key={p.id} x={Math.min(X(p.u) - 9, w - 20)} y={Y(p.m) + 4} textAnchor="end" fill="var(--ink)">{p.id}</text>)}
    </svg></div>
  );
}
export const NextFlights = ({ n = 6, actions }: { n?: number; actions?: boolean }) => {
  const tr = useTraffic(), px = usePax(); if (!tr || !px) return null;
  const list = Object.values(tr.flights).filter((f) => px.acc[f.id] && (PARKED.includes(f.st) || !f.aibt) && f.st !== 'diverted' && f.st !== 'cancelled').sort((a, b) => a.std - b.std).slice(0, n);
  return <ul className="space-y-3">{list.map((f) => <li key={f.id} data-people={f.id}><div className="flex flex-wrap items-baseline gap-x-3 text-sm"><Link className="font-semibold text-accent underline underline-offset-2" to={`/flights?f=${f.id}`}>{f.depNo}</Link><span>{hm(f.std)}</span><span className="text-muted">{cityName(f.to)}</span><span>{t('px.gate')} <b>{f.stand}</b></span></div><FlightPeople f={f} {...(actions ? { actions } : {})} /></li>)}</ul>;
};
export function Signs() {
  const px = usePax(); if (!px) return null;
  return (
    <div className="space-y-2 text-sm">
      <div role="group" aria-label={t('px.sign')} className="flex flex-wrap items-center gap-2"><span className="w-full text-muted sm:w-52">{t('px.sign')}</span>{(['auto', 'W', 'E'] as const).map((k) => <button key={k} className={`btn text-sm ${px.sign === k ? 'btn-on' : ''}`} aria-pressed={px.sign === k} onClick={() => void send('pax.sign', 'SEC-W', { to: k })}>{t(`px.sign.${k}`)}</button>)}</div>
      {(['PPD-1', 'PPA-1'] as const).map((id, i) => <label key={id} className="flex min-h-9 items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={!!px.egates[id]} onChange={(e) => void send('pax.egates', id, { on: e.target.checked })} />{t(i ? 'px.egA' : 'px.egD')}</label>)}
    </div>
  );
}

const GroupPanel = ({ asset }: { asset: { id: string } }) => <div><h3 className="mb-1 text-sm font-semibold text-muted">{t('px.lanes')}</h3><Positions id={asset.id as GroupId} /></div>;
for (const k of ['checkin', 'kiosks', 'security', 'transfer', 'passport', 'customs']) ASSET_PANELS[k] = GroupPanel;
ASSET_PANELS.seclane = ({ asset }) => { const i = Number(asset.id.slice(-2)) - 1; return <Faceplate id={`${i < 5 ? 'SEC-W' : 'SEC-E'}.open`} max={5} unit="" />; };
ASSET_PANELS.fids = () => <Screens rows={6} />;
ASSET_PANELS.dblink = () => <Screens rows={6} />;
function GatePanel({ asset }: { asset: { id: string } }) { const st = asset.id.slice(5), tr = useTraffic(), f = Object.values(tr?.flights ?? {}).filter((x) => x.stand === st && !x.aobt && x.st !== 'diverted' && x.st !== 'cancelled').sort((a, b) => a.std - b.std)[0]; return f ? <div><p className="mb-1"><Link className="text-accent underline underline-offset-2" to={`/flights?f=${f.id}`}>{f.depNo}</Link> {cityName(f.to)}, {hm(f.std)}</p><FlightPeople f={f} actions /></div> : <p className="text-muted">{t('st.free')}</p>; }
ASSET_PANELS.gate = GatePanel;
/** One passenger that the student chose in the 3D view. */
ITEM_PANELS.PX = function PersonPanel({ id }) {
  const [p, setP] = useState<Party | null>(), tick = useTwin((s) => Math.floor((s.snap?.t ?? 0) / Math.max(2, s.snap?.speed ?? 1))), tr = useTraffic(), select = useTwin((s) => s.select);
  useEffect(() => { let live = true; void query<Party | null>({ q: 'mod', mod: 'pax', name: 'person', arg: id.slice(3) }).then((x) => { if (live) setP(x); }); return () => { live = false; }; }, [id, tick]);
  if (p === undefined) return null; if (!p) return <p className="text-sm text-muted">{t('pers.gone')}</p>;
  const f = tr?.flights[p.f], row = (k: string, v: React.ReactNode) => <div className="contents"><dt className="text-muted">{t(k)}</dt><dd>{v}</dd></div>, arr = (p.m & F.arrival) !== 0;
  return (
    <div className="space-y-2 text-sm"><p>{p.n > 1 ? t('pers.partyN', { n: p.n }) : t('pers.party')}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">{f && row(arr ? 'pers.from' : 'pers.to', <button className="text-accent underline underline-offset-2" onClick={() => select(f.id)}>{arr ? f.arrNo : `${f.depNo}, ${hm(f.std)}`}</button>)}
        {row('pers.state', t(`pers.s.${p.s}`, { p: p.s === 'gate' ? p.gs ?? '' : p.g ? nameOf(p.g) : '' }))}{row('pers.wait', t('px.min', { n: fmt((p.w + (p.s === 'queue' ? useTwin.getState().snap!.t - (p.tq ?? 0) : 0)) / 60, 0) }))}{row('pers.bags', p.bg)}</dl>
      {(['assist', 'transfer', 'biz', 'missed'] as const).filter((k) => p.m & F[k]).map((k) => <p key={k}>{t(`pers.${k}`)}</p>)}
    </div>);
};
