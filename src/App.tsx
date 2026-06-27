import { useEffect, useMemo, useState } from 'react';
import { useObservatory } from './hooks/useObservatory';
import { Hud } from './components/Hud';
import { ControlDeck } from './components/ControlDeck';
import { Boot, CatalogueModal, IntroHint, MenuModal, ReadingCard, UnlockToast } from './components/Overlays';

export default function App() {
  const o = useObservatory();
  const [collapsed, setCollapsed] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 880 : false));
  const [showBoot, setShowBoot] = useState(true);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    if (!o.booted) return;
    const t1 = window.setTimeout(() => setShowBoot(false), 900);
    setShowHint(true);
    const t2 = window.setTimeout(() => setShowHint(false), 6500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [o.booted]);

  const rootStyle = useMemo(
    () => ({ '--accent': o.planet?.palette.atmo ?? '#8fd9c1' }) as React.CSSProperties,
    [o.planet]
  );

  return (
    <>
      <div className="canvas-container" ref={o.containerRef} />

      <div className={`app-root ${o.booted ? 'booted' : ''}`} style={rootStyle}>
        <Hud
          planet={o.planet}
          worldsCatalogued={o.worldsCatalogued}
          weather={o.weather}
          onOpenMenu={o.openMenu}
        />

        <ControlDeck
          planet={o.planet}
          discoveriesMask={o.discoveriesMask}
          discoveryDefs={o.discoveryDefs}
          readingsCount={o.readingsCount}
          readings={o.readings}
          onLaunch={o.launchProbe}
          onPickReading={o.showReading}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
        />

        {showHint && <IntroHint />}
      </div>

      {o.lastReading && <ReadingCard reading={o.lastReading} onClose={o.dismissReading} />}

      {o.newlyUnlocked && o.planet && (
        <UnlockToast discovery={o.newlyUnlocked} planet={o.planet} onDismiss={o.dismissUnlock} />
      )}

      {o.menuOpen && (
        <MenuModal
          recoveryCode={o.getCurrentRecoveryCode()}
          onEnterCode={o.enterRecoveryCode}
          onClose={o.closeMenu}
          autoRotate={o.autoRotate}
          onToggleAutoRotate={o.toggleAutoRotate}
        />
      )}

      {o.catalogue && o.planet && (
        <CatalogueModal
          catalogue={o.catalogue}
          discoveryDefs={o.discoveryDefs}
          onAdvance={o.advanceWorld}
          onClose={o.closeCatalogue}
        />
      )}

      {showBoot && <Boot gone={o.booted} />}
    </>
  );
}
