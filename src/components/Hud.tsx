import { PlanetData } from '../lib/planet';
import { WeatherState } from '../three/ObservatoryScene';
import { intensityDots, weatherIcon, weatherLabel } from '../lib/ui';

interface Props {
  planet: PlanetData | null;
  worldsCatalogued: number;
  weather: WeatherState;
  onOpenMenu: () => void;
}

export function Hud({ planet, worldsCatalogued, weather, onOpenMenu }: Props) {
  const dots = intensityDots(weather.intensity);
  return (
    <div className="hud">
      <div className="hud-left">
        {planet && (
          <div className="hud-title glass">
            <span className="name">
              {planet.name}
              <span className="desig">{planet.designation}</span>
            </span>
            <span className="climate">
              {planet.climate.name} · {planet.climate.tagline}
            </span>
          </div>
        )}
        <span className="chip">
          <i className={`fa-solid ${weatherIcon(weather.type)}`} />
          {weatherLabel(weather.type)}
          <span className="dots">
            <span className={`dot ${dots >= 1 ? 'on' : ''}`} />
            <span className={`dot ${dots >= 2 ? 'on' : ''}`} />
            <span className={`dot ${dots >= 3 ? 'on' : ''}`} />
          </span>
        </span>
      </div>

      <div className="hud-right">
        <span className="worlds">
          <i className="fa-solid fa-globe" />
          <span className="num">{worldsCatalogued}</span>
          catalogued
        </span>
        <button className="icon-btn" aria-label="Menu" onClick={onOpenMenu}>
          <i className="fa-solid fa-bars" />
        </button>
      </div>
    </div>
  );
}
