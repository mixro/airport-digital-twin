import { pt, type Pack } from './define';

export const corePack: Pack = {
  assets: [
    { id: 'WX-1', kind: 'wxstation', tag: 'midfield', system: 'weather', pos: [-1450, 0, -110], size: [6, 10, 6], level: 'EXT', feed: 'UPS-AF', kw: 1, controller: 'AWOS-1' },
  ],
  points: [
    pt('WX-1', 'temp', '°C', { trend: true }), pt('WX-1', 'rh', '%', { digits: 0, tech: 2 }), pt('WX-1', 'wind', 'kt', { trend: true, digits: 0 }),
    pt('WX-1', 'winddir', '°', { digits: 0 }), pt('WX-1', 'vis', 'm', { trend: true, digits: 0 }), pt('WX-1', 'ceiling', 'ft', { digits: 0 }),
    pt('WX-1', 'rain', 'mm/h', { trend: true }), pt('WX-1', 'qnh', 'hPa', { digits: 0, tech: 2 }),
  ],
  alarms: [
    { code: 'WX_LIGHTNING', prio: 2, system: 'weather', delay: 10 },
    { code: 'WX_LOW_VIS', prio: 3, system: 'weather', delay: 30 },
    { code: 'WX_WIND', prio: 3, system: 'weather', delay: 30 },
  ],
  faults: [
    { type: 'sensor_stuck', system: 'weather', kinds: ['wxstation'] },
  ],
};
