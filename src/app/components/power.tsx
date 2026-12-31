import { useState, type ReactNode } from 'react';
import type { SupplyView, Sw } from '@/engine/systems/supply';
import type { AssetDef } from '@/engine/types';
import { BOARDS, GENS, NODES, SWITCH, SWITCHES, UPSS } from '@/seed/power';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';

export const usePower = () => useMod<SupplyView>('supply');
export type Source = 'grid' | 'gen' | 'none';
export function sourceOf(s: SupplyView, node: string): Source { const r = node.startsWith('GEN') ? (s.gen[node]!.st === 'run' ? node : undefined) : s.live[node]?.root; return !r ? 'none' : r.startsWith('GEN') ? 'gen' : 'grid'; }
const COLOR: Record<Source, string> = { grid: 'var(--s1)', gen: 'var(--gen)', none: 'var(--off)' };
/** One word for the supply of the whole airport. */
export function mainSource(s: SupplyView): { key: string; tone: Tone } {
  const k = new Set(['MV-A', 'MV-B'].map((n) => sourceOf(s, n)));
  return k.has('grid') && k.has('gen') ? { key: 'mixed', tone: 'warn' } : k.has('grid') ? { key: 'grid', tone: 'ok' } : k.has('gen') ? { key: 'gen', tone: 'warn' } : { key: 'none', tone: 'crit' };
}

type XY = [number, number];
/** Places of all parts of the single-line diagram. */
const BUS: Record<string, [number, number, number]> = { 'MV-A': [60, 500, 270], 'MV-B': [700, 1140, 270], 'MV-G': [440, 760, 170], 'SS-T': [150, 420, 560], 'SS-AF': [580, 710, 560], 'SS-FU': [775, 865, 560], 'SS-CG': [930, 1040, 560], 'LM-1': [30, 330, 712], 'LM-2': [360, 545, 712] };
const TR: Record<string, XY> = { 'TR-1': [200, 160], 'TR-2': [1000, 160], 'TX-E1': [400, 365], 'TX-E2': [800, 365], 'TX-T1': [205, 645], 'TX-T2': [385, 645], 'TX-AF': [645, 645], 'TX-FU': [820, 645], 'TX-CG': [985, 645] };
const GX: Record<string, number> = { 'GEN-1': 480, 'GEN-2': 600, 'GEN-3': 725 };
const BX: Record<string, [number, number, number]> = { 'LV-T-E': [62, 712, 800], 'LV-PA-E': [138, 712, 800], 'LV-PB-E': [214, 712, 800], 'LV-BH': [290, 712, 800], 'LV-T-N': [388, 712, 800], 'LV-PA-N': [461, 712, 800], 'LV-PB-N': [534, 712, 800], 'LV-AF': [610, 672, 800], 'LV-TW': [684, 672, 800], 'LV-FU': [820, 672, 800], 'LV-CG': [985, 672, 800], 'LV-EC-E': [400, 392, 438], 'LV-EC-N': [800, 392, 438] };
/** Each switch: points of the line on side a, place of the switch, points of the line on side b. */
const LINE: Record<string, [XY[], XY, XY[]]> = {
  'Q-F1': [[[200, 52]], [200, 92], [[200, 142]]], 'Q-F2': [[[1000, 52]], [1000, 92], [[1000, 142]]], 'Q-M1': [[[200, 178]], [200, 225], [[200, 270]]], 'Q-M2': [[[1000, 178]], [1000, 225], [[1000, 270]]],
  'Q-BC': [[[500, 270]], [600, 270], [[700, 270]]], 'Q-G1': [[[480, 62]], [480, 118], [[480, 170]]], 'Q-G2': [[[600, 62]], [600, 118], [[600, 170]]], 'Q-G3': [[[725, 62]], [725, 118], [[725, 170]]], 'Q-GA': [[[470, 170]], [470, 220], [[470, 270]]], 'Q-GB': [[[730, 170]], [730, 220], [[730, 270]]],
  'Q-R1': [[[100, 270]], [100, 330], [[100, 400], [70, 400], [70, 480]]], 'S-1B': [[[70, 500], [70, 560]], [115, 560], [[150, 560]]], 'S-2A': [[[420, 560]], [448, 560], [[482, 560]]], 'S-2B': [[[518, 560]], [548, 560], [[580, 560]]], 'S-3A': [[[710, 560], [710, 520]], [710, 495], [[727, 495]]], 'S-3B': [[[757, 495]], [775, 495], [[775, 520], [775, 560]]],
  'S-4A': [[[865, 560], [865, 520]], [865, 495], [[882, 495]]], 'S-4B': [[[914, 495]], [932, 495], [[932, 520], [932, 560]]], 'S-5A': [[[1040, 560]], [1072, 560], [[1120, 560], [1120, 500]]], 'Q-R5': [[[1100, 270]], [1100, 330], [[1100, 400], [1120, 400], [1120, 480]]],
  'Q-T1': [[[205, 560]], [205, 600], [[205, 628]]], 'Q-T2': [[[385, 560]], [385, 600], [[385, 628]]], 'Q-AF': [[[645, 560]], [645, 600], [[645, 628]]], 'Q-FU': [[[820, 560]], [820, 600], [[820, 628]]], 'Q-CG': [[[985, 560]], [985, 600], [[985, 628]]],
  'Q-E1': [[[400, 270]], [400, 312], [[400, 348]]], 'Q-E2': [[[800, 270]], [800, 312], [[800, 348]]], 'K-1': [[[205, 662]], [205, 688], [[205, 712]]], 'K-2': [[[385, 662]], [385, 688], [[385, 712]]], 'K-LC': [[[330, 712]], [345, 712], [[360, 712]]],
};
const CABLE: Record<string, XY> = { 'RC-1': [70, 490], 'RC-2': [500, 560], 'RC-3': [742, 495], 'RC-4': [898, 495], 'RC-5': [1120, 490] };
const UPSX: Record<string, XY> = { 'UPS-T': [62, 872], 'UPS-AF': [610, 872], 'UPS-TW': [684, 872] };
const short = (id: string) => id.replace('LV-', '');

