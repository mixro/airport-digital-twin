import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Role } from '@/engine/types';

export type Level = 1 | 2 | 3; // Beginner, Technician, Engineer
interface Prefs {
  theme: 'dark' | 'light';
  role: Role;
  level: Level;
  navIcons: boolean;
  collapsed: Record<string, boolean>;
  quality: 'auto' | 'low' | 'medium' | 'high';
  sound: boolean;
  big: boolean; // presentation mode
  set(p: Partial<Omit<Prefs, 'set'>>): void;
}
export const usePrefs = create<Prefs>()(persist((set) => ({
  theme: 'dark', role: 'student', level: 1, navIcons: false, collapsed: {}, quality: 'auto', sound: false, big: false,
  set: (p) => set(p),
}), { name: 'mr0-prefs' }));
