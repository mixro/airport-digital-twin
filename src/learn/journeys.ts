/** Five ways through the airport. Each stop has an asset for the camera and one page for more. */
export interface Stop { asset: string; page: string; points: string[] }
export interface Journey { id: string; follow?: 'passenger' | 'aircraft'; stops: Stop[] }
const s = (asset: string, page: string, ...points: string[]): Stop => ({ asset, page, points });
export const JOURNEYS: Journey[] = [
  { id: 'passenger', follow: 'passenger', stops: [s('ROAD-1', '/cargo', 'ROAD-1.speed'), s('KERB-1', '/cargo', 'KERB-1.used'), s('CK-1', '/pax', 'CK-1.wait', 'CK-1.queue'), s('SEC-W', '/pax', 'SEC-W.wait'), s('PPD-1', '/pax', 'PPD-1.wait'), s('RM-AIR', '/pax', 'BLD-T.people'), s('GATE-A1', '/flights'), s('STAND-A1', '/stands', 'GSE-1.standsused')] },
  { id: 'bag', stops: [s('CK-1', '/baggage'), s('CB-1', '/baggage', 'CB-1.bags'), s('XR-1', '/baggage', 'XR-1.bags'), s('SRT-1', '/baggage', 'SRT-1.bags', 'SRT-1.speed'), s('EBS-1', '/baggage', 'EBS-1.bags'), s('MU-1', '/baggage', 'MU-1.bags'), s('STAND-A3', '/stands'), s('CAR-1', '/baggage', 'CAR-1.bags')] },
  { id: 'aircraft', follow: 'aircraft', stops: [s('LOC-09', '/navaids', 'LOC-09.signal'), s('RWY-1', '/traffic', 'RWY-1.occupancy', 'RWY-1.moves'), s('TWY-A-200~A0', '/traffic'), s('STAND-A2', '/stands', 'GSE-1.standsused'), s('PIT-A2', '/fuel', 'FUEL-1.fuelflow'), s('GSE-1', '/stands', 'GSE-1.busy'), s('BLD-TW', '/traffic'), s('RWY-1', '/traffic', 'RWY-1.moves')] },
  { id: 'fuel', stops: [s('BAY-1', '/fuel'), s('TK-1', '/fuel'), s('P-F1', '/fuel', 'P-F1.fuelflow', 'FUEL-1.bar'), s('FF-1', '/fuel', 'FF-1.dp'), s('HS-2', '/fuel', 'HS-2.bar'), s('PIT-A3', '/fuel', 'FUEL-1.fuelflow'), s('STAND-A3', '/stands')] },
  { id: 'kwh', stops: [s('GF-1', '/electrical', 'GF-1.kw'), s('TR-1', '/electrical', 'TR-1.loadpct'), s('MV-A', '/electrical', 'MV-A.kw'), s('RC-1', '/electrical', 'RC-1.kw'), s('TX-T1', '/electrical', 'TX-T1.loadpct'), s('LV-T-N', '/electrical', 'LV-T-N.kw'), s('AHU-1', '/hvac', 'AHU-1.fanpct'), s('CT-1', '/hvac', 'CHP-1.cwt')] },
];
export const JOURNEY = new Map(JOURNEYS.map((j) => [j.id, j]));
