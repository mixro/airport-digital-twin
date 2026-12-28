export interface WeatherPreset {
  temp: number; swing: number; rh: number; windDir: number; windKt: number; gustKt: number; vis: number; ceiling: number;
  rain: number; cloud: number; qnh: number; lightning: boolean;
}
/** Teaching values. Visibility in metres, ceiling in feet, rain in mm/h. */
export const WEATHER: Record<string, WeatherPreset> = {
  clear: { temp: 27, swing: 4, rh: 60, windDir: 80, windKt: 8, gustKt: 11, vis: 15000, ceiling: 25000, rain: 0, cloud: 0.15, qnh: 1012, lightning: false },
  hot: { temp: 34, swing: 5, rh: 45, windDir: 100, windKt: 6, gustKt: 9, vis: 12000, ceiling: 25000, rain: 0, cloud: 0.05, qnh: 1009, lightning: false },
  haze: { temp: 29, swing: 4, rh: 65, windDir: 70, windKt: 4, gustKt: 6, vis: 3500, ceiling: 6000, rain: 0, cloud: 0.4, qnh: 1011, lightning: false },
  rain: { temp: 25, swing: 2, rh: 90, windDir: 110, windKt: 13, gustKt: 19, vis: 4500, ceiling: 1800, rain: 8, cloud: 0.9, qnh: 1007, lightning: false },
  storm: { temp: 24, swing: 1, rh: 95, windDir: 130, windKt: 20, gustKt: 36, vis: 1800, ceiling: 1000, rain: 45, cloud: 1, qnh: 1003, lightning: true },
  fog: { temp: 21, swing: 2, rh: 99, windDir: 60, windKt: 2, gustKt: 3, vis: 380, ceiling: 130, rain: 0, cloud: 0.8, qnh: 1015, lightning: false },
  west: { temp: 26, swing: 4, rh: 60, windDir: 265, windKt: 14, gustKt: 20, vis: 12000, ceiling: 8000, rain: 0, cloud: 0.4, qnh: 1010, lightning: false },
};
