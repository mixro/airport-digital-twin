import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { useNavigate } from 'react-router';
import { Box, X } from 'lucide-react';
import { GLOSSARY } from '@/learn/glossary';
import { t } from '@/i18n';

export const useGloss = create<{ key: string | null; open(key: string | null): void }>((set) => ({ key: null, open: (key) => set({ key }) }));
const forms = Object.keys(GLOSSARY).flatMap((key) => t(`gl.${key}`).split(',').map((w) => ({ key, w: w.trim() }))).sort((a, b) => b.w.length - a.w.length);
const byForm = new Map(forms.map((f) => [f.w.toLowerCase(), f])), RE = new RegExp(`(?<![\\w-])(${forms.map((f) => f.w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|')})(?![\\w-])`, 'gi');
/** Cuts a text at the words of the glossary. Each word is marked once. Abbreviations must have the same capital letters. */
export function pieces(text: string): (string | { key: string; w: string })[] {
  const out: (string | { key: string; w: string })[] = [], seen = new Set<string>(); let from = 0;
  for (const m of text.matchAll(RE)) { const f = byForm.get(m[0].toLowerCase())!; if (seen.has(f.key) || (/[A-Z]{2}/.test(f.w) && f.w !== m[0])) continue; seen.add(f.key); if (m.index > from) out.push(text.slice(from, m.index)); out.push({ key: f.key, w: m[0] }); from = m.index + m[0].length; }
  if (from < text.length) out.push(text.slice(from)); return out;
}
/** A text whose special words open their explanation. */
export function Rich({ children }: { children: string }): ReactNode {
  const open = useGloss((s) => s.open);
  return pieces(children).map((p, i) => (typeof p === 'string' ? p : <button key={i} type="button" data-term={p.key} title={t(`gl.${p.key}.d`)} className="cursor-help text-left underline decoration-dotted underline-offset-4 hover:text-accent" onClick={() => open(p.key)}>{p.w}</button>));
}
export const word = (key: string) => { const w = t(`gl.${key}`).split(',')[0]!; return w.charAt(0).toUpperCase() + w.slice(1); };
/** The explanation of one word. It stays in a corner, so the page behind it still works. */
export function GlossCard() {
  const { key, open } = useGloss(), nav = useNavigate();
  useEffect(() => { if (!key) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') open(null); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [key, open]);
  if (!key) return null;
  return (
    <div role="status" className="noprint fixed right-3 bottom-20 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-lg border border-accent bg-panel p-3 shadow-lg md:bottom-4" data-gloss={key}>
      <div className="flex items-start gap-2"><b className="flex-1">{word(key)}</b><button className="btn min-h-8 border-transparent px-1.5" aria-label={t('why.close')} onClick={() => open(null)}><X size={16} aria-hidden /></button></div>
      <p className="text-sm">{t(`gl.${key}.d`)}</p>
      <button className="btn mt-2 text-sm" onClick={() => { void nav(`/3d?asset=${encodeURIComponent(GLOSSARY[key]!)}`); open(null); }}><Box size={16} aria-hidden />{t('gl.show')}</button>
    </div>
  );
}
