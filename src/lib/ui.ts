import { WeatherType } from './climates';

export function weatherIcon(t: WeatherType): string {
  switch (t) {
    case 'rain':
      return 'fa-cloud-rain';
    case 'snow':
      return 'fa-snowflake';
    case 'dust':
      return 'fa-wind';
    case 'ash':
      return 'fa-fire-flame-curved';
    case 'aurora':
      return 'fa-meteor';
    default:
      return 'fa-circle';
  }
}

export function weatherLabel(t: WeatherType): string {
  switch (t) {
    case 'rain':
      return 'Rain';
    case 'snow':
      return 'Snowfall';
    case 'dust':
      return 'Dust Drift';
    case 'ash':
      return 'Ashfall';
    case 'aurora':
      return 'Aurora';
    default:
      return 'Clear Skies';
  }
}

export function formatTemp(t: number): string {
  const sign = t > 0 ? '+' : '';
  return `${sign}${t.toFixed(1)}\u00b0`;
}

export function formatCoord(lat: number, lon: number): string {
  const la = `${Math.abs(lat).toFixed(0)}\u00b0${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lon).toFixed(0)}\u00b0${lon >= 0 ? 'E' : 'W'}`;
  return `${la} ${lo}`;
}

export function intensityDots(intensity: number): number {
  if (intensity <= 0.02) return 0;
  if (intensity < 0.4) return 1;
  if (intensity < 0.75) return 2;
  return 3;
}