function Switch({ id, w }: { id: string; w: Sw }) {
  const sel = useTwin((s) => s.selected === id), coup = SWITCH.get(id)?.kind === 'coupler', [x, y] = LINE[id]![1], flat = id === 'Q-BC' || id === 'K-LC' || (id.startsWith('S-')), low = id.startsWith('S-3') || id.startsWith('S-4');
  const tx = id === 'K-LC' ? 0 : flat ? 0 : 13, ty = id === 'K-LC' ? 21 : low ? -13 : flat ? -13 : 5;
  return (
    <Pick id={id} label={`${nameOf(id)}: ${t(w.trip ? 'el.tripped' : w.c ? 'el.closed' : 'el.opened')}`}>
      <circle cx={x} cy={y} r={16} fill="transparent" />
      <rect x={x - 8} y={y - 8} width={16} height={16} rx={SWITCH.get(id)?.kind === 'ringswitch' ? 8 : 2} fill={w.c ? 'var(--ink)' : 'var(--panel)'} stroke={w.trip ? 'var(--crit)' : sel ? 'var(--accent)' : 'var(--ink)'} strokeWidth={sel || w.trip ? 3.5 : 2} strokeDasharray={coup && !w.c ? '3 2' : undefined} />
      {w.trip && <path d={`M${x - 5} ${y - 5}l10 10m0-10l-10 10`} stroke="var(--crit)" strokeWidth={3} />}
      {w.fpi && <g><circle cx={x} cy={y + (low ? 18 : 19)} r={6} fill="var(--crit)" /><path d={`M${x} ${y + 15.5}v4m0 1.5v1.2`} stroke="var(--panel)" strokeWidth={1.8} /></g>}
      <text x={x + tx} y={y + ty} fontSize={15} textAnchor={tx ? 'start' : 'middle'} stroke="var(--panel)" strokeWidth={3} paintOrder="stroke">{id}</text>
    </Pick>
  );
}
const line = (p: XY[]) => p.map((q, i) => `${i ? 'L' : 'M'}${q[0]} ${q[1]}`).join('');

