import type { Args, AssetDef, SimEvent } from '@/engine/types';
import { en } from './en';

/** One flat table of texts for each language. To add a language, copy the files in ./en and register the table here. */
const LANGS: Record<string, Record<string, string>> = { en };
const table = LANGS.en!;

export function has(key: string) { return key in table; }
export function t(key: string, data?: Args): string {
  const s = table[key];
  if (s === undefined) return key;
  return data ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(data[k] ?? '')) : s;
}
export const assetName = (a: AssetDef | undefined, id = '') => (!a ? id : a.kind === 'room' ? t(`room.${a.tag}`) : `${t(`kind.${a.kind}`)} ${a.tag}`.trim());

/** Text of one event. Values that are keys themselves (weather preset, alarm code, command) are translated too. */
export function eventText(e: SimEvent, nameOf: (id: string) => string): string {
  const d: Args = { ...e.data };
  if (typeof d.preset === 'string') d.preset = t(`wx.${d.preset}`);
  if (typeof d.code === 'string') d.code = t(`alarm.${d.code}`);
  if (typeof d.cmd === 'string') d.cmd = t(`cmd.${d.cmd}`);
  if (typeof d.type === 'string' && has(`fault.${d.type}`)) d.type = t(`fault.${d.type}`);
  if (typeof d.role === 'string') d.role = t(`role.${d.role}`);
  if (typeof d.reason === 'string') d.reason = has(`refused.${d.reason}`) ? t(`refused.${d.reason}`) : has(`reason.${d.reason}`) ? t(`reason.${d.reason}`) : d.reason;
  if (typeof d.why === 'string') d.why = has(`elwhy.${d.why}`) ? t(`elwhy.${d.why}`) : has(`reason.${d.why}`) ? t(`reason.${d.why}`) : d.why;
  if (typeof d.cat === 'string') d.cat = t(`cat.${d.cat}`);
  if (typeof d.place === 'string') d.place = nameOf(d.place);
  if (typeof d.how === 'string') d.how = t(`how.${d.how}`);
  if (typeof d.step === 'string' && has(`tank.${d.step}`)) d.step = t(`tank.${d.step}`);
  if (typeof d.kind === 'string' && has(`inc.${d.kind}`)) d.inc = t(`inc.${d.kind}`);
  if (typeof d.kind === 'string' && has(`upd.${d.kind}`)) d.upd = t(`upd.${d.kind}`);
  if (typeof d.found === 'string') d.found = t(`found.${d.found}`);
  if (typeof d.part === 'string') d.part = t(`mt.part.${d.part}`);
  if (typeof d.team === 'string') d.team = t(`team.${d.team}`);
  const asset = e.asset ? nameOf(e.asset) : '';
  return t(`ev.${e.type}`, { asset, ...d }).replace(/\s+([.,])/g, '$1').trim();
}
