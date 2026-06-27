import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * A single weather probe flight: arcs from orbit down to a surface point,
 * emits a pulse ring on impact, and leaves a small lander beacon behind.
 */
export class Probe {
  private readonly flyGroup: THREE.Group;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly landerGroup: THREE.Group;
  private readonly landersGroup: THREE.Group;

  private state: 'flight' | 'ring' | 'done' = 'flight';
  private t = 0;
  private readonly duration = 1.5;
  private ringT = 0;
  private readonly ringDuration = 0.9;

  private readonly start = new THREE.Vector3();
  private readonly ctrl = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private onLanded?: (dir: THREE.Vector3) => void;
  private disposed = false;

  constructor(parent: THREE.Group, landersGroup: THREE.Group, atmoColor: THREE.Color) {
    this.flyGroup = buildProbeModel(atmoColor);
    this.landersGroup = landersGroup;
    this.landerGroup = buildLanderModel(atmoColor);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: atmoColor.clone(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.03, 40), this.ringMat);
    this.ring.visible = false;

    parent.add(this.flyGroup);
    parent.add(this.ring);
  }

  launch(localDir: THREE.Vector3, targetRadius: number, onLanded: (dir: THREE.Vector3) => void): void {
    this.dir.copy(localDir).normalize();
    this.end.copy(this.dir).multiplyScalar(targetRadius);
    this.start.copy(this.dir).multiplyScalar(2.5);

    // A perpendicular offset gives the probe a gentle, readable arc.
    const perp = new THREE.Vector3().crossVectors(this.dir, UP);
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
    perp.normalize().multiplyScalar(0.28 * targetRadius);
    this.ctrl.copy(this.dir).multiplyScalar(1.5).add(perp);

    this.onLanded = onLanded;
    this.flyGroup.visible = true;
    this.flyGroup.position.copy(this.start);
    this.orient(this.dir.clone().negate());
  }

  update(dt: number): boolean {
    if (this.state === 'flight') {
      this.t += dt / this.duration;
      const tt = Math.min(1, this.t);
      const e = easeInOut(tt);
      // Quadratic bezier.
      this.tmp.copy(this.start).multiplyScalar((1 - e) * (1 - e));
      this.tmp.addScaledVector(this.ctrl, 2 * (1 - e) * e);
      this.tmp.addScaledVector(this.end, e * e);
      this.flyGroup.position.copy(this.tmp);

      // Tangent for orientation.
      this.tangent.copy(this.start).multiplyScalar(-2 * (1 - e));
      this.tangent.addScaledVector(this.ctrl, 2 * (1 - 2 * e));
      this.tangent.addScaledVector(this.end, 2 * e);
      if (this.tangent.lengthSq() > 1e-8) this.orient(this.tangent.normalize());

      if (this.t >= 1) {
        this.state = 'ring';
        this.flyGroup.visible = false;
        // Drop the lander beacon.
        this.landerGroup.position.copy(this.end);
        this.orientObject(this.landerGroup, this.dir);
        this.landersGroup.add(this.landerGroup);
        // Fire the pulse ring. The ring lives in the XY plane (normal +Z), so
        // align its +Z axis to the surface normal so it faces outward.
        this.ring.visible = true;
        this.ring.position.copy(this.end).addScaledVector(this.dir, 0.002);
        this.ring.quaternion.setFromUnitVectors(Z_AXIS, this.dir);
        this.ring.scale.setScalar(1);
        this.ringMat.opacity = 0.9;
        this.onLanded?.(this.dir);
      }
    } else if (this.state === 'ring') {
      this.ringT += dt / this.ringDuration;
      const k = Math.min(1, this.ringT);
      this.ring.scale.setScalar(1 + k * 7);
      this.ringMat.opacity = 0.9 * (1 - k);
      if (this.ringT >= 1) {
        this.state = 'done';
        this.ring.visible = false;
      }
    }
    return this.state !== 'done';
  }

  private orient(tangent: THREE.Vector3): void {
    this.orientObject(this.flyGroup, tangent);
  }

  private orientObject(obj: THREE.Object3D, up: THREE.Vector3): void {
    obj.quaternion.setFromUnitVectors(UP, up.normalize());
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.flyGroup.removeFromParent();
    this.ring.removeFromParent();
    disposeGroup(this.flyGroup);
    (this.ring.geometry as THREE.BufferGeometry).dispose();
    this.ringMat.dispose();
    // Lander stays behind in landersGroup; disposed with that group on planet change.
  }

  get isDone(): boolean {
    return this.state === 'done';
  }
}

function buildProbeModel(atmoColor: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf5,
    metalness: 0.55,
    roughness: 0.35
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x8b93a7, metalness: 0.6, roughness: 0.4 });
  const tipMat = new THREE.MeshStandardMaterial({
    color: atmoColor.clone(),
    emissive: atmoColor.clone(),
    emissiveIntensity: 1.6,
    metalness: 0.2,
    roughness: 0.3
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 14), bodyMat);
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.02, 14), darkMat);
  nose.position.y = 0.03;
  g.add(nose);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 10), tipMat);
  tip.position.y = 0.042;
  g.add(tip);

  const finGeo = new THREE.BoxGeometry(0.002, 0.016, 0.008);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(finGeo, darkMat);
    const a = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.013, -0.012, Math.sin(a) * 0.013);
    fin.rotation.y = a;
    g.add(fin);
  }
  g.userData.dispose = () => {
    bodyMat.dispose();
    darkMat.dispose();
    tipMat.dispose();
    finGeo.dispose();
    body.geometry.dispose();
    nose.geometry.dispose();
    tip.geometry.dispose();
  };
  return g;
}

function buildLanderModel(atmoColor: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xcfd6e6, metalness: 0.5, roughness: 0.45 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: atmoColor.clone(),
    emissive: atmoColor.clone(),
    emissiveIntensity: 1.8
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.01, 12), mat);
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.014, 6), mat);
  post.position.y = 0.012;
  g.add(post);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), beaconMat);
  beacon.position.y = 0.02;
  g.add(beacon);
  g.userData.dispose = () => {
    mat.dispose();
    beaconMat.dispose();
    base.geometry.dispose();
    post.geometry.dispose();
    beacon.geometry.dispose();
  };
  return g;
}

function disposeGroup(g: THREE.Group): void {
  const dispose = g.userData.dispose as (() => void) | undefined;
  dispose?.();
}