/** The electrical network on one page. Colour shows where the power comes from. */
export function SingleLine() {
  const s = usePower(), pts = useTwin((x) => x.snap?.points), selected = useTwin((x) => x.selected), supply = useTwin((x) => x.snap?.supply);
  if (!s) return null;
  const col = (n: string) => COLOR[sourceOf(s, n)], kw = (id: string) => `${fmt(pts?.[`${id}.kw`]?.v ?? 0, 0)} kW`;
  const wire = (k: string, d: string, n: string) => { const on = sourceOf(s, n) !== 'none'; return <path key={k} d={d} fill="none" stroke={col(n)} strokeWidth={on ? 3.5 : 2.5} strokeDasharray={on ? undefined : '5 4'} />; };
  const ring = (id: string) => (selected === id ? <circle r={24} fill="none" stroke="var(--accent)" strokeWidth={3} /> : null);
  return (
    <div>
      <Diagram w={1200} h={905} label={t('el.diagram')} height={860}>
        <text x={600} y={308} textAnchor="middle" fill="var(--muted)">11 kV</text><text x={14} y={470} fill="var(--muted)" transform="rotate(-90 14 470)" textAnchor="middle">{t('el.ring')}</text><text x={556} y={700} fill="var(--muted)" fontSize={15}>400 V</text>
        {SWITCHES.map((q) => { const [a, p, b] = LINE[q.id]!; return <g key={q.id}>{wire('a', line([...a, p]), q.a)}{wire('b', line([p, ...b]), q.b)}</g>; })}
        {BOARDS.map((b) => { const [x, y0, y1] = BX[b.id]!, ym = y0 + (y1 - y0) * 0.45, x0 = TR[b.from]?.[0] ?? x, on = s.sw[b.id]!.c, d = x0 === x ? line([[x, y0], [x, ym]]) : line([[x0, y0 - 10], [x0, y0 + 14], [x, y0 + 14], [x, ym]]); return <g key={b.id}>{wire('a', d, b.from)}{on ? wire('b', line([[x, ym], [x, y1 - 24]]), b.id) : <path d={`M${x} ${ym}l12 14`} stroke="var(--ink)" strokeWidth={2.5} />}</g>; })}
        {Object.entries(BUS).map(([id, [x0, x1, y]]) => <Pick key={id} id={id}><rect x={x0} y={y - 12} width={x1 - x0} height={24} fill="transparent" /><line x1={x0} x2={x1} y1={y} y2={y} stroke={selected === id ? 'var(--accent)' : col(id)} strokeWidth={8} strokeLinecap="round" /><text x={id === 'MV-B' ? x1 : id === 'SS-T' ? (x0 + x1) / 2 + 20 : id === 'MV-G' ? (x0 + x1) / 2 + 50 : id.startsWith('LM') ? (id === 'LM-1' ? x0 : x1) : x0 + 4} y={y - 10} textAnchor={id === 'MV-B' || id === 'LM-2' ? 'end' : 'start'} fontWeight={600} fontSize={16} stroke="var(--panel)" strokeWidth={3} paintOrder="stroke">{id}</text></Pick>)}
        {['GF-1', 'GF-2'].map((id, i) => <Pick key={id} id={id}><g transform={`translate(${i ? 1000 : 200} 34)`}><rect x={-78} y={-24} width={156} height={42} rx={6} fill="var(--panel2)" stroke={selected === id ? 'var(--accent)' : col(id)} strokeWidth={3} /><text textAnchor="middle" y={-6} fontSize={16}>{t('el.toGrid')}</text><text textAnchor="middle" y={11} fontSize={16} fontWeight={600}>{sourceOf(s, id) === 'none' ? t('el.off') : kw(id)}</text></g></Pick>)}
        {Object.entries(TR).map(([id, [x, y]]) => <Pick key={id} id={id}><circle cx={x} cy={y} r={24} fill="transparent" />{selected === id && <circle cx={x} cy={y} r={25} fill="none" stroke="var(--accent)" strokeWidth={3} />}<circle cx={x} cy={y - 7} r={11} fill="none" stroke={col(id)} strokeWidth={3} /><circle cx={x} cy={y + 7} r={11} fill="none" stroke={col(id)} strokeWidth={3} /><text x={x + 18} y={y} fontSize={15} fontWeight={600}>{id}</text><text x={x + 18} y={y + 16} fontSize={15} fill="var(--muted)">{kw(id)}</text></Pick>)}
        {GENS.map((g) => { const G = s.gen[g.id]!, x = GX[g.id]!, run = G.st === 'run' || G.st === 'cool'; return <Pick key={g.id} id={g.id} label={`${nameOf(g.id)}: ${t(`el.gen.${G.st}`)}`}><g transform={`translate(${x} 38)`}>{ring(g.id)}<circle r={20} fill="var(--panel2)" stroke={G.st === 'fail' ? 'var(--crit)' : run ? 'var(--gen)' : 'var(--off)'} strokeWidth={3} /><text textAnchor="middle" y={5} fontWeight={700}>G{g.id.slice(-1)}</text><text x={25} y={-6} fontSize={15}>{t(`el.gen.${G.st}`)}</text><text x={25} y={9} fontSize={15} fill="var(--muted)">{fmt(G.kw, 0)} kW</text></g></Pick>; })}
        {Object.entries(CABLE).map(([id, [x, y]]) => { const v = id === 'RC-1' || id === 'RC-5', w = v ? 14 : id === 'RC-2' ? 36 : 30, h = v ? 40 : 14; return <Pick key={id} id={id}><rect x={x - 22} y={y - 22} width={44} height={44} fill="transparent" /><rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={7} fill={s.gnd[id] ? 'var(--ok)' : col(id)} stroke={selected === id ? 'var(--accent)' : 'var(--panel)'} strokeWidth={selected === id ? 3.5 : 1.5} /><text x={v ? x + (id === 'RC-1' ? 14 : -14) : x} y={v ? y + 5 : y + 25} textAnchor={v ? (id === 'RC-1' ? 'start' : 'end') : 'middle'} fontSize={15} fontWeight={600}>{id}</text>{s.gnd[id] && <path d={`M${x + (v ? 0 : 0)} ${y + h / 2}v10m-9 0h18m-15 5h12m-9 5h6`} stroke="var(--ok)" strokeWidth={2.5} />}</Pick>; })}
        {SWITCHES.map((q) => <Switch key={q.id} id={q.id} w={s.sw[q.id]!} />)}
        {BOARDS.map((b) => { const [x, , y] = BX[b.id]!, on = supply?.[b.id]?.on ?? false; return <Pick key={b.id} id={b.id}><g transform={`translate(${x} ${y})`}><rect x={-33} y={-24} width={66} height={44} rx={5} fill="var(--panel2)" stroke={selected === b.id ? 'var(--accent)' : col(b.id)} strokeWidth={3} strokeDasharray={on ? undefined : '5 3'} /><text textAnchor="middle" y={-7} fontSize={16} fontWeight={600}>{short(b.id)}</text><text textAnchor="middle" y={10} fontSize={15} fill={on ? 'var(--ink)' : 'var(--warn)'}>{on ? fmt(pts?.[`${b.id}.kw`]?.v ?? 0, 0) : t('c.off')}</text></g></Pick>; })}
        {UPSS.map((u) => { const [x, y] = UPSX[u.id]!, U = s.ups[u.id]!, bat = U.by === 'battery', c = U.by === 'off' ? 'var(--off)' : bat ? 'var(--gen)' : 'var(--s1)'; return <Pick key={u.id} id={u.id} label={`${nameOf(u.id)}: ${t(`el.ups.${U.by}`)}`}><line x1={x} x2={x} y1={820} y2={y - 18} stroke={col(u.from)} strokeWidth={3} strokeDasharray={sourceOf(s, u.from) === 'none' ? '5 4' : undefined} /><g transform={`translate(${x} ${y})`}><rect x={-33} y={-18} width={66} height={42} rx={5} fill="var(--panel2)" stroke={selected === u.id ? 'var(--accent)' : c} strokeWidth={3} /><rect x={-31} y={-16} width={62 * (U.soc / 100)} height={38} rx={3} fill={c} opacity={0.22} /><text textAnchor="middle" y={-2} fontSize={15} fontWeight={600}>{u.id}</text><text textAnchor="middle" y={15} fontSize={15}>{fmt(U.soc, 0)} %</text></g></Pick>; })}
      </Diagram>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">{([['grid', 'var(--s1)'], ['gen', 'var(--gen)'], ['dead', 'var(--off)']] as const).map(([k, c]) => <li key={k} className="flex items-center gap-2"><svg width="26" height="6" aria-hidden><line x1="0" x2="26" y1="3" y2="3" stroke={c} strokeWidth="4" strokeDasharray={k === 'dead' ? '5 4' : undefined} /></svg>{t(`el.legend.${k}`)}</li>)}
        <li className="flex items-center gap-2"><svg width="16" height="16" aria-hidden><rect x="2" y="2" width="12" height="12" fill="none" stroke="var(--crit)" strokeWidth="2.5" /><path d="M4 4l8 8m0-8l-8 8" stroke="var(--crit)" strokeWidth="2.5" /></svg>{t('el.legend.trip')}</li><li className="flex items-center gap-2"><svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="6" fill="var(--crit)" /></svg>{t('el.legend.fpi')}</li>
        <li className="flex items-center gap-2"><svg width="16" height="14" aria-hidden><rect x="2" y="1" width="12" height="12" fill="var(--ink)" /></svg>{t('el.closed')}</li><li className="flex items-center gap-2"><svg width="16" height="14" aria-hidden><rect x="3" y="2" width="10" height="10" fill="none" stroke="var(--ink)" strokeWidth="2" /></svg>{t('el.opened')}</li></ul>
    </div>
  );
}

