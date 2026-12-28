/** Aircraft types of the twin. The names are generic on purpose. */
export type Wake = 'J' | 'H' | 'M' | 'L'; // super, heavy, medium, light
export interface AircraftType {
  id: string; size: 'C' | 'E'; wake: Wake; seats: number; len: number; span: number; radius: number; wheelbase: number; ng: number; // ng: nose to nose gear
  vapp: number; // m/s on final
  vr: number; // m/s at rotation
  roll: number; // take-off roll in metres
  brake: number; // m/s2 on a dry runway
  acc: number; // m/s2 in the take-off roll
  turn: number; // planned turnaround in minutes
  burn: number; // fuel in kg for each nautical mile
  tank: number; // largest uplift in kg
  apu: number; // kg of fuel each hour for the auxiliary power unit
  engines: 'prop' | 'jet'; cargo?: boolean;
}
const kt = (v: number) => v * 0.5144;
export const TYPES: Record<string, AircraftType> = {
  T72: { id: 'T72', size: 'C', wake: 'M', seats: 72, len: 27, span: 27, radius: 1.4, wheelbase: 11, ng: 3, vapp: kt(120), vr: kt(112), roll: 1050, brake: 1.7, acc: 1.75, turn: 45, burn: 2.4, tank: 4500, apu: 60, engines: 'prop' },
  N180: { id: 'N180', size: 'C', wake: 'M', seats: 180, len: 38, span: 35, radius: 2, wheelbase: 13, ng: 5, vapp: kt(136), vr: kt(142), roll: 1650, brake: 1.7, acc: 1.85, turn: 55, burn: 5.6, tank: 18000, apu: 110, engines: 'jet' },
  N220: { id: 'N220', size: 'C', wake: 'M', seats: 220, len: 44, span: 35.5, radius: 2, wheelbase: 17, ng: 5, vapp: kt(141), vr: kt(148), roll: 1850, brake: 1.7, acc: 1.8, turn: 60, burn: 6.2, tank: 21000, apu: 115, engines: 'jet' },
  W300: { id: 'W300', size: 'E', wake: 'H', seats: 300, len: 63, span: 60, radius: 2.9, wheelbase: 25, ng: 6, vapp: kt(142), vr: kt(150), roll: 2150, brake: 1.55, acc: 1.65, turn: 105, burn: 12.5, tank: 90000, apu: 210, engines: 'jet' },
  W360: { id: 'W360', size: 'E', wake: 'H', seats: 360, len: 68, span: 62, radius: 3.05, wheelbase: 28, ng: 6, vapp: kt(145), vr: kt(154), roll: 2350, brake: 1.5, acc: 1.6, turn: 115, burn: 14.5, tank: 110000, apu: 230, engines: 'jet' },
  F70: { id: 'F70', size: 'E', wake: 'H', seats: 0, len: 63, span: 61, radius: 2.9, wheelbase: 25, ng: 6, vapp: kt(143), vr: kt(150), roll: 2300, brake: 1.5, acc: 1.6, turn: 110, burn: 13, tank: 90000, apu: 200, engines: 'jet', cargo: true },
};
/** Invented airlines. */
export interface Airline { code: string; name: string; tail: string; accent: string; types: string[]; share: number }
export const AIRLINES: Airline[] = [
  { code: 'MD', name: 'Meridara', tail: '#1d6f78', accent: '#5cc0d8', types: ['N180', 'N220', 'W300', 'W360'], share: 0.4 },
  { code: 'ZP', name: 'Zephara', tail: '#b4552d', accent: '#f2b23c', types: ['N180', 'N220'], share: 0.22 },
  { code: 'OV', name: 'Orvanta', tail: '#5a4a86', accent: '#b9a6e6', types: ['N220', 'W300', 'W360'], share: 0.2 },
  { code: 'NV', name: 'Norvane', tail: '#a83a52', accent: '#f3b7c2', types: ['N180', 'W300'], share: 0.18 },
  { code: 'TL', name: 'Talu Link', tail: '#2d6a3e', accent: '#9bd19f', types: ['T72'], share: 1 },
  { code: 'KV', name: 'Kargavo', tail: '#33414a', accent: '#f2b23c', types: ['F70'], share: 1 },
];
/** Invented cities with their distance in nautical miles. */
export interface City { code: string; name: string; nm: number }
export const CITIES: City[] = [
  { code: 'ALD', name: 'Aldamar', nm: 160 }, { code: 'BRO', name: 'Brovik', nm: 210 }, { code: 'CAS', name: 'Castelune', nm: 130 }, { code: 'DUN', name: 'Dunmarrow', nm: 240 }, { code: 'ELO', name: 'Elora Bay', nm: 190 },
  { code: 'FEN', name: 'Fenwara', nm: 480 }, { code: 'GOL', name: 'Golmira', nm: 560 }, { code: 'HAV', name: 'Havelund', nm: 720 }, { code: 'ISK', name: 'Iskandra', nm: 850 }, { code: 'JOR', name: 'Joravia', nm: 640 }, { code: 'KAL', name: 'Kalvessa', nm: 980 }, { code: 'LUM', name: 'Lumora', nm: 430 }, { code: 'MAR', name: 'Marisol City', nm: 1150 }, { code: 'NOR', name: 'Nordhaven', nm: 1320 }, { code: 'OST', name: 'Ostrava Point', nm: 900 },
  { code: 'PEL', name: 'Pelagia', nm: 2600 }, { code: 'QUI', name: 'Quintara', nm: 3100 }, { code: 'RAV', name: 'Ravenholt', nm: 3700 }, { code: 'SOL', name: 'Solmere', nm: 2900 }, { code: 'TAR', name: 'Tarquin', nm: 4300 }, { code: 'UMB', name: 'Umbria Falls', nm: 3400 }, { code: 'VAL', name: 'Valdora', nm: 4900 },
];
export const CITY = new Map(CITIES.map((c) => [c.code, c]));
export const AIRLINE = new Map(AIRLINES.map((a) => [a.code, a]));
