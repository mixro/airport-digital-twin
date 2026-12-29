import type { Module } from './context';
import { weather } from './systems/weather';
import { supply } from './systems/supply';
import { agl } from './systems/agl';
import { navaids } from './systems/navaids';
import { traffic } from './systems/traffic';
import { stands } from './systems/stands';
import { fuel } from './systems/fuel';
import { water } from './systems/water';
import { fire } from './systems/fire';
import { rescue } from './systems/rescue';
import { pax } from './systems/pax';
import { baggage } from './systems/baggage';
import { it } from './systems/it';
import { lifts } from './systems/lifts';
import { hvac } from './systems/hvac';
import { utility } from './systems/utility';
import { security } from './systems/security';
import { cargo } from './systems/cargo';
import { landside } from './systems/landside';
import { maint } from './systems/maint';
import { records } from './systems/records';
import { energy } from './systems/energy';

/** The order matters: supply first, then the systems that need it. */
export const MODULES: Module[] = [weather, supply, it, agl, navaids, water, traffic, stands, fuel, pax, baggage, fire, rescue, lifts, security, utility, hvac, cargo, landside, maint, energy, records] as Module[];