/** Open, close and reset of one switch, breaker or board breaker. */
function SwitchPanel({ asset }: { asset: AssetDef }) {
  const s = usePower(), w = s?.sw[asset.id];
  if (!w) return null;
  return (
    <div><p className="mb-2"><Status tone={w.trip ? 'crit' : w.c ? 'ok' : 'off'}>{t(w.trip ? 'el.tripped' : w.shed ? 'el.shed' : w.c ? 'el.closed' : 'el.opened')}</Status>{w.fpi && <span className="ml-3"><Status tone="crit">{t('el.legend.fpi')}</Status></span>}</p>
      <div className="flex flex-wrap gap-2"><CmdButton type="el.switch" target={asset.id} args={{ on: true }} disabled={w.c}>{t('el.close')}</CmdButton><CmdButton type="el.switch" target={asset.id} args={{ on: false }} disabled={!w.c}>{t('el.open')}</CmdButton>{w.trip && <CmdButton type="el.reset" target={asset.id}>{t('el.reset')}</CmdButton>}</div></div>
  );
}
function EarthPanel({ asset }: { asset: AssetDef }) {
  const s = usePower(); if (!s) return null; const g = !!s.gnd[asset.id];
  return <div>{g && <p className="mb-2"><Status tone="ok">{t('el.isGround')}</Status></p>}<CmdButton type="el.ground" target={asset.id} args={{ on: !g }}>{t(g ? 'el.unground' : 'el.ground')}</CmdButton></div>;
}
const GEN_TONE: Record<string, Tone> = { ready: 'ok', start: 'info', run: 'warn', cool: 'info', fail: 'crit' };
function GenPanel({ asset }: { asset: AssetDef }) {
  const s = usePower(), G = s?.gen[asset.id]; if (!G) return null;
  return <div><p className="mb-2"><Status tone={GEN_TONE[G.st]!}>{t(`el.gen.${G.st}`)}</Status></p><div className="flex flex-wrap items-center gap-2"><CmdButton type="gen.start" target={asset.id} disabled={G.st !== 'ready'}>{t('el.gen.test')}</CmdButton><CmdButton type="gen.stop" target={asset.id} disabled={G.st !== 'run'}>{t('el.gen.stop')}</CmdButton><label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={G.auto} onChange={(e) => void send('gen.auto', asset.id, { on: e.target.checked })} />{t('el.gen.auto')}</label></div></div>;
}
const UPS_TONE: Record<string, Tone> = { input: 'ok', battery: 'warn', bypass: 'warn', off: 'crit' };
function UpsPanel({ asset }: { asset: AssetDef }) {
  const s = usePower(), U = s?.ups[asset.id]; if (!U) return null;
  return <p><Status tone={UPS_TONE[U.by]!}>{t(`el.ups.${U.by}`)}</Status></p>;
}
for (const k of ['breaker', 'coupler', 'ringswitch', 'board']) ASSET_PANELS[k] = SwitchPanel;
Object.assign(ASSET_PANELS, { cable: EarthPanel, generator: GenPanel, ups: UpsPanel });

