import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Environment } from './Environment';
import { PlanetObject } from './PlanetObject';
import { Probe } from './Probe';
import { PlanetData, PlanetSamplers, weatherAt } from '../lib/planet';
import { WeatherType } from '../lib/climates';

export interface WeatherState {
  active: boolean;
  type: WeatherType;
  intensity: number;
}

interface PendingPlanet {
  planet: PlanetData;
  samplers: PlanetSamplers;
}

type TransitionPhase = 'idle' | 'out' | 'in';

export class ObservatoryScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly lightDir = new THREE.Vector3(5, 4, 3).normalize();
  private readonly mobile: boolean;

  private readonly planetGroup: THREE.Group;
  private landersGroup!: THREE.Group;
  private current: PlanetObject | null = null;
  private env: Environment | null = null;
  private planet: PlanetData | null = null;
  private samplers: PlanetSamplers | null = null;

  private readonly probes: Probe[] = [];

  private transition: { phase: TransitionPhase; t: number } = { phase: 'idle', t: 0 };
  private pending: PendingPlanet | null = null;
  private autoRotate = true;
  private running = true;
  private last = 0;
  private elapsed = 0;
  private weather: WeatherState = { active: false, type: 'clear', intensity: 0 };

  private tapHandler: ((localDir: THREE.Vector3) => void) | null = null;
  private pointerDown = false;
  private pointerMoved = false;
  private pointerStart = new THREE.Vector2();
  private pointerStartTime = 0;
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();

  constructor(container: HTMLElement, opts: { mobile: boolean }) {
    this.container = container;
    this.mobile = opts.mobile;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !opts.mobile,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setClearColor(0x070a1a, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.75 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / container.clientHeight,
      0.1,
      220
    );
    this.camera.position.set(0, 0.5, 3.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.7;
    this.controls.maxDistance = 7;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.6;
    this.controls.target.set(0, 0, 0);

    // Lights (used by the probe / lander standard materials).
    const hemi = new THREE.HemisphereLight(0xbcd0ff, 0x2a2440, 0.6);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(5, 4, 3);
    this.scene.add(dir);
    this.scene.add(new THREE.AmbientLight(0x303048, 0.35));

    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    this.bindEvents();
    this.last = performance.now();
    this.loop();
  }

  // --- Public API ----------------------------------------------------------

  setPlanet(planet: PlanetData, samplers: PlanetSamplers): void {
    this.pending = { planet, samplers };
    if (this.current && this.transition.phase === 'idle') {
      this.transition = { phase: 'out', t: 0 };
    } else if (!this.current) {
      this.buildPending();
      this.transition = { phase: 'in', t: 0 };
    }
  }

  launchProbe(localDir: THREE.Vector3 | null, onLanded: (dir: THREE.Vector3) => void): void {
    if (!this.planet || !this.samplers || !this.current || this.transition.phase !== 'idle') return;
    const dir = localDir ? localDir.clone().normalize() : this.pickVisibleDir();
    if (!dir) return;

    const e = this.samplers.elevation(dir);
    const sl = this.planet.terrain.seaLevel;
    const amp = this.planet.terrain.amplitude;
    const targetRadius = e < sl ? this.current.seaRadius : 1 + e * amp;

    const probe = new Probe(this.current.group, this.landersGroup, new THREE.Color(this.planet.palette.atmo));
    probe.launch(dir, targetRadius, onLanded);
    this.probes.push(probe);
  }

  getWeatherState(): WeatherState {
    return this.weather;
  }

  setAutoRotate(on: boolean): void {
    this.autoRotate = on;
  }

  setTapHandler(cb: ((localDir: THREE.Vector3) => void) | null): void {
    this.tapHandler = cb;
  }

  dispose(): void {
    this.running = false;
    this.controls.dispose();
    this.disposeProbes();
    this.clearLanders();
    this.current?.dispose();
    this.env?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
  }

  // --- Internals -----------------------------------------------------------

  private pickVisibleDir(): THREE.Vector3 | null {
    if (!this.planet || !this.current) return null;
    const camDir = this.camera.position.clone().normalize();
    const q = this.current.group.getWorldQuaternion(new THREE.Quaternion());
    for (let i = 0; i < 24; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const local = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
      // Apply the planet's current world rotation to test visibility.
      this.tmpVec.copy(local).applyQuaternion(q);
      if (this.tmpVec.dot(camDir) > 0.18) return local;
    }
    return new THREE.Vector3(0, 0.4, 0.9).normalize();
  }

  private buildPending(): void {
    if (!this.pending) return;
    // Out with the old.
    this.disposeProbes();
    this.clearLanders();
    this.current?.dispose();
    this.current?.group.removeFromParent();
    this.env?.dispose();
    this.env?.root.removeFromParent();

    const { planet, samplers } = this.pending;
    this.planet = planet;
    this.samplers = samplers;

    this.current = new PlanetObject(planet, samplers, this.mobile);
    this.landersGroup = new THREE.Group();
    this.current.group.add(this.landersGroup);
    this.planetGroup.add(this.current.group);
    this.planetGroup.scale.setScalar(0.001);
    this.planetGroup.rotation.y = 0;

    this.env = new Environment(planet, this.mobile);
    this.scene.add(this.env.root);
    this.current.group.add(this.env.weather);

    this.pending = null;
  }

  private updateTransition(dt: number): void {
    if (this.transition.phase === 'out') {
      this.transition.t += dt / 0.45;
      const k = Math.min(1, this.transition.t);
      this.planetGroup.scale.setScalar(1 - k);
      if (k >= 1) {
        this.buildPending();
        this.transition = { phase: 'in', t: 0 };
      }
    } else if (this.transition.phase === 'in') {
      this.transition.t += dt / 0.6;
      const k = Math.min(1, this.transition.t);
      const e = 1 - Math.pow(1 - k, 3);
      this.planetGroup.scale.setScalar(e);
      if (k >= 1) {
        this.planetGroup.scale.setScalar(1);
        this.transition = { phase: 'idle', t: 0 };
      }
    }
  }

  private loop = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const now = performance.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1; // clamp after tab switches
    this.elapsed += dt;

    this.controls.update();
    this.updateTransition(dt);

    if (this.current && this.planet) {
      if (this.autoRotate && this.transition.phase === 'idle') {
        this.planetGroup.rotation.y += this.planet.rotationSpeed * dt;
      }
      const w = weatherAt(this.planet, this.elapsed);
      this.weather = {
        active: w.active,
        type: w.active ? this.planet.weather.type : 'clear',
        intensity: w.intensity
      };
      this.current.update(this.elapsed, dt, this.lightDir, w.intensity);
      this.env?.update(this.elapsed, dt, w.intensity);
    }

    for (let i = this.probes.length - 1; i >= 0; i--) {
      const alive = this.probes[i].update(dt);
      if (!alive) {
        this.probes[i].dispose();
        this.probes.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onVisibility = (): void => {
    if (document.hidden) {
      this.running = false;
    } else if (!this.running) {
      this.running = true;
      this.last = performance.now();
      this.loop();
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDown = true;
    this.pointerMoved = false;
    this.pointerStart.set(e.clientX, e.clientY);
    this.pointerStartTime = performance.now();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.pointerStart.x;
    const dy = e.clientY - this.pointerStart.y;
    if (dx * dx + dy * dy > 64) this.pointerMoved = true;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.pointerMoved) return;
    if (performance.now() - this.pointerStartTime > 350) return;
    if (!this.tapHandler || !this.current || this.transition.phase !== 'idle') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.current.surface, false);
    if (hits.length === 0) return;
    this.tmpVec2.copy(hits[0].point);
    this.current.group.worldToLocal(this.tmpVec2);
    this.tmpVec2.normalize();
    this.tapHandler(this.tmpVec2.clone());
  };

  private disposeProbes(): void {
    for (const p of this.probes) p.dispose();
    this.probes.length = 0;
  }

  private clearLanders(): void {
    if (!this.landersGroup) return;
    for (const child of [...this.landersGroup.children]) {
      const dispose = (child as THREE.Group).userData?.dispose as (() => void) | undefined;
      dispose?.();
      child.removeFromParent();
    }
  }
}
