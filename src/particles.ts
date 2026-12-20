import * as THREE from 'three';
import type { GravityWellMode } from './types';

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  riseSpeed: number;
}

function createStarSparkleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  // Tight, crisp crystalline bokeh core without hazy washout
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
  halo.addColorStop(0.34, 'rgba(255, 255, 255, 0.28)');
  halo.addColorStop(0.68, 'rgba(255, 255, 255, 0.05)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Razor-sharp 4-point primary diamond flare + delicate 45-degree secondary glint
  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, c * 0.92, c * 0.048, i * (Math.PI * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, c * 0.48, c * 0.028, Math.PI * 0.25 + i * (Math.PI * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const MAX_ACTIVE_PARTICLES = 180;
const MAX_TRAIL_INSTANCES = 240;
const MAX_RIBBON_INSTANCES = 120;

interface TrailParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  stretchZ: number;
  stretchX: number;
}

export class ParticleSystem {
  private readonly group = new THREE.Group();
  private readonly particles: BurstParticle[] = [];
  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly shardGeo = new THREE.OctahedronGeometry(0.22, 0);
  private readonly sparkleGeo = new THREE.OctahedronGeometry(0.085, 0);
  private readonly dropletGeo = new THREE.SphereGeometry(0.14, 12, 12);
  private readonly ringGeo = new THREE.TorusGeometry(0.6, 0.045, 12, 40);
  private readonly ambientPoints: THREE.Points;
  private readonly ambientPositions: Float32Array;
  private readonly ambientCount = 260;

  // Efficient pooled instanced glossy candy trails (2 draw calls total for up to 360 particles)
  private readonly trailMesh: THREE.InstancedMesh;
  private readonly trailPool: TrailParticle[] = [];
  private trailCursor = 0;

  private readonly ribbonMesh: THREE.InstancedMesh;
  private readonly ribbonPool: TrailParticle[] = [];
  private ribbonCursor = 0;

  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    // 1. Glossy candy-droplet instanced trail behind slimes
    const trailGeo = new THREE.SphereGeometry(0.16, 10, 10);
    const trailMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x302048,
      emissiveIntensity: 0.45,
      roughness: 0.04,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      iridescence: 0.9,
      iridescenceIOR: 1.38,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.92,
    });
    this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, MAX_TRAIL_INSTANCES);
    this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trailMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_TRAIL_INSTANCES; i++) {
      this.trailMesh.setMatrixAt(i, zeroMat);
      this.trailMesh.setColorAt(i, white);
      this.trailPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        baseScale: 1,
        stretchZ: 1.4,
        stretchX: 1,
      });
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    this.group.add(this.trailMesh);

    // 2. Sleek iridescent ribbon/streak instanced pool for lane dashes & merged rampage wake
    const ribbonGeo = new THREE.OctahedronGeometry(0.15, 0);
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x503878,
      emissiveIntensity: 0.65,
      roughness: 0.03,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      iridescence: 1.0,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.94,
    });
    this.ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, MAX_RIBBON_INSTANCES);
    this.ribbonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ribbonMesh.frustumCulled = false;

    for (let i = 0; i < MAX_RIBBON_INSTANCES; i++) {
      this.ribbonMesh.setMatrixAt(i, zeroMat);
      this.ribbonMesh.setColorAt(i, white);
      this.ribbonPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
        baseScale: 1,
        stretchZ: 2.2,
        stretchX: 1,
      });
    }
    this.ribbonMesh.instanceMatrix.needsUpdate = true;
    if (this.ribbonMesh.instanceColor) this.ribbonMesh.instanceColor.needsUpdate = true;
    this.group.add(this.ribbonMesh);

    // Floating crystalline prism stardust along the skyway with crisp star-bokeh sprite map
    this.ambientPositions = new Float32Array(this.ambientCount * 3);
    const colors = new Float32Array(this.ambientCount * 3);
    const palette = [
      new THREE.Color(0xff7ce5),
      new THREE.Color(0x64f4ff),
      new THREE.Color(0xfff18a),
      new THREE.Color(0xc58cff),
      new THREE.Color(0x66ffd6),
      new THREE.Color(0xffffff),
    ];

    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 30;
      this.ambientPositions[i * 3 + 1] = 0.5 + Math.random() * 11.5;
      this.ambientPositions[i * 3 + 2] = 10 - Math.random() * 124;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pMat = new THREE.PointsMaterial({
      size: 0.42,
      map: createStarSparkleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(pGeo, pMat);
    scene.add(this.ambientPoints);
  }

  public setQuality(preset: 'ultra' | 'high'): void {
    const isUltra = preset === 'ultra';
    const pMat = this.ambientPoints.material as THREE.PointsMaterial;
    pMat.size = isUltra ? 0.42 : 0.34;
    pMat.opacity = isUltra ? 0.94 : 0.72;
    const tMat = this.trailMesh.material as THREE.MeshPhysicalMaterial;
    tMat.envMapIntensity = isUltra ? 2.0 : 1.2;
    const rMat = this.ribbonMesh.material as THREE.MeshPhysicalMaterial;
    rMat.envMapIntensity = isUltra ? 2.1 : 1.25;
  }

  private trimParticlesIfFull(incoming: number): void {
    while (this.particles.length + incoming > MAX_ACTIVE_PARTICLES && this.particles.length > 0) {
      const oldest = this.particles.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
  }

  private spawnShockwave(
    origin: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife = 0.42,
    riseSpeed = 0.5
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(origin.x, Math.max(0.14, origin.y), origin.z);
    mesh.scale.setScalar(startScale);
    this.group.add(mesh);

    this.shockwaves.push({
      mesh,
      life: 0,
      maxLife,
      startScale,
      endScale,
      riseSpeed,
    });
  }

  private emitTrailInstance(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    baseScale: number,
    stretchZ: number,
    stretchX: number,
    colorHex: number
  ): void {
    const idx = this.trailCursor;
    this.trailCursor = (this.trailCursor + 1) % MAX_TRAIL_INSTANCES;
    const p = this.trailPool[idx];
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.baseScale = baseScale;
    p.stretchZ = stretchZ;
    p.stretchX = stretchX;
    this.tmpColor.setHex(colorHex);
    this.trailMesh.setColorAt(idx, this.tmpColor);
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
  }

  private emitRibbonInstance(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    baseScale: number,
    stretchZ: number,
    stretchX: number,
    colorHex: number
  ): void {
    const idx = this.ribbonCursor;
    this.ribbonCursor = (this.ribbonCursor + 1) % MAX_RIBBON_INSTANCES;
    const p = this.ribbonPool[idx];
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.baseScale = baseScale;
    p.stretchZ = stretchZ;
    p.stretchX = stretchX;
    this.tmpColor.setHex(colorHex);
    this.ribbonMesh.setColorAt(idx, this.tmpColor);
    if (this.ribbonMesh.instanceColor) this.ribbonMesh.instanceColor.needsUpdate = true;
  }

  /** Continuous glossy candy-droplet trail behind moving slimes (instanced, zero GC) */
  public spawnSlimeTrail(
    origin: THREE.Vector3,
    primaryHex: number,
    rimHex: number,
    velX = 0,
    scrollSpeed = 16
  ): void {
    const speedFrac = Math.min(1, Math.abs(velX) / 14);
    const beadCount = speedFrac > 0.35 ? 2 : 1;
    for (let i = 0; i < beadCount; i++) {
      const col = i === 0 ? primaryHex : rimHex;
      const spreadX = (Math.random() - 0.5) * 0.54;
      const y = 0.14 + Math.random() * 0.42;
      const z = origin.z + 0.44 + Math.random() * 0.18;
      const baseScale = 0.65 + Math.random() * 0.55 + speedFrac * 0.25;
      this.emitTrailInstance(
        origin.x + spreadX,
        y,
        z,
        -velX * 0.18 + (Math.random() - 0.5) * 0.7,
        0.35 + Math.random() * 0.65,
        scrollSpeed * 0.52 + Math.random() * 2.4,
        0.34 + Math.random() * 0.16,
        baseScale,
        1.55 + speedFrac * 0.7,
        1.0 + speedFrac * 0.45,
        col
      );
    }

    // Add a sleek glossy ribbon spark when strafing fast
    if (speedFrac > 0.25) {
      this.emitRibbonInstance(
        origin.x + (Math.random() - 0.5) * 0.4,
        0.24 + Math.random() * 0.38,
        origin.z + 0.36,
        -velX * 0.35 + (Math.random() - 0.5) * 0.9,
        0.45 + Math.random() * 0.55,
        scrollSpeed * 0.48 + 1.8,
        0.28 + Math.random() * 0.12,
        0.75 + speedFrac * 0.5,
        1.9,
        1.45,
        rimHex
      );
    }
  }

  /** Extra glossy burst & ribbon streaks when dashing/swiping between lanes */
  public spawnDashBurst(
    origin: THREE.Vector3,
    primaryHex: number,
    rimHex: number,
    dashDirX: number,
    scrollSpeed = 16
  ): void {
    const opp = -Math.sign(dashDirX || 1);
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? rimHex : primaryHex;
      this.emitTrailInstance(
        origin.x + opp * (0.15 + Math.random() * 0.35),
        0.18 + Math.random() * 0.52,
        origin.z + (Math.random() - 0.5) * 0.35,
        opp * (2.6 + Math.random() * 3.8),
        0.7 + Math.random() * 1.4,
        scrollSpeed * 0.44 + (Math.random() - 0.5) * 2.0,
        0.3 + Math.random() * 0.16,
        0.72 + Math.random() * 0.55,
        1.3,
        1.85,
        col
      );
    }
    for (let i = 0; i < 4; i++) {
      const col = i === 0 ? 0xffffff : rimHex;
      this.emitRibbonInstance(
        origin.x + opp * 0.2,
        0.25 + Math.random() * 0.45,
        origin.z + 0.15 + Math.random() * 0.25,
        opp * (3.6 + Math.random() * 3.6),
        0.5 + Math.random() * 1.1,
        scrollSpeed * 0.5 + 1.5,
        0.26 + Math.random() * 0.12,
        0.85 + Math.random() * 0.45,
        1.6,
        2.4,
        col
      );
    }
  }

  public spawnWallShatter(origin: THREE.Vector3, colorHex: number): void {
    this.spawnShockwave(new THREE.Vector3(origin.x, 0.55, origin.z), colorHex, 0.5, 2.8, 0.38, 0.8);

    const count = 24;
    this.trimParticlesIfFull(count);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.1,
        roughness: 0.05,
        metalness: 0.35,
        clearcoat: 1.0,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      const scale = 0.55 + Math.random() * 0.95;
      mesh.scale.setScalar(scale);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.85,
        origin.y + 0.35 + Math.random() * 0.85,
        origin.z + (Math.random() - 0.5) * 0.4
      );
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 3.8 + Math.random() * 7.8;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 4.8 + Math.random() * 6.8,
        vz: -4.2 - Math.random() * 8.0,
        rx: (Math.random() - 0.5) * 15,
        ry: (Math.random() - 0.5) * 15,
        rz: (Math.random() - 0.5) * 15,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.38,
        gravity: 19,
        baseScale: scale,
      });
    }
  }

  public spawnCrystalBurst(origin: THREE.Vector3): void {
    this.spawnShockwave(new THREE.Vector3(origin.x, 0.65, origin.z), 0xffe45e, 0.3, 2.1, 0.36, 1.4);

    const palette = [0xffe45e, 0xffffff, 0xffaa2b, 0x7ef8ff];
    const count = 18;
    this.trimParticlesIfFull(count);
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.65,
        roughness: 0.04,
        metalness: 0.35,
        clearcoat: 1.0,
        envMapIntensity: 1.6,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      const scale = 0.38 + Math.random() * 0.55;
      mesh.scale.setScalar(scale);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.4,
        origin.y + 0.55 + (Math.random() - 0.5) * 0.3,
        origin.z + (Math.random() - 0.5) * 0.3
      );
      this.group.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.4 + Math.random() * 4.4;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.4 + Math.random() * 4.6,
        vz: Math.sin(angle) * spd * 0.6,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.52 + Math.random() * 0.25,
        gravity: 10.5,
        baseScale: scale,
      });
    }
  }

  public spawnGravityPulse(origin: THREE.Vector3, mode: GravityWellMode): void {
    const colorHex = mode === 'pull' ? 0xd938ff : 0x00f5d4;
    if (mode === 'pull') {
      this.spawnShockwave(new THREE.Vector3(0, 0.35, origin.z), colorHex, 5.2, 0.35, 0.48, 0.3);
      this.spawnShockwave(new THREE.Vector3(0, 0.65, origin.z), 0xff4ce8, 4.0, 0.25, 0.42, 0.1);
    } else {
      this.spawnShockwave(new THREE.Vector3(0, 0.35, origin.z), colorHex, 0.4, 5.6, 0.46, 0.35);
      this.spawnShockwave(new THREE.Vector3(0, 0.65, origin.z), 0x62f8ff, 0.3, 4.4, 0.4, 0.15);
    }

    const count = 18;
    this.trimParticlesIfFull(count);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      const scale = 0.4 + Math.random() * 0.45;
      mesh.scale.setScalar(scale);

      const angle = (i / count) * Math.PI * 2;
      const startR = mode === 'pull' ? 3.4 : 0.45;
      mesh.position.set(
        Math.cos(angle) * startR,
        0.35 + Math.random() * 0.7,
        origin.z + Math.sin(angle) * 0.8
      );
      this.group.add(mesh);

      const radialSpeed = mode === 'pull' ? -7.5 : 8.2;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * radialSpeed,
        vy: 1.5 + Math.random() * 2.5,
        vz: Math.sin(angle) * 2.2,
        rx: 8,
        ry: 10,
        rz: 6,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.18,
        gravity: 4.5,
        baseScale: scale,
      });
    }
  }

  public spawnLevelUpBurst(posA: THREE.Vector3, posB: THREE.Vector3): void {
    this.spawnShockwave(new THREE.Vector3(posA.x, 0.35, posA.z), 0xff62d8, 0.4, 3.2, 0.55, 1.8);
    this.spawnShockwave(new THREE.Vector3(posB.x, 0.35, posB.z), 0x3ef0ff, 0.4, 3.2, 0.55, 1.8);
    this.spawnShockwave(new THREE.Vector3(0, 0.55, 0), 0xffe45e, 0.8, 5.8, 0.65, 2.2);

    const rainbow = [0xff4fc8, 0xffe45e, 0x3ef0ff, 0x62ffb8, 0xc86bff, 0xffffff];
    this.trimParticlesIfFull(28);
    for (const origin of [posA, posB]) {
      for (let i = 0; i < 14; i++) {
        const col = rainbow[i % rainbow.length];
        const mat = new THREE.MeshPhysicalMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.5,
          roughness: 0.06,
          clearcoat: 1.0,
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(this.shardGeo, mat);
        const scale = 0.45 + Math.random() * 0.65;
        mesh.scale.setScalar(scale);
        mesh.position.set(origin.x, origin.y + 0.6, origin.z);
        this.group.add(mesh);

        const angle = (i / 14) * Math.PI * 2;
        const spd = 2.8 + Math.random() * 5.2;
        this.particles.push({
          mesh,
          vx: Math.cos(angle) * spd,
          vy: 5.2 + Math.random() * 5.5,
          vz: Math.sin(angle) * spd * 0.7 - 1.5,
          rx: (Math.random() - 0.5) * 14,
          ry: (Math.random() - 0.5) * 14,
          rz: (Math.random() - 0.5) * 14,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.35,
          gravity: 11.5,
          baseScale: scale,
        });
      }
    }
  }

  public spawnJellyBurst(origin: THREE.Vector3, colorHex: number, count = 16): void {
    this.trimParticlesIfFull(count);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.6,
        roughness: 0.04,
        clearcoat: 1.0,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.dropletGeo, mat);
      const scale = 0.55 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.5,
        origin.y + 0.35 + Math.random() * 0.45,
        origin.z + (Math.random() - 0.5) * 0.4
      );
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.6;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 5.2,
        vz: (Math.random() - 0.5) * 4.5,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.35,
        gravity: 15,
        baseScale: scale,
      });
    }
  }

  public spawnMergeTrail(
    origin: THREE.Vector3,
    themeAColorHex = 0xff52c8,
    themeBColorHex = 0x3ef0ff,
    scrollSpeed = 22
  ): void {
    const colors = [themeAColorHex, themeBColorHex, 0xffe45e, 0x80ffcb, 0xffffff, 0xd870ff];
    for (let k = 0; k < 3; k++) {
      const col = colors[Math.floor(Math.random() * colors.length)];
      this.emitTrailInstance(
        origin.x + (Math.random() - 0.5) * 2.4,
        0.16 + Math.random() * 0.78,
        origin.z + 1.25 + Math.random() * 0.32,
        (Math.random() - 0.5) * 2.4,
        0.5 + Math.random() * 1.2,
        scrollSpeed * 0.58 + Math.random() * 3.5,
        0.42 + Math.random() * 0.16,
        0.78 + Math.random() * 0.52,
        2.1,
        1.1,
        col
      );
    }
    for (let k = 0; k < 2; k++) {
      const col = k === 0 ? themeAColorHex : themeBColorHex;
      this.emitRibbonInstance(
        origin.x + (k === 0 ? -1.05 : 1.05) + (Math.random() - 0.5) * 0.55,
        0.22 + Math.random() * 0.72,
        origin.z + 1.32,
        (Math.random() - 0.5) * 1.8,
        0.45 + Math.random() * 1.0,
        scrollSpeed * 0.64 + Math.random() * 2.5,
        0.38 + Math.random() * 0.14,
        0.92 + Math.random() * 0.45,
        2.5,
        1.2,
        col
      );
    }
  }

  private updateInstancedPool(
    pool: TrailParticle[],
    mesh: THREE.InstancedMesh,
    dt: number,
    gravity: number,
    spinRate: number
  ): void {
    let dirty = false;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummyObj.position.set(0, -100, 0);
        this.dummyObj.scale.set(0, 0, 0);
        this.dummyObj.updateMatrix();
        mesh.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }

      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.3;
      }

      const lifeFrac = 1 - p.life / p.maxLife;
      const eased = lifeFrac * lifeFrac;
      const s = Math.max(0.01, p.baseScale * (0.25 + 0.75 * eased));

      this.dummyObj.position.set(p.x, p.y, p.z);
      this.dummyObj.rotation.set(
        p.life * spinRate,
        Math.atan2(p.vx, Math.max(0.5, p.vz)) * 0.45,
        p.life * spinRate * 0.7
      );
      this.dummyObj.scale.set(s * p.stretchX, s * 0.85, s * p.stretchZ);
      this.dummyObj.updateMatrix();
      mesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public update(dt: number, scrollSpeed: number): void {
    // Scroll ambient floating prism stardust
    const posAttr = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.ambientCount; i++) {
      let z = this.ambientPositions[i * 3 + 2] + scrollSpeed * dt * 0.68;
      if (z > 14) {
        z -= 126;
        this.ambientPositions[i * 3] = (Math.random() - 0.5) * 30;
        this.ambientPositions[i * 3 + 1] = 0.5 + Math.random() * 11.5;
      }
      this.ambientPositions[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;

    // Update instanced glossy trail droplets & dash ribbons
    this.updateInstancedPool(this.trailPool, this.trailMesh, dt, 2.2, 4.5);
    this.updateInstancedPool(this.ribbonPool, this.ribbonMesh, dt, 1.4, 9.0);

    // Update burst & trail particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.35;
      }
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;

      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * t));
      const mat = p.mesh.material as THREE.Material & { opacity?: number };
      if (typeof mat.opacity === 'number') {
        mat.opacity = t;
      }
    }

    // Update shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.group.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const u = sw.life / sw.maxLife;
      const eased = 1 - (1 - u) * (1 - u);
      const s = THREE.MathUtils.lerp(sw.startScale, sw.endScale, eased);
      sw.mesh.scale.setScalar(Math.max(0.05, s));
      sw.mesh.position.y += sw.riseSpeed * dt;
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.92;
    }
  }

  public clearBursts(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;

    for (const sw of this.shockwaves) {
      this.group.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves.length = 0;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.trailPool.length; i++) {
      this.trailPool[i].active = false;
      this.trailMesh.setMatrixAt(i, zeroMat);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.ribbonPool.length; i++) {
      this.ribbonPool[i].active = false;
      this.ribbonMesh.setMatrixAt(i, zeroMat);
    }
    this.ribbonMesh.instanceMatrix.needsUpdate = true;
  }
}