const TH = ({ children }: { children: ReactNode }) => <th className="cell">{children}</th>;
export function BoardTable() {
  const s = usePower(), supply = useTwin((x) => x.snap?.supply), pts = useTwin((x) => x.snap?.points), select = useTwin((x) => x.select);
  if (!s) return null;
  return (
    <div className="overflow-x-auto max-sm:max-h-[28rem] max-sm:overflow-y-auto" tabIndex={0} role="group" aria-label={t('el.boards')}><table className="cards w-full text-sm sm:min-w-[34rem]"><thead className="text-left text-muted"><tr><TH>{t('el.boards')}</TH><TH>{t('el.cls')}</TH><TH>{t('el.state')}</TH><TH>{t('el.by')}</TH><TH>{t('el.load')}</TH></tr></thead>
      <tbody>{BOARDS.map((b) => { const w = s.sw[b.id]!, on = supply?.[b.id]?.on; return <tr key={b.id}><td className="cell"><button className="text-left underline" onClick={() => select(b.id)}>{nameOf(b.id)}</button></td><td className="cell">{t(`el.cls.${b.cls}`)}{b.gridOnly && <span className="text-muted">, {t('el.gridOnly')}</span>}</td>
        <td className="cell"><Status tone={on ? 'ok' : w.trip ? 'crit' : 'warn'}>{t(on ? 'el.on' : w.trip ? 'el.tripped' : w.shed ? 'el.shed' : 'el.off')}</Status></td><td className="cell">{t(`el.src.${sourceOf(s, b.id)}`)}</td><td className="cell">{fmt(pts?.[`${b.id}.kw`]?.v ?? 0, 0)} kW</td></tr>; })}</tbody></table></div>
  );
}
export function GenUps() {
  const s = usePower(), pts = useTwin((x) => x.snap?.points), select = useTwin((x) => x.select);
  if (!s) return null;
  return (
    <div className="grid gap-4 text-sm sm:grid-cols-2">
      <div><h3 className="mb-1 font-semibold text-muted">{t('el.gens')}</h3><ul className="space-y-2">{GENS.map((g) => { const G = s.gen[g.id]!; return <li key={g.id}><div className="flex flex-wrap items-center gap-x-3"><button className="underline" onClick={() => select(g.id)}>{nameOf(g.id)}</button><Status tone={GEN_TONE[G.st]!}>{t(`el.gen.${G.st}`)}</Status></div><p className="text-muted">{fmt(G.kw, 0)} / {fmt(g.kw, 0)} kW, {t('point.fuel')} {fmt(G.fuel, 0)} %</p></li>; })}</ul></div>
      <div><h3 className="mb-1 font-semibold text-muted">{t('el.ups')}</h3><ul className="space-y-2">{UPSS.map((u) => { const U = s.ups[u.id]!; return <li key={u.id}><div className="flex flex-wrap items-center gap-x-3"><button className="underline" onClick={() => select(u.id)}>{nameOf(u.id)}</button><Status tone={UPS_TONE[U.by]!}>{t(`el.ups.${U.by}`)}</Status></div><p className="text-muted">{fmt(U.kw, 0)} kW, {fmt(U.soc, 0)} %, {t('el.ups.left', { n: fmt(pts?.[`${u.id}.left`]?.v ?? 0, 0) })}</p></li>; })}</ul></div>
    </div>
  );
}
export function AutoSwitch() {
  const s = usePower();
  return <div className="text-sm"><label className="flex min-h-9 items-center gap-2 font-medium"><input type="checkbox" className="h-4 w-4" checked={s?.auto ?? true} onChange={(e) => void send('el.auto', undefined, { on: e.target.checked })} />{t('el.autoOn')}</label><p className="text-muted">{t('el.autoHelp')}</p></div>;
}

