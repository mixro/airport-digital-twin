import { ui } from './ui';
import { core } from './core';
import { places } from './places';
import { scene } from './scene';
import { traffic } from './traffic';
import { people } from './people';
import { power } from './power';
import { safety } from './safety';
import { building } from './building';
import { digital } from './digital';
import { operations } from './operations';
import { lessons } from './lessons';
import { scenarios } from './scenarios';
import { quiz } from './quiz';
import { exercises } from './exercises';
import { learning } from './learning';
import { glossary } from './glossary';

export const en: Record<string, string> = { ...ui, ...core, ...places, ...scene, ...traffic, ...people, ...power, ...safety, ...building, ...digital, ...operations, ...lessons, ...scenarios, ...quiz, ...exercises, ...learning, ...glossary };
