import { ui } from './ui';
import { core } from './core';
import { places } from './places';
import { scene } from './scene';
import { traffic } from './traffic';
import { lessons } from './lessons';

export const en: Record<string, string> = { ...ui, ...core, ...places, ...scene, ...traffic, ...lessons };