const ENDS: Record<string, [string, string]> = { 'RC-1': ['Q-R1', 'S-1B'], 'RC-2': ['S-2A', 'S-2B'], 'RC-3': ['S-3A', 'S-3B'], 'RC-4': ['S-4A', 'S-4B'], 'RC-5': ['S-5A', 'Q-R5'] };
/** Exercise: a short circuit in one cable of the ring. The student finds it and brings the stations back. */
export function RingExercise() {
  const s = usePower(), faults = useTwin((x) => x.snap!.faults), f = faults.find((x) => x.active && x.type === 'cable_fault'), [seen, setSeen] = useState<string>();
  if (!s) return null;
  const stations = NODES.filter((n) => n.kind === 'ringstation'), dark = stations.filter((n) => !s.live[n.id]), ends = f && ENDS[f.target], iso = !!ends && ends.every((q) => !s.sw[q]!.c) && !!s.gnd[f.target], trip = ['Q-R1', 'Q-R5'].filter((q) => s.sw[q]!.trip);
  const need = ['Q-R1', 'Q-R5'].filter((q) => !ends?.includes(q)), closed = need.every((q) => s.sw[q]!.c && !s.sw[q]!.trip), all = !dark.length && closed;
  const step = !iso ? (seen === f?.target ? 2 : 1) : !closed ? 3 : 4, done = iso && all;
  const start = () => { const l = Object.keys(ENDS), id = l[Math.floor(Math.random() * l.length)]!; setSeen(undefined); void send('fault.add', id, { type: 'cable_fault' }); };
  if (!f) return <div className="space-y-2 text-sm"><p>{t('el.exIntro')}</p><button className="btn btn-on" onClick={start}>{t('el.exStart')}</button></div>;
  return (
    <div className="space-y-2 text-sm"><p>{t('el.ex0')} <Status tone={dark.length ? 'warn' : 'ok'}>{t('el.exDark', { n: dark.length })}</Status>{trip.length > 0 && <> <Status tone="crit">{trip.join(', ')}</Status></>}</p>
      <ol className="space-y-1">{[1, 2, 3, 4].map((n) => <li key={n} className={`rounded px-2 py-1 ${!done && n === step ? 'bg-panel2 font-medium' : 'text-muted'}`}>{done || n < step ? '✓' : `${n}.`} {t(`el.ex${n}`)}
        {n === 1 && step === 1 && <label className="mt-1 flex flex-wrap items-center gap-2 font-normal">{t('el.exGuess')}<select className="field text-sm" value="" onChange={(e) => setSeen(e.target.value)}><option value="">{seen ? t('el.exWrong', { id: seen }) : '–'}</option>{Object.keys(ENDS).map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}</select></label>}</li>)}</ol>
      {done && <p><Status tone="ok">{t('el.exDone')}</Status></p>}
      <button className="btn" onClick={() => { void send('el.ground', f.target, { on: false }); void send('fault.clear', f.target, { type: 'cable_fault' }); }}>{t('el.exRepair')}</button></div>
  );
}
