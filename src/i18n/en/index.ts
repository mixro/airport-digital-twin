import { ui } from './ui';
import { core } from './core';
import { places } from './places';
import { scene } from './scene';

export const en: Record<string, string> = { ...ui, ...core, ...places, ...scene };
