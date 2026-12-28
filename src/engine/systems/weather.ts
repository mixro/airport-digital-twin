import type { Ctx, Module } from '../context';
import { WEATHER, type WeatherPreset } from '@/seed/weather';
import { localHour } from '../time';

export interface WeatherState {
  preset: string;
  temp: number; // °C outside air
  rh: number; // %
  windDir: number; // degrees, where the wind comes from
  windKt: number;
  gustKt: number;
  vis: number; // metres
  ceiling: number; // feet
  rain: number; // mm/h
  cloud: number; // 0..1
  qnh: number; // hPa
  lightning: boolean;
  ev: number;
}

const approach = (v: number, target: number, rate: number) => v + (target - v) * rate;
/** Fog and other visibility change on a logarithmic scale, as people notice it. */
const approachLog = (v: number, target: number, rate: number) => Math.exp(approach(Math.log(v), Math.log(target), rate));

export function sunElevation(t: number): number {
  // Low latitude: the sun passes nearly overhead at 12:30 local time.
  const h = ((localHour(t) - 12.5) / 24) * 2 * Math.PI;
  return Math.asin(Math.max(-1, 0.998 * Math.cos(h) * 0.99 - 0.02)) * (180 / Math.PI);
}
/** Clear-sky daylight from 0 to 1. */
export const daylight = (t: number) => Math.min(1, Math.max(0, (sunElevation(t) + 5) / 25));

const target = (w: WeatherState): WeatherPreset => WEATHER[w.preset] ?? WEATHER.clear!;
const outside = (ctx: Ctx, p: WeatherPreset) => p.temp + p.swing * Math.cos(((localHour(ctx.t) - 14.5) / 24) * 2 * Math.PI);

export const weather: Module<WeatherState> = {
  id: 'weather',
  init(ctx) {
    const preset = WEATHER[ctx.state.cfg.weather] ? ctx.state.cfg.weather : 'clear';
    const p = WEATHER[preset]!;
    const ev = ctx.emit('weather', 'WX-1', { preset });
    return {
      preset, temp: outside(ctx, p), rh: p.rh, windDir: p.windDir, windKt: p.windKt, gustKt: p.gustKt, vis: p.vis, ceiling: p.ceiling,
      rain: p.rain, cloud: p.cloud, qnh: p.qnh, lightning: p.lightning, ev,
    };
  },
  slow(ctx, w, dt) {
    const p = target(w);
    const k = 1 - Math.exp(-dt / 240); // about four minutes to change
    w.temp = approach(w.temp, outside(ctx, p), k);
    w.rh = approach(w.rh, p.rh, k);
    w.windDir = (w.windDir + (((p.windDir - w.windDir + 540) % 360) - 180) * k + ctx.range('wind', -0.6, 0.6) + 360) % 360;
    w.windKt = Math.max(0, approach(w.windKt, p.windKt, k) + ctx.range('wind', -0.15, 0.15));
    w.gustKt = Math.max(w.windKt, approach(w.gustKt, p.gustKt, k));
    w.vis = approachLog(w.vis, p.vis, k);
    w.ceiling = approachLog(w.ceiling, p.ceiling, k);
    w.rain = approach(w.rain, p.rain, k);
    if (w.rain < 0.02) w.rain = 0;
    w.cloud = approach(w.cloud, p.cloud, k);
    w.qnh = approach(w.qnh, p.qnh, k);
    w.lightning = p.lightning && w.rain > p.rain * 0.4;
    ctx.setPoint('WX-1.temp', w.temp);
    ctx.setPoint('WX-1.wind', w.windKt);
    ctx.setPoint('WX-1.winddir', w.windDir);
    ctx.setPoint('WX-1.vis', w.vis);
    ctx.setPoint('WX-1.ceiling', w.ceiling);
    ctx.setPoint('WX-1.rain', w.rain);
    ctx.setPoint('WX-1.qnh', w.qnh);
    ctx.setPoint('WX-1.rh', w.rh);
    ctx.alarm('WX-1', 'WX_LIGHTNING', w.lightning, w.ev);
    ctx.alarm('WX-1', 'WX_LOW_VIS', w.vis < 800, w.ev);
    ctx.alarm('WX-1', 'WX_WIND', w.gustKt > 30, w.ev);
  },
  commands: {
    'weather.set': (ctx, w, c) => {
      const preset = String(c.args?.preset ?? '');
      if (!WEATHER[preset]) return { ok: false, reason: 'not_found' };
      w.preset = preset;
      w.ev = ctx.emit('weather', 'WX-1', { preset });
      if (c.args?.now) {
        const p = target(w);
        Object.assign(w, { temp: outside(ctx, p), rh: p.rh, windDir: p.windDir, windKt: p.windKt, gustKt: p.gustKt, vis: p.vis, ceiling: p.ceiling, rain: p.rain, cloud: p.cloud, qnh: p.qnh });
      }
      return { ok: true };
    },
  },
  view: (_ctx, w) => ({ ...w }),
};
