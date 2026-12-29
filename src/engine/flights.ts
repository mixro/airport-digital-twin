import type { Plan } from '@/seed/schedule';
import type { Mover, Runway } from './motion';

export type FlightState = 'scheduled' | 'inbound' | 'holding' | 'final' | 'goaround' | 'landed' | 'taxiin' | 'onstand' | 'boarding' | 'ready' | 'pushback' | 'startup' | 'taxiout' | 'holdpoint' | 'lineup' | 'takeoff' | 'departed' | 'diverted' | 'cancelled';
export type TaskKey = 'chocks' | 'gpu' | 'bridge' | 'deboard' | 'unload' | 'toilet' | 'clean' | 'cater' | 'fuel' | 'load' | 'board' | 'doors' | 'bridgeoff' | 'tug';
export interface Task { k: TaskKey; st: 0 | 1 | 2; p: number; d: number; t0?: number; t1?: number; why?: string; crit?: boolean; est: number }
export type Reason = 'late_arrival' | 'handling' | 'fuel' | 'pax' | 'bags' | 'atc' | 'weather' | 'stand' | 'power' | 'aircraft' | 'security' | 'equipment' | 'cargo';

export interface Flight extends Plan {
  prev?: string; // earlier visit of the same aircraft: its delay travels with it
  st: FlightState;
  since: number;
  ev: number; // last event of this flight
  stand: string;
  eta: number; // time at the start of the final approach
  rw?: Runway;
  exit?: string;
  route?: string[];
  edges?: string[];
  ends?: string[]; // path mark at the end of each edge
  own: number; rel: number;
  m?: Mover;
  hold?: boolean; // stopped by the controller
  why?: string; // what it waits for now
  whyEv?: number;
  ata?: number; aibt?: number; aobt?: number; atd?: number;
  tobt?: number; tsat?: number;
  approved?: boolean;
  ms: (number | null)[]; // the 16 A-CDM milestones
  reasons: Partial<Record<Reason, number>>; // seconds
  tasks?: Task[];
  fuel: number; // kg to load
  apu: number; // kg of fuel burnt by the auxiliary power unit
  checked?: boolean;
  lateEv?: number; // event that made it late
  via?: string;
  emergency?: boolean;
  truck?: boolean | undefined; // the hydrant does not work: a fuel truck serves this flight
}
export interface DoneFlight { id: string; arrNo: string; depNo: string; airline: string; type: string; stand: string; sta: number; aibt?: number; std: number; aobt?: number; paxIn: number; paxOut: number; end: 'departed' | 'diverted' | 'cancelled'; reasons: Partial<Record<Reason, number>> }

export const PRE: FlightState[] = ['scheduled', 'inbound', 'holding'];
export const AIR: FlightState[] = ['final', 'goaround'];
export const PARKED: FlightState[] = ['onstand', 'boarding', 'ready'];
export const OUT: FlightState[] = ['pushback', 'startup', 'taxiout', 'holdpoint', 'lineup', 'takeoff'];
export const GONE: FlightState[] = ['departed', 'diverted', 'cancelled'];
/** Delay of the departure in seconds, now or final. */
export const depDelay = (f: Flight, t: number) => (f.aobt ?? Math.max(t, f.tobt ?? 0)) - f.std;
