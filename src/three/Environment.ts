import * as THREE from 'three';
import { PlanetData } from '../lib/planet';
import { WeatherType } from '../lib/climates';
import { mulberry32 } from '../lib/prng';
import { NEBULA_FRAG, NEBULA_VERT, WEATHER_FRAG, WEATHER_VERT } from './shaders';

type WeatherMode = 'fall' | 'orbit' | 'rise';

interface WeatherParticle {
  theta: number;
  phi: number;
  r: number;
  speed: number;
  size: number;
  life: number; // 0..1 along its travel
  baseR: number;
}

export class Environment {
  readonly root: THREE.Group;
  readonly weather: THREE.Points;

  private readonly planet: PlanetData;
  private readonly mode: WeatherMode;
  private readonly weatherMat: THREE.ShaderMaterial;
  private readonly positions: Float32Array;
  private readonly lives: Float32Array;
  private readonly sizes: Float32Array;
  private readonly colors: Float32Array;
  private readonly particles: WeatherParticle[] = [];
  private readonly rInner: number;
  private readonly rOuter: number;
  private readonly disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  constructor(planet: PlanetData, mobile: boolean) {
    this.planet = planet;
    this.root = new THREE.Group();

    const amp = planet.terrain.amplitude;
    this.rInner = 1 + amp + 0.005;
    this.rOuter = 1 + amp + 0.2;

    this.mode = modeFor(planet.weather.type);

    // --- Nebula backdrop ---
    const nebulaGeo = new THREE.SphereGeometry(60, 32, 24);
    const nebulaMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTop: { value: new THREE.Color(planet.sky.top) },
        uBottom: { value: new THREE.Color(planet.sky.bottom) },
        uNebula: { value: new THREE.Color(planet.sky.nebula) }
      }
    });
    const nebula = new THREE.Mesh(nebulaGeo, nebulaMat);
    nebula.renderOrder = -2;
    this.root.add(nebula);
    this.disposables.push(nebulaGeo, nebulaMat);

    // --- Stars ---
    const starCount = mobile ? 800 : 1700;
    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(starCount * 3);
    const sr = new Float32Array(starCount * 3);
    const rng = mulberry32(planet.noiseSeedE ^ 0xabcdef01);
    for (let i = 0; i < starCount; i++) {
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 38 + rng() * 18;
      sp[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      sp[i * 3 + 1] = r * Math.cos(phi);
      sp[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const tint = 0.7 + rng() * 0.3;
      sr[i * 3] = tint;
      sr[i * 3 + 1] = tint;
      sr[i * 3 + 2] = tint * (0.96 + rng() * 0.08);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(sr, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.1,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.renderOrder = -1;
    this.root.add(stars);
    this.disposables.push(starGeo, starMat);

    // --- Weather particles ---
    const count = mobile ? 700 : 2200;
    this.positions = new Float32Array(count * 3);
    this.lives = new Float32Array(count);
    this.sizes = new Float32Array(count);
    this.colors = new Float32Array(count * 3);
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    wGeo.setAttribute('aLife', new THREE.BufferAttribute(this.lives, 1));
    wGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    wGeo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));

    const baseColor = weatherColor(planet);
    for (let i = 0; i < count; i++) {
      const p = this.spawnParticle(rng, baseColor, i);
      this.particles.push(p);
    }
    this.writeParticle(0, this.particles[0]); // ensure colors set
    for (let i = 0; i < count; i++) this.writeParticle(i, this.particles[i]);

    this.weatherMat = new THREE.ShaderMaterial({
      vertexShader: WEATHER_VERT,
      fragmentShader: WEATHER_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } }
    });
    this.weather = new THREE.Points(wGeo, this.weatherMat);
    this.weather.frustumCulled = false;
    this.disposables.push(wGeo, this.weatherMat);
  }

  private spawnParticle(rng: () => number, baseColor: THREE.Color, i: number): WeatherParticle {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    let r: number;
    let speed: number;
    if (this.mode === 'rise') {
      r = this.rInner + rng() * (this.rOuter - this.rInner) * 0.3;
      speed = 0.05 + rng() * 0.05;
    } else if (this.mode === 'orbit') {
      r = this.rInner + 0.02 + rng() * 0.04;
      speed = 0.15 + rng() * 0.25;
    } else {
      r = this.rOuter - rng() * 0.03;
      speed = 0.08 + rng() * 0.1;
    }
    const size = this.planet.weather.type === 'snow' ? 2.4 + rng() * 2.2 : 1.4 + rng() * 1.6;
    const brightness = this.mode === 'rise' ? 1.4 + rng() * 0.5 : 0.8 + rng() * 0.4;
    this.colors[i * 3] = baseColor.r * brightness;
    this.colors[i * 3 + 1] = baseColor.g * brightness;
    this.colors[i * 3 + 2] = baseColor.b * brightness;
    return { theta, phi, r, speed, size, life: rng(), baseR: r };
  }

  private writeParticle(i: number, p: WeatherParticle): void {
    const st = Math.sin(p.phi);
    const x = p.r * st * Math.cos(p.theta);
    const y = p.r * Math.cos(p.phi);
    const z = p.r * st * Math.sin(p.theta);
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.lives[i] = p.life;
    this.sizes[i] = p.size;
  }

  update(time: number, dt: number, intensity: number): void {
    const geo = this.weather.geometry;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const lifeAttr = geo.attributes.aLife as THREE.BufferAttribute;
    const count = this.particles.length;
    const visible = intensity > 0.02;

    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      if (this.mode === 'orbit') {
        p.theta += p.speed * dt;
        p.life = 0.6 + 0.4 * Math.sin(time * 1.5 + i);
      } else if (this.mode === 'rise') {
        p.r += p.speed * dt;
        p.life = 1 - (p.r - p.baseR) / (this.rOuter - this.rInner);
        if (p.r > this.rOuter || p.life <= 0) {
          const rng = Math.random;
          p.theta = rng() * Math.PI * 2;
          p.phi = Math.acos(2 * rng() - 1);
          p.r = this.rInner;
          p.baseR = this.rInner;
          p.life = 1;
        }
      } else {
        p.r -= p.speed * dt * (0.6 + intensity);
        p.life = (p.r - this.rInner) / (this.rOuter - this.rInner);
        if (p.r < this.rInner || p.life <= 0) {
          const rng = Math.random;
          p.theta = rng() * Math.PI * 2;
          p.phi = Math.acos(2 * rng() - 1);
          p.r = this.rOuter;
          p.baseR = this.rOuter;
          p.life = 1;
        }
      }
      this.writeParticle(i, p);
      // Global fade tied to the weather cycle.
      this.lives[i] = visible ? Math.max(0, Math.min(1, p.life)) * intensity : 0;
    }
    posAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

function modeFor(type: WeatherType): WeatherMode {
  switch (type) {
    case 'dust':
      return 'orbit';
    case 'ash':
      return 'rise';
    default:
      return 'fall';
  }
}

function weatherColor(planet: PlanetData): THREE.Color {
  const p = planet.palette;
  switch (planet.weather.type) {
    case 'snow':
      return new THREE.Color(p.peak);
    case 'dust':
      return new THREE.Color(p.mid);
    case 'ash':
      return new THREE.Color(p.high);
    case 'rain':
    default:
      return new THREE.Color(p.atmo);
  }
}
