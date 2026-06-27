import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PlanetData, PlanetSamplers } from '../lib/planet';
import {
  AURORA_FRAG,
  AURORA_VERT,
  ATMO_FRAG,
  ATMO_VERT,
  CLOUD_FRAG,
  CLOUD_VERT,
  PLANET_FRAG,
  PLANET_VERT
} from './shaders';

const TMP_DIR = new THREE.Vector3();

export class PlanetObject {
  readonly group: THREE.Group;
  readonly surface: THREE.Mesh;
  readonly radius = 1.0;

  private readonly planet: PlanetData;
  readonly seaRadius: number;
  private readonly planetMat: THREE.ShaderMaterial;
  private readonly atmoMat: THREE.ShaderMaterial;
  private readonly cloudMat: THREE.ShaderMaterial;
  private readonly auroraMat: THREE.ShaderMaterial | null;
  private readonly disposables: THREE.BufferGeometry[] = [];

  constructor(planet: PlanetData, samplers: PlanetSamplers, mobile: boolean) {
    this.planet = planet;
    const detail = mobile ? 5 : 6;
    const amp = planet.terrain.amplitude;
    this.seaRadius = 1 + planet.terrain.seaLevel * amp;

    this.group = new THREE.Group();
    this.group.rotation.z = planet.axialTilt;

    // --- Surface ---
    // IcosahedronGeometry is non-indexed; weld shared vertices first so we get
    // smooth normals and only sample the noise field once per unique vertex.
    const raw = new THREE.IcosahedronGeometry(1, detail);
    const geo = mergeVertices(raw);
    raw.dispose();
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const elevArr = new Float32Array(count);
    const moistArr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      TMP_DIR.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const e = samplers.elevation(TMP_DIR);
      const m = samplers.moisture(TMP_DIR);
      elevArr[i] = e;
      moistArr[i] = m;
      const r = e < planet.terrain.seaLevel ? this.seaRadius : 1 + e * amp;
      pos.setXYZ(i, TMP_DIR.x * r, TMP_DIR.y * r, TMP_DIR.z * r);
    }
    geo.setAttribute('aElevation', new THREE.BufferAttribute(elevArr, 1));
    geo.setAttribute('aMoisture', new THREE.BufferAttribute(moistArr, 1));
    geo.computeVertexNormals();
    const slopeArr = new Float32Array(count);
    const nrm = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      TMP_DIR.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
      const slope = 1 - Math.max(-1, Math.min(1, nx * TMP_DIR.x + ny * TMP_DIR.y + nz * TMP_DIR.z));
      slopeArr[i] = slope;
    }
    geo.setAttribute('aSlope', new THREE.BufferAttribute(slopeArr, 1));
    this.disposables.push(geo);

    const p = planet.palette;
    this.planetMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      uniforms: {
        uColDeep: { value: new THREE.Color(p.deep) },
        uColOcean: { value: new THREE.Color(p.ocean) },
        uColLow: { value: new THREE.Color(p.low) },
        uColMid: { value: new THREE.Color(p.mid) },
        uColHigh: { value: new THREE.Color(p.high) },
        uColPeak: { value: new THREE.Color(p.peak) },
        uColCliff: { value: new THREE.Color(p.cliff) },
        uAtmoColor: { value: new THREE.Color(p.atmo) },
        uSeaLevel: { value: planet.terrain.seaLevel },
        uLightDirW: { value: new THREE.Vector3(1, 0.6, 0.4) },
        uAmbient: { value: new THREE.Color(0x6a6a86) },
        uHueShift: { value: planet.hueShift },
        uTime: { value: 0 }
      }
    });
    const surface = new THREE.Mesh(geo, this.planetMat);
    surface.renderOrder = 0;
    this.surface = surface;
    this.group.add(surface);

    // --- Clouds ---
    const cloudRadius = 1 + amp + 0.025;
    const cloudGeo = new THREE.SphereGeometry(cloudRadius, 64, 48);
    this.disposables.push(cloudGeo);
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color(p.peak).lerp(new THREE.Color(p.atmo), 0.35) },
        uCoverage: { value: 0.46 },
        uOpacity: { value: 0.55 },
        uTime: { value: 0 },
        uLightDirW: { value: new THREE.Vector3(1, 0.6, 0.4) }
      }
    });
    const clouds = new THREE.Mesh(cloudGeo, this.cloudMat);
    clouds.renderOrder = 1;
    this.group.add(clouds);

    // --- Aurora (only for some climates) ---
    if (planet.weather.hasAurora) {
      const auroraGeo = new THREE.SphereGeometry(1 + amp + 0.18, 64, 48);
      this.disposables.push(auroraGeo);
      const colorA = new THREE.Color(p.atmo);
      const colorB = new THREE.Color(p.high).lerp(new THREE.Color(p.peak), 0.4);
      this.auroraMat = new THREE.ShaderMaterial({
        vertexShader: AURORA_VERT,
        fragmentShader: AURORA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: {
          uColorA: { value: colorA },
          uColorB: { value: colorB },
          uTime: { value: 0 },
          uIntensity: { value: 0.9 }
        }
      });
      const aurora = new THREE.Mesh(auroraGeo, this.auroraMat);
      aurora.renderOrder = 2;
      this.group.add(aurora);
    } else {
      this.auroraMat = null;
    }

    // --- Atmospheric halo ---
    const atmoGeo = new THREE.SphereGeometry(1 + amp + 0.14, 64, 48);
    this.disposables.push(atmoGeo);
    this.atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uAtmoColor: { value: new THREE.Color(p.atmo) },
        uIntensity: { value: planet.atmosphereIntensity }
      }
    });
    const atmo = new THREE.Mesh(atmoGeo, this.atmoMat);
    atmo.renderOrder = 3;
    this.group.add(atmo);
  }

  update(time: number, _dt: number, lightDirW: THREE.Vector3, weatherIntensity: number): void {
    this.planetMat.uniforms.uTime.value = time;
    this.planetMat.uniforms.uLightDirW.value.copy(lightDirW);
    this.cloudMat.uniforms.uTime.value = time;
    this.cloudMat.uniforms.uLightDirW.value.copy(lightDirW);
    const w = weatherIntensity;
    this.cloudMat.uniforms.uCoverage.value = 0.42 + w * 0.14;
    this.cloudMat.uniforms.uOpacity.value = 0.42 + w * 0.3;
    if (this.auroraMat) this.auroraMat.uniforms.uTime.value = time;
  }

  dispose(): void {
    this.planetMat.dispose();
    this.atmoMat.dispose();
    this.cloudMat.dispose();
    this.auroraMat?.dispose();
    for (const g of this.disposables) g.dispose();
  }
}
