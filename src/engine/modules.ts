import type { Module } from './context';
import { weather } from './systems/weather';
import { supply } from './systems/supply';
import { agl } from './systems/agl';
import { navaids } from './systems/navaids';
import { traffic } from './systems/traffic';
import { stands } from './systems/stands';
import { pax } from './systems/pax';
import { baggage } from './systems/baggage';

/** The order matters: supply first, then the systems that need it. */
export const MODULES: Module[] = [weather, supply, agl, navaids, traffic, stands, pax, baggage] as Module[];
