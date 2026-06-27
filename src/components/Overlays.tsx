import { useEffect, useState } from 'react';
import { CatalogueSummary } from '../hooks/useObservatory';
import { DiscoveryDef } from '../lib/discoveries';
import { PlanetData } from '../lib/planet';
import { Reading } from '../lib/readings';
import { formatCoord, formatTemp, weatherIcon, weatherLabel } from '../lib/ui';

/* ------------------------------------------------------------------ Reading */

function Metric({ icon, label, value, unit }: { icon: string; label: string; value: string; unit?: string }) {
  return (
    <div className="metric">
      <span className="m-label">
        <i className={`fa-solid ${icon}`} />
        {label}
      </span>
      <span className="m-value">{value}</span>
      {unit && <span className="m-unit">{unit}</span>}
    </div>
  );
}

export function ReadingCard({ reading, onClose }: { reading: Reading; onClose: () => void }) {
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="titles">
            <span className="eyebrow">Atmospheric Reading</span>
            <span className="title">{reading.biome}</span>
            <span className="sub">{formatCoord(reading.lat, reading.lon)}</span>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <span className="chip" style={{ marginBottom: 14, alignSelf: 'flex-start' }}>
          <i className={`fa-solid ${weatherIcon(reading.weatherType)}`} />
          {weatherLabel(reading.weatherType)} · {reading.weatherActive ? 'Active' : 'Calm'}
        </span>

        <div className="metric-grid">
          <Metric icon="fa-temperature-half" label="Temp" value={formatTemp(reading.temp)} />
          <Metric icon="fa-gauge-high" label="Pressure" value={reading.pressure.toFixed(2)} unit="atm" />
          <Metric icon="fa-wind" label="Wind" value={`${reading.wind}`} unit={`${reading.windDir} · km/h`} />
          <Metric icon="fa-droplet" label="Humidity" value={`${reading.humidity}`} unit="%" />
          <Metric icon="fa-eye" label="Visibility" value={`${reading.visibility}`} unit="km" />
          <Metric icon="fa-mountain" label="Altitude" value={`${Math.round(reading.elevation * 100)}`} unit="%" />
        </div>

        <div className="composition">
          {reading.gases.map((g) => (
            <div className="gas-row" key={g.name}>
              <div className="gas-top">
                <span className="g-name">{g.name}</span>
                <span className="g-pct">{g.pct}%</span>
              </div>
              <div className="gas-bar">
                <div className="gas-fill" style={{ width: `${g.pct}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="note">{reading.note}</div>

        <div className="btn-row">
          <button className="btn-ghost" onClick={onClose}>
            <i className="fa-solid fa-check" />
            Log reading
          </button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Unlock toast */

export function UnlockToast({
  discovery,
  planet,
  onDismiss
}: {
  discovery: DiscoveryDef;
  planet: PlanetData;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(t);
  }, [discovery, onDismiss]);

  return (
    <div className="toast" onClick={onDismiss}>
      <span className="t-icon">
        <i className={`fa-solid ${discovery.icon}`} />
      </span>
      <span className="t-text">
        <span className="t-eyebrow">Discovery Unlocked</span>
        <span className="t-name">{discovery.name(planet)}</span>
        <span className="t-desc">{discovery.desc(planet)}</span>
      </span>
    </div>
  );
}

/* ----------------------------------------------------------------- Menu */

export function MenuModal({
  recoveryCode,
  onEnterCode,
  onClose,
  autoRotate,
  onToggleAutoRotate
}: {
  recoveryCode: string;
  onEnterCode: (code: string) => boolean;
  onClose: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  const submit = () => {
    const ok = onEnterCode(code);
    setError(!ok);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="titles">
            <span className="eyebrow">Observatory</span>
            <span className="title">Menu</span>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="menu-section">
          <div className="h">Recovery code</div>
          <div className="code-box">
            <span className="code">{recoveryCode}</span>
            <button className="copy-pill" onClick={copy}>
              <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`} />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="about" style={{ marginTop: 10 }}>
            Save this code to restore your current planet and discoveries on another device.
          </p>
        </div>

        <div className="menu-section">
          <div className="h">Restore from code</div>
          <div className="field">
            <input
              className="input"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(false);
              }}
              placeholder="XXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
            <button className="btn-primary" onClick={submit}>
              <i className="fa-solid fa-arrow-rotate-right" />
              Restore world
            </button>
            {error && (
              <div className="error">
                <i className="fa-solid fa-circle-exclamation" />
                That code could not be read. Check it and try again.
              </div>
            )}
          </div>
        </div>

        <div className="menu-section">
          <div className="h">Settings</div>
          <div className={`toggle ${autoRotate ? 'on' : ''}`} onClick={onToggleAutoRotate}>
            <span className="t-label">
              <i className="fa-solid fa-arrows-rotate" />
              Slow planetary rotation
            </span>
            <span className="switch" />
          </div>
        </div>

        <div className="menu-section">
          <div className="h">About</div>
          <p className="about">
            <strong>Alien Weather Observatory</strong> studies imaginary weather on procedurally generated
            worlds. Rotate a planet, launch probes, and catalogue five discoveries to summon a new world
            with its own climate, palette, and weather. Progress is stored on this device.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Catalogue */

export function CatalogueModal({
  catalogue,
  discoveryDefs,
  onAdvance,
  onClose
}: {
  catalogue: CatalogueSummary;
  discoveryDefs: DiscoveryDef[];
  onAdvance: () => void;
  onClose: () => void;
}) {
  const { planet, mask } = catalogue;
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="catalogue">
          <div className="badge">
            <i className="fa-solid fa-flag-checkered" />
          </div>
          <div className="c-title">World Catalogued</div>
          <div className="c-sub">
            {planet.name} {planet.designation} · {planet.climate.name}
          </div>
          <div className="c-list">
            {discoveryDefs.map((d) => (
              <div className="disc-item unlocked" key={d.id}>
                <span className="disc-icon">
                  <i className={`fa-solid ${d.icon}`} />
                </span>
                <span className="disc-text">
                  <span className="disc-name">{d.name(planet)}</span>
                  <span className="disc-sub">{d.desc(planet)}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="btn-row">
            <button className="btn-ghost" onClick={onClose}>
              <i className="fa-solid fa-eye" />
              Linger
            </button>
            <button className="btn-primary" onClick={onAdvance}>
              <i className="fa-solid fa-rocket" />
              Catalogue next world
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Boot + hint */

export function Boot({ gone }: { gone: boolean }) {
  return (
    <div className={`boot ${gone ? 'gone' : ''}`}>
      <div className="b-mark">
        <i className="fa-solid fa-satellite" />
      </div>
      <div className="b-title">Alien Weather Observatory</div>
      <div className="b-sub">Calibrating sensors</div>
    </div>
  );
}

export function IntroHint() {
  return (
    <div className="intro-hint">
      <span>
        <i className="fa-solid fa-hand-pointer" /> drag to orbit
      </span>
      <span>
        <i className="fa-solid fa-hand-pointer" /> tap to probe
      </span>
    </div>
  );
}
