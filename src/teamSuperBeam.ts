import * as THREE from 'three';

const BEAM_LENGTH = 96;
const RING_COUNT = 18;

interface BeamStream {
  root: THREE.Group;
  coreMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  muzzleFlare: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  flareMat: THREE.MeshBasicMaterial;
}

/**
 * Reusable 3D Rainbow-Prism Synchronized Beam Smash rig.
 * Pre-allocated at startup and toggled via root.visible (no mid-run shader recompiles or lights).
 */
export class TeamSuperBeamRig {
  public readonly root = new THREE.Group();
  private readonly streamA: BeamStream;
  private readonly streamB: BeamStream;
  private readonly megaCore: THREE.Mesh;
  private readonly megaSheath: THREE.Mesh;
  private readonly megaCoreMat: THREE.MeshBasicMaterial;
  private readonly megaSheathMat: THREE.MeshBasicMaterial;
  private readonly rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }> = [];
  private readonly bridgeArc: THREE.Mesh;
  private readonly bridgeMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.root.visible = false;
    scene.add(this.root);

    this.streamA = this.createBeamStream(0.66, 1.44);
    this.streamB = this.createBeamStream(0.66, 1.44);
    this.root.add(this.streamA.root);
    this.root.add(this.streamB.root);

    // Wide central rainbow convergence wave spanning both lanes with extended 96-unit reach
    const megaCoreGeo = new THREE.CylinderGeometry(1.58, 1.88, BEAM_LENGTH, 18, 1, true);
    megaCoreGeo.rotateX(Math.PI * 0.5);
    this.megaCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.megaCore = new THREE.Mesh(megaCoreGeo, this.megaCoreMat);
    this.megaCore.position.set(0, 0.98, -BEAM_LENGTH * 0.5 - 0.5);
    this.megaCore.scale.set(3.05, 0.9, 1);
    this.root.add(this.megaCore);

    const megaSheathGeo = new THREE.CylinderGeometry(2.35, 2.75, BEAM_LENGTH, 18, 1, true);
    megaSheathGeo.rotateX(Math.PI * 0.5);
    this.megaSheathMat = new THREE.MeshBasicMaterial({
      color: 0xff4dc4,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.megaSheath = new THREE.Mesh(megaSheathGeo, this.megaSheathMat);
    this.megaSheath.position.set(0, 0.98, -BEAM_LENGTH * 0.5 - 0.5);
    this.megaSheath.scale.set(3.25, 0.96, 1);
    this.root.add(this.megaSheath);

    // Energy sync bridge linking Slime A & Slime B
    const bridgeGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.0, 12, 1, true);
    bridgeGeo.rotateZ(Math.PI * 0.5);
    this.bridgeMat = new THREE.MeshBasicMaterial({
      color: 0xffe86e,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bridgeArc = new THREE.Mesh(bridgeGeo, this.bridgeMat);
    this.root.add(this.bridgeArc);

    // Wider rushing prismatic shockwave rings racing forward along -Z
    const ringGeo = new THREE.TorusGeometry(3.25, 0.16, 10, 32);
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.scale.set(1.85, 0.62, 1);
      this.root.add(mesh);
      this.rings.push({ mesh, mat, offset: i / RING_COUNT });
    }
  }

  private createBeamStream(coreR: number, outerR: number): BeamStream {
    const root = new THREE.Group();

    const coreGeo = new THREE.CylinderGeometry(coreR, coreR * 1.18, BEAM_LENGTH, 14, 1, true);
    coreGeo.rotateX(Math.PI * 0.5);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0, -BEAM_LENGTH * 0.5);
    root.add(coreMesh);

    const outerGeo = new THREE.CylinderGeometry(outerR, outerR * 1.28, BEAM_LENGTH, 16, 1, true);
    outerGeo.rotateX(Math.PI * 0.5);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x3ef0ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.set(0, 0, -BEAM_LENGTH * 0.5);
    root.add(outerMesh);

    const flareGeo = new THREE.OctahedronGeometry(1.05, 1);
    const flareMat = new THREE.MeshBasicMaterial({
      color: 0xfff6b0,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const muzzleFlare = new THREE.Mesh(flareGeo, flareMat);
    root.add(muzzleFlare);

    return { root, coreMesh, outerMesh, muzzleFlare, coreMat, outerMat, flareMat };
  }

  public setActive(active: boolean): void {
    this.root.visible = active;
  }

  public update(
    elapsed: number,
    timeLeft: number,
    duration: number,
    slimeAX: number,
    slimeAZ: number,
    slimeBX: number,
    slimeBZ: number,
    merged: boolean
  ): void {
    if (!this.root.visible) return;

    const progress = 1 - Math.max(0, Math.min(1, timeLeft / Math.max(0.1, duration)));
    // Explosive ramp-in surge (first 0.18s) and crisp ramp-out (last 0.30s)
    const fadeIn = Math.min(1, progress / 0.06);
    const fadeOut = Math.min(1, timeLeft / 0.3);
    const env = Math.max(0.05, Math.min(fadeIn, fadeOut));
    const initialSurge = progress < 0.14 ? 1 + (1 - progress / 0.14) * 0.36 : 1;
    const pulse = (1 + Math.sin(elapsed * 46) * 0.15) * initialSurge;

    const ax = merged ? -1.4 : slimeAX;
    const az = merged ? -0.4 : slimeAZ - 0.35;
    const bx = merged ? 1.4 : slimeBX;
    const bz = merged ? -0.4 : slimeBZ - 0.35;

    this.streamA.root.position.set(ax, 0.82, az);
    this.streamB.root.position.set(bx, 0.82, bz);

    // Rainbow prism hue cycling with rich saturated dual-lane contrast
    const hueA = (elapsed * 1.45) % 1;
    const hueB = (elapsed * 1.45 + 0.45) % 1;
    const hueCenter = (elapsed * 1.95 + 0.22) % 1;

    this.streamA.outerMat.color.setHSL(hueA, 1.0, 0.54);
    this.streamA.outerMat.opacity = 0.48 * env;
    this.streamA.coreMat.color.setHSL((hueA + 0.08) % 1, 0.85, 0.8);
    this.streamA.coreMat.opacity = 0.72 * env;
    this.streamA.flareMat.color.setHSL((hueA + 0.12) % 1, 1.0, 0.7);
    this.streamA.flareMat.opacity = 0.72 * env;
    this.streamA.coreMesh.scale.set(pulse * 0.88 * env, pulse * 0.88 * env, 1);
    this.streamA.outerMesh.scale.set(pulse * 1.12 * env, pulse * 1.12 * env, 1);
    this.streamA.muzzleFlare.scale.setScalar((0.82 + Math.sin(elapsed * 38) * 0.2) * env * initialSurge);
    this.streamA.muzzleFlare.rotation.y = elapsed * 9;
    this.streamA.muzzleFlare.rotation.z = elapsed * 6.5;

    this.streamB.outerMat.color.setHSL(hueB, 1.0, 0.54);
    this.streamB.outerMat.opacity = 0.48 * env;
    this.streamB.coreMat.color.setHSL((hueB + 0.08) % 1, 0.85, 0.8);
    this.streamB.coreMat.opacity = 0.72 * env;
    this.streamB.flareMat.color.setHSL((hueB + 0.12) % 1, 1.0, 0.7);
    this.streamB.flareMat.opacity = 0.72 * env;
    this.streamB.coreMesh.scale.set(pulse * 0.88 * env, pulse * 0.88 * env, 1);
    this.streamB.outerMesh.scale.set(pulse * 1.12 * env, pulse * 1.12 * env, 1);
    this.streamB.muzzleFlare.scale.setScalar((0.82 + Math.cos(elapsed * 38) * 0.2) * env * initialSurge);
    this.streamB.muzzleFlare.rotation.y = -elapsed * 9;
    this.streamB.muzzleFlare.rotation.z = -elapsed * 6.5;

    // Unified rainbow convergence wave across both lanes
    this.megaCoreMat.color.setHSL((hueCenter + 0.15) % 1, 0.95, 0.64);
    this.megaCoreMat.opacity = 0.18 * env;
    this.megaSheathMat.color.setHSL(hueCenter, 1.0, 0.54);
    this.megaSheathMat.opacity = 0.27 * env;
    this.megaCore.scale.set(2.55 * pulse * env, 0.68 * pulse * env, 1);
    this.megaSheath.scale.set(2.85 * pulse * env, 0.82 * pulse * env, 1);
    this.megaSheath.rotation.z = elapsed * 5.8;

    // Sync bridge between Slime A & Slime B
    const spanX = Math.max(0.5, Math.abs(bx - ax));
    this.bridgeArc.position.set((ax + bx) * 0.5, 0.82, (az + bz) * 0.5);
    this.bridgeArc.scale.set(spanX, (0.8 + Math.sin(elapsed * 52) * 0.24) * env * initialSurge, env);
    this.bridgeMat.color.setHSL((hueCenter + 0.33) % 1, 1.0, 0.66);
    this.bridgeMat.opacity = 0.72 * env;

    // Rush wide rainbow shockwave rings forward along -Z
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const t = (elapsed * 2.55 + r.offset) % 1;
      const z = -1.0 - t * (BEAM_LENGTH - 3);
      r.mesh.position.set(0, 0.92, z);
      const expand = (1.02 + t * 0.68) * env * initialSurge;
      r.mesh.scale.set(1.68 * expand, 0.56 * expand, 1);
      r.mesh.rotation.z = elapsed * 4.2 + i * 0.55;
      r.mat.color.setHSL((hueCenter + r.offset) % 1, 1.0, 0.58);
      r.mat.opacity = Math.sin(t * Math.PI) * 0.66 * env;
    }
  }
}
