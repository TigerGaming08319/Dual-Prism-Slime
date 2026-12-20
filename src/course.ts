import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getCoopStageDef, type CoopStageId } from './coopStages';
import type { JellyThemeDef } from './customization';
import { getLevelConfig, type RealmPalette } from './levels';
import type { GravityWellMode, PrismPowerupKind } from './types';

export const LANE_A_CENTER = -2.45;
export const LANE_B_CENTER = 2.45;
export const SUB_LANE_STEP = 1.12;
export const TRACK_WIDTH = 3.72;

export function getSubLaneWorldX(lane: 'A' | 'B', subLane: number): number {
  const center = lane === 'A' ? LANE_A_CENTER : LANE_B_CENTER;
  return center + subLane * SUB_LANE_STEP;
}

export interface ObstacleWall {
  id: number;
  lane: 'A' | 'B';
  subLane: number; // -1, 0, +1
  z: number;
  mesh: THREE.Object3D;
  smashed: boolean;
  colorHex: number;
}

export interface StickyTile {
  id: number;
  lane: 'A' | 'B';
  subLane: number;
  z: number;
  mesh: THREE.Group;
  triggered: boolean;
}

export interface ScoreCrystal {
  id: number;
  lane: 'A' | 'B';
  subLane: number;
  z: number;
  mesh: THREE.Group;
  gemMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  phase: number;
  collected: boolean;
}

export interface PrismPowerup {
  id: number;
  kind: PrismPowerupKind;
  lane: 'A' | 'B';
  subLane: number;
  z: number;
  mesh: THREE.Group;
  coreMesh: THREE.Object3D;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  phase: number;
  collected: boolean;
}

export interface GravityWell {
  id: number;
  mode: GravityWellMode; // 'pull' (violet/magenta inward) | 'push' (cyan/teal outward)
  z: number;
  mesh: THREE.Group;
  rings: THREE.Mesh[];
  coreMesh: THREE.Mesh;
  pulsed: boolean;
  phase: number;
}

export type MovingBarrierKind = 'sliding' | 'rotating';

export interface MovingBarrier {
  id: number;
  kind: MovingBarrierKind;
  lane: 'A' | 'B' | 'both';
  z: number;
  centerX: number;
  currentX: number;
  amplitude: number; // Horizontal drift half-span for sliding
  speed: number; // Oscillation rad/s for sliding, or angular rad/s for rotating
  phase: number;
  angle: number; // Current Y rotation for rotating
  halfWidth: number; // Half-width of sliding gate OR blade arm length for rotating
  halfDepth: number; // Collision half-thickness
  mesh: THREE.Group;
  movingPart: THREE.Object3D;
  coreMesh: THREE.Mesh;
  smashed: boolean;
  colorHex: number;
}

export interface WaveRecord {
  z: number;
  isDualGapPass: boolean;
  scored: boolean;
}

export class CourseManager {
  public readonly walls: ObstacleWall[] = [];
  public readonly movingBarriers: MovingBarrier[] = [];
  public readonly stickyTiles: StickyTile[] = [];
  public readonly crystals: ScoreCrystal[] = [];
  public readonly powerups: PrismPowerup[] = [];
  public readonly gravityWells: GravityWell[] = [];
  public readonly waves: WaveRecord[] = [];

  private readonly scene: THREE.Scene;
  private readonly obstacleGroup = new THREE.Group();
  private readonly decorGroup = new THREE.Group();
  private readonly trackTextures: THREE.Texture[] = [];
  private readonly wallTextures: THREE.Texture[] = [];
  private readonly sideCrystals: THREE.Object3D[] = [];
  private readonly centerChevrons: THREE.Object3D[] = [];
  private readonly prismArches: THREE.Group[] = [];

  private laneMatA!: THREE.MeshPhysicalMaterial;
  private laneMatB!: THREE.MeshPhysicalMaterial;
  private railMatA: THREE.MeshStandardMaterial | null = null;
  private railMatB: THREE.MeshStandardMaterial | null = null;
  private guideMatA: THREE.MeshBasicMaterial | null = null;
  private guideMatB: THREE.MeshBasicMaterial | null = null;
  private wallTemplate: THREE.BufferGeometry | null = null;
  private crystalTemplate: THREE.BufferGeometry | null = null;
  private wallMatA!: THREE.MeshPhysicalMaterial;
  private wallMatB!: THREE.MeshPhysicalMaterial;

  // Shared geometries & materials for collectibles, prism powerups, and gravity wells
  private readonly scoreGemGeo = new THREE.OctahedronGeometry(0.34, 0);
  private readonly scoreHaloGeo = new THREE.TorusGeometry(0.46, 0.032, 10, 28);
  private readonly scoreGemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe85c,
    emissive: 0xffa818,
    emissiveIntensity: 1.35,
    roughness: 0.03,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    iridescence: 1.0,
    envMapIntensity: 1.8,
  });
  private readonly scoreHaloMat = new THREE.MeshStandardMaterial({
    color: 0xfff8b8,
    emissive: 0xffd24d,
    emissiveIntensity: 1.65,
    roughness: 0.08,
    transparent: true,
    opacity: 0.9,
  });

  // Larger distinct collectible Prism Powerup geometries & materials
  private readonly powerupCoreGeo = new THREE.OctahedronGeometry(0.62, 0);
  private readonly powerupMiniGeo = new THREE.OctahedronGeometry(0.28, 0);
  private readonly powerupRingGeo = new THREE.TorusGeometry(0.86, 0.06, 12, 36);
  private readonly powerupGroundHaloGeo = new THREE.TorusGeometry(0.68, 0.065, 10, 32);
  private readonly powerupBeaconGeo = new THREE.CylinderGeometry(0.64, 0.42, 4.8, 16, 1, true);
  private readonly invulnCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff8b8,
    emissive: 0xffd028,
    emissiveIntensity: 2.0,
    roughness: 0.02,
    metalness: 0.45,
    clearcoat: 1.0,
    iridescence: 1.0,
    envMapIntensity: 2.2,
  });
  private readonly invulnRingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe858,
    emissiveIntensity: 2.2,
    roughness: 0.06,
    transparent: true,
    opacity: 0.95,
  });
  private readonly invulnBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xffe86b,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private readonly tripletCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x48faff,
    emissive: 0xff36e4,
    emissiveIntensity: 1.95,
    roughness: 0.02,
    metalness: 0.35,
    clearcoat: 1.0,
    iridescence: 1.0,
    envMapIntensity: 2.1,
  });
  private readonly tripletRingMat = new THREE.MeshStandardMaterial({
    color: 0x8efcff,
    emissive: 0x00eeff,
    emissiveIntensity: 2.2,
    roughness: 0.06,
    transparent: true,
    opacity: 0.95,
  });
  private readonly tripletBeaconMat = new THREE.MeshBasicMaterial({
    color: 0x3ef4ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  private readonly wellCoreGeo = new THREE.OctahedronGeometry(0.42, 1);
  private readonly wellRingGeo = new THREE.TorusGeometry(1.0, 0.055, 16, 56);
  private readonly wellPadGeo = new THREE.CylinderGeometry(3.8, 3.9, 0.04, 48);
  private readonly pullColor = new THREE.Color(0xd92eff);
  private readonly pushColor = new THREE.Color(0x00f5d4);

  // Shared wall accent geometries & materials for crisp jewel-cut crystal obstacles
  private readonly wallCapGeo = new THREE.BoxGeometry(0.9, 0.075, 0.58);
  private readonly wallBaseGeo = new THREE.BoxGeometry(1.04, 0.055, 0.74);
  private readonly wallCapMatA = new THREE.MeshPhysicalMaterial({
    color: 0xff62d8,
    emissive: 0xe61c9e,
    emissiveIntensity: 0.88,
    roughness: 0.04,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 1.85,
  });
  private readonly wallCapMatB = new THREE.MeshPhysicalMaterial({
    color: 0x3ef0ff,
    emissive: 0x00b4e6,
    emissiveIntensity: 0.88,
    roughness: 0.04,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 1.85,
  });

  // Shared glossy candy/crystal/laser materials for Sliding & Rotating Barriers
  private readonly barrierFrameMat = new THREE.MeshPhysicalMaterial({
    color: 0x261248,
    emissive: 0x421c78,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.75,
    clearcoat: 1.0,
    envMapIntensity: 1.6,
  });
  private readonly sliderLaserMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5a3c,
    emissive: 0xff2c64,
    emissiveIntensity: 1.75,
    roughness: 0.04,
    metalness: 0.2,
    clearcoat: 1.0,
    iridescence: 0.95,
    envMapIntensity: 1.8,
  });
  private readonly sliderRailMat = new THREE.MeshStandardMaterial({
    color: 0xffb070,
    emissive: 0xff4c58,
    emissiveIntensity: 1.55,
    roughness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  private readonly rotorLaserMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe44d,
    emissive: 0xff7b00,
    emissiveIntensity: 1.8,
    roughness: 0.04,
    metalness: 0.22,
    clearcoat: 1.0,
    iridescence: 1.0,
    envMapIntensity: 1.9,
  });
  private readonly rotorRingMat = new THREE.MeshBasicMaterial({
    color: 0xffb838,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly barrierCoreGeo = new THREE.OctahedronGeometry(0.32, 0);
  private readonly barrierPylonGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.5, 8);

  // Stage-specific hazard materials (Neon Factory laser gates & Shatterglass mirror barriers)
  private readonly factoryLaserMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5a28,
    emissive: 0xff1c52,
    emissiveIntensity: 2.1,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  private readonly mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcff8ff,
    emissive: 0x48d8ff,
    emissiveIntensity: 0.95,
    roughness: 0.02,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    iridescence: 1.0,
    envMapIntensity: 2.4,
    transparent: true,
    opacity: 0.86,
  });
  private readonly mirrorFrameMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x94f8ff,
    emissiveIntensity: 1.4,
    roughness: 0.08,
    metalness: 0.6,
  });
  private readonly laserBeamGeo = new THREE.BoxGeometry(0.96, 0.16, 0.22);
  private readonly laserPostGeo = new THREE.BoxGeometry(0.14, 1.38, 0.24);
  private readonly mirrorPaneGeo = new THREE.BoxGeometry(0.96, 1.48, 0.16);
  private readonly mirrorRimGeo = new THREE.BoxGeometry(1.06, 0.1, 0.24);

  private readonly archMaterials: THREE.MeshPhysicalMaterial[] = [];
  private readonly targetArchColor = new THREE.Color(0xff58cc);
  private readonly targetTrackA = new THREE.Color(0x56327a);
  private readonly targetTrackB = new THREE.Color(0x284e7d);

  private activeCoopStage: CoopStageId | null = null;
  private nextId = 1;
  private nextWaveZ = -26;
  private waveCount = 0;
  private nextPowerupWave = 2;
  private nextPowerupKind: PrismPowerupKind = 'triplet';

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.obstacleGroup);
    scene.add(this.decorGroup);
  }

  public async initAssets(maxAnisotropy = 16): Promise<void> {
    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();

    const [
      trackAlbedo,
      trackNormal,
      trackRoughness,
      wallAlbedo,
      wallNormal,
      wallRoughness,
      wallGltf,
      crystalGltf,
    ] = await Promise.all([
      texLoader.loadAsync('assets/textures/track_albedo.png'),
      texLoader.loadAsync('assets/textures/track_normal.png'),
      texLoader.loadAsync('assets/textures/track_roughness.png'),
      texLoader.loadAsync('assets/textures/crystal_wall.png'),
      texLoader.loadAsync('assets/textures/crystal_wall_normal.png'),
      texLoader.loadAsync('assets/textures/crystal_wall_roughness.png'),
      gltfLoader.loadAsync('assets/models/prism_wall.glb'),
      gltfLoader.loadAsync('assets/models/prism_crystal.glb'),
    ]);

    trackAlbedo.colorSpace = THREE.SRGBColorSpace;
    wallAlbedo.colorSpace = THREE.SRGBColorSpace;

    const trackAniso = Math.min(16, Math.max(4, maxAnisotropy));
    for (const tex of [trackAlbedo, trackNormal, trackRoughness]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1.5, 36);
      tex.anisotropy = trackAniso;
      this.trackTextures.push(tex);
    }

    const wallAniso = Math.min(16, Math.max(4, maxAnisotropy));
    for (const tex of [wallAlbedo, wallNormal, wallRoughness]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = wallAniso;
      this.wallTextures.push(tex);
    }

    // Extract sculpted geometries from GLB models
    wallGltf.scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && !this.wallTemplate) {
        const m = child as THREE.Mesh;
        this.wallTemplate = m.geometry.clone();
        this.wallTemplate.computeVertexNormals();
      }
    });
    crystalGltf.scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && !this.crystalTemplate) {
        const m = child as THREE.Mesh;
        this.crystalTemplate = m.geometry.clone();
        this.crystalTemplate.computeVertexNormals();
      }
    });

    this.wallMatA = new THREE.MeshPhysicalMaterial({
      map: wallAlbedo,
      normalMap: wallNormal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: wallRoughness,
      color: new THREE.Color(0xff28a2),
      emissive: new THREE.Color(0x8a0c5c),
      emissiveIntensity: 0.36,
      roughness: 0.045,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      iridescence: 1.0,
      iridescenceIOR: 1.44,
      envMapIntensity: 1.95,
    });

    this.wallMatB = new THREE.MeshPhysicalMaterial({
      map: wallAlbedo,
      normalMap: wallNormal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: wallRoughness,
      color: new THREE.Color(0x00d8ff),
      emissive: new THREE.Color(0x055c8a),
      emissiveIntensity: 0.36,
      roughness: 0.045,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      iridescence: 1.0,
      iridescenceIOR: 1.44,
      envMapIntensity: 1.95,
    });

    this.buildTrackEnvironment(trackAlbedo, trackNormal, trackRoughness);
  }

  public setQuality(preset: 'ultra' | 'high', maxAnisotropy = 16): void {
    const isUltra = preset === 'ultra';
    const aniso = Math.min(isUltra ? 16 : 4, Math.max(1, maxAnisotropy));
    for (const tex of this.trackTextures) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
    for (const tex of this.wallTextures) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
    if (this.laneMatA && this.laneMatB) {
      const envI = isUltra ? 1.65 : 1.05;
      const ccR = isUltra ? 0.018 : 0.055;
      const normS = isUltra ? 1.75 : 1.15;
      this.laneMatA.envMapIntensity = envI;
      this.laneMatB.envMapIntensity = envI;
      this.laneMatA.clearcoatRoughness = ccR;
      this.laneMatB.clearcoatRoughness = ccR;
      this.laneMatA.normalScale.set(normS, normS);
      this.laneMatB.normalScale.set(normS, normS);
    }
    if (this.wallMatA && this.wallMatB) {
      const wEnv = isUltra ? 1.95 : 1.25;
      this.wallMatA.envMapIntensity = wEnv;
      this.wallMatB.envMapIntensity = wEnv;
    }
  }

  private buildTrackEnvironment(
    trackAlbedo: THREE.Texture,
    trackNormal: THREE.Texture,
    trackRoughness: THREE.Texture
  ): void {
    const trackLen = 156;
    const trackGeo = new THREE.BoxGeometry(TRACK_WIDTH, 0.42, trackLen);

    // Deep wet-lacquered crystalline PBR lanes with crisp normal relief & mirror-clear studio reflections
    this.laneMatA = new THREE.MeshPhysicalMaterial({
      map: trackAlbedo,
      normalMap: trackNormal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: trackRoughness,
      color: new THREE.Color(0x462668),
      roughness: 0.11,
      metalness: 0.46,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      reflectivity: 1.0,
      envMapIntensity: 1.65,
    });

    this.laneMatB = new THREE.MeshPhysicalMaterial({
      map: trackAlbedo,
      normalMap: trackNormal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: trackRoughness,
      color: new THREE.Color(0x1f3f6b),
      roughness: 0.11,
      metalness: 0.46,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      reflectivity: 1.0,
      envMapIntensity: 1.65,
    });

    const laneA = new THREE.Mesh(trackGeo, this.laneMatA);
    laneA.position.set(LANE_A_CENTER, -0.21, -56);
    laneA.receiveShadow = true;
    this.scene.add(laneA);

    const laneB = new THREE.Mesh(trackGeo, this.laneMatB);
    laneB.position.set(LANE_B_CENTER, -0.21, -56);
    laneB.receiveShadow = true;
    this.scene.add(laneB);

    // Sleek dark-chrome beveled curbs + crisp luminous neon energy rails + micro inner trim
    const railBaseGeo = new THREE.BoxGeometry(0.24, 0.17, trackLen);
    const railBaseMat = new THREE.MeshPhysicalMaterial({
      color: 0x160d2b,
      roughness: 0.09,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.85,
    });
    const railGeo = new THREE.BoxGeometry(0.088, 0.105, trackLen);
    const innerEdgeGeo = new THREE.PlaneGeometry(0.036, trackLen);
    const guideGeo = new THREE.PlaneGeometry(0.045, trackLen);

    const addLaneTrim = (lane: 'A' | 'B', centerX: number, railColor: number) => {
      const railMat = new THREE.MeshStandardMaterial({
        color: railColor,
        emissive: railColor,
        emissiveIntensity: 1.15,
        roughness: 0.06,
        metalness: 0.2,
      });
      for (const side of [-1, 1]) {
        const railX = centerX + side * (TRACK_WIDTH * 0.5 + 0.05);
        const base = new THREE.Mesh(railBaseGeo, railBaseMat);
        base.position.set(railX, 0.015, -56);
        this.scene.add(base);

        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(railX, 0.115, -56);
        this.scene.add(rail);

        // Crisp flush inner neon micro-filament hugging the track surface
        const innerEdge = new THREE.Mesh(innerEdgeGeo, railMat);
        innerEdge.rotation.x = -Math.PI / 2;
        innerEdge.position.set(centerX + side * (TRACK_WIDTH * 0.5 - 0.09), 0.008, -56);
        this.scene.add(innerEdge);
      }

      const guideMat = new THREE.MeshBasicMaterial({
        color: railColor,
        transparent: true,
        opacity: 0.36,
      });
      for (const offset of [-SUB_LANE_STEP * 0.5, SUB_LANE_STEP * 0.5]) {
        const guide = new THREE.Mesh(guideGeo, guideMat);
        guide.rotation.x = -Math.PI / 2;
        guide.position.set(centerX + offset, 0.01, -56);
        this.scene.add(guide);
      }

      if (lane === 'A') {
        this.railMatA = railMat;
        this.guideMatA = guideMat;
      } else {
        this.railMatB = railMat;
        this.guideMatB = guideMat;
      }
    };

    addLaneTrim('A', LANE_A_CENTER, 0xff4ec6);
    addLaneTrim('B', LANE_B_CENTER, 0x26ecff);

    // Dark obsidian-glass prism bridge / divider between Lane A and Lane B
    const bridgeGeo = new THREE.BoxGeometry(1.14, 0.14, trackLen);
    const bridgeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a0e38,
      emissive: 0x160a34,
      emissiveIntensity: 0.45,
      roughness: 0.07,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.88,
    });
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, -0.14, -56);
    this.scene.add(bridge);

    // Twin sleek iridescent micro-rails framing the center divider channel
    const divStripGeo = new THREE.BoxGeometry(0.032, 0.032, trackLen);
    const divStripMat = new THREE.MeshStandardMaterial({
      color: 0xb98aff,
      emissive: 0x9b5cff,
      emissiveIntensity: 1.15,
      roughness: 0.1,
    });
    for (const sx of [-0.46, 0.46]) {
      const strip = new THREE.Mesh(divStripGeo, divStripMat);
      strip.position.set(sx, -0.055, -56);
      this.scene.add(strip);
    }

    // Crisp V-shaped glowing holographic chevrons running down the central divider
    const chevArmGeo = new THREE.BoxGeometry(0.32, 0.036, 0.072);
    const chevMat = new THREE.MeshStandardMaterial({
      color: 0xfff5b8,
      emissive: 0xffca42,
      emissiveIntensity: 1.35,
      roughness: 0.08,
    });
    for (let i = 0; i < 22; i++) {
      const chevGroup = new THREE.Group();
      const leftArm = new THREE.Mesh(chevArmGeo, chevMat);
      leftArm.position.set(-0.11, 0, 0);
      leftArm.rotation.y = 0.52;
      chevGroup.add(leftArm);

      const rightArm = new THREE.Mesh(chevArmGeo, chevMat);
      rightArm.position.set(0.11, 0, 0);
      rightArm.rotation.y = -0.52;
      chevGroup.add(rightArm);

      chevGroup.position.set(0, -0.045, 10 - i * 6.5);
      this.decorGroup.add(chevGroup);
      this.centerChevrons.push(chevGroup);
    }

    // Architectural multi-layer Prism Light Arches (chrome frame + neon core + apex keystone + base pylons)
    const outerArchGeo = new THREE.TorusGeometry(6.54, 0.15, 14, 72, Math.PI);
    const innerArchGeo = new THREE.TorusGeometry(6.34, 0.068, 12, 72, Math.PI);
    const keystoneGeo = new THREE.OctahedronGeometry(0.38, 0);
    const pylonGeo = new THREE.BoxGeometry(0.46, 1.35, 0.56);
    const pylonCollarGeo = new THREE.BoxGeometry(0.54, 0.14, 0.64);
    const archChromeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1036,
      roughness: 0.1,
      metalness: 0.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.0,
    });
    const archColors = [0xff52c8, 0x2ceeff, 0xc26eff, 0xffe066];
    for (let i = 0; i < 6; i++) {
      const archGroup = new THREE.Group();
      const col = archColors[i % archColors.length];
      const archMat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.15,
        roughness: 0.04,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        envMapIntensity: 1.8,
        transparent: true,
        opacity: 0.92,
      });

      const outerArch = new THREE.Mesh(outerArchGeo, archChromeMat);
      outerArch.position.y = -0.35;
      archGroup.add(outerArch);

      const innerArch = new THREE.Mesh(innerArchGeo, archMat);
      innerArch.position.y = -0.35;
      archGroup.add(innerArch);

      const keystone = new THREE.Mesh(keystoneGeo, archMat);
      keystone.position.set(0, 6.18, 0);
      keystone.scale.set(0.85, 1.35, 0.85);
      archGroup.add(keystone);

      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(pylonGeo, archChromeMat);
        pylon.position.set(side * 6.52, -0.6, 0);
        pylon.rotation.z = side * 0.12;
        archGroup.add(pylon);

        const collar = new THREE.Mesh(pylonCollarGeo, archMat);
        collar.position.set(side * 6.46, 0.02, 0);
        collar.rotation.z = side * 0.12;
        archGroup.add(collar);
      }

      archGroup.position.set(0, 0, -14 - i * 24);
      this.decorGroup.add(archGroup);
      this.prismArches.push(archGroup);
      this.archMaterials.push(archMat);
    }

    // Jewel-cut faceted floating crystal spires with sharp specular contrast & delicate orbital rings
    const spireGeo = this.crystalTemplate ?? new THREE.OctahedronGeometry(1.1, 0);
    const spireRingGeo = new THREE.TorusGeometry(1.25, 0.032, 10, 36);
    const spirePalette = [0xff48c8, 0x26e8ff, 0xa860ff, 0xffd858];
    const spireMats = spirePalette.map(
      (col) =>
        new THREE.MeshPhysicalMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.22,
          roughness: 0.035,
          metalness: 0.38,
          clearcoat: 1.0,
          clearcoatRoughness: 0.012,
          iridescence: 1.0,
          iridescenceIOR: 1.44,
          envMapIntensity: 2.15,
          flatShading: true,
          transparent: true,
          opacity: 0.94,
        })
    );
    const spireRingMats = spirePalette.map(
      (col) =>
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
    );

    for (let i = 0; i < 28; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const idx = i % spirePalette.length;
      const spireHolder = new THREE.Group();

      const spire = new THREE.Mesh(spireGeo, spireMats[idx]);
      const distOut = 7.2 + (i % 4) * 2.35;
      const scale = 0.72 + (i % 3) * 0.44;
      spire.scale.set(scale * 0.76, scale * 1.15, scale * 0.76);
      spireHolder.add(spire);

      // Add a sleek tilted luminous halo ring around hero foreground/midground spires
      if (i % 2 === 0) {
        const ring = new THREE.Mesh(spireRingGeo, spireRingMats[idx]);
        ring.scale.setScalar(scale * 0.72);
        ring.rotation.x = Math.PI * 0.42;
        ring.rotation.y = side * 0.35;
        spireHolder.add(ring);
      }

      spireHolder.position.set(side * distOut, -0.9 + (i % 5) * 1.25, 12 - i * 5.2);
      spireHolder.rotation.z = side * 0.16;
      spireHolder.userData.baseY = spireHolder.position.y;
      spireHolder.userData.phase = i * 0.7;
      this.decorGroup.add(spireHolder);
      this.sideCrystals.push(spireHolder);
    }
  }

  public setCoopStage(stageId: CoopStageId | null): void {
    this.activeCoopStage = stageId;
  }

  public applyRealmPalette(realm: RealmPalette, dt: number, archColorHex?: number): void {
    if (!this.laneMatA || !this.laneMatB) return;
    this.targetTrackA.setHex(realm.trackAHex);
    this.targetTrackB.setHex(realm.trackBHex);
    const alpha = Math.min(1, dt * 1.6);
    this.laneMatA.color.lerp(this.targetTrackA, alpha);
    this.laneMatB.color.lerp(this.targetTrackB, alpha);

    if (archColorHex !== undefined && this.archMaterials.length > 0) {
      this.targetArchColor.setHex(archColorHex);
      for (const mat of this.archMaterials) {
        mat.color.lerp(this.targetArchColor, alpha);
        mat.emissive.lerp(this.targetArchColor, alpha);
      }
    }
  }

  public applySlimeThemeAccents(themeA: JellyThemeDef, themeB: JellyThemeDef): void {
    if (this.railMatA) {
      this.railMatA.color.setHex(themeA.railHex);
      this.railMatA.emissive.setHex(themeA.railHex);
    }
    if (this.guideMatA) {
      this.guideMatA.color.setHex(themeA.railHex);
    }
    if (this.railMatB) {
      this.railMatB.color.setHex(themeB.railHex);
      this.railMatB.emissive.setHex(themeB.railHex);
    }
    if (this.guideMatB) {
      this.guideMatB.color.setHex(themeB.railHex);
    }
  }

  public reset(): void {
    for (const w of this.walls) {
      this.obstacleGroup.remove(w.mesh);
    }
    this.walls.length = 0;

    for (const b of this.movingBarriers) {
      this.obstacleGroup.remove(b.mesh);
    }
    this.movingBarriers.length = 0;

    for (const st of this.stickyTiles) {
      this.obstacleGroup.remove(st.mesh);
    }
    this.stickyTiles.length = 0;

    for (const c of this.crystals) {
      this.obstacleGroup.remove(c.mesh);
    }
    this.crystals.length = 0;

    for (const p of this.powerups) {
      this.obstacleGroup.remove(p.mesh);
    }
    this.powerups.length = 0;

    for (const gw of this.gravityWells) {
      this.obstacleGroup.remove(gw.mesh);
    }
    this.gravityWells.length = 0;

    this.waves.length = 0;
    this.nextWaveZ = -26;
    this.waveCount = 0;
    this.nextPowerupWave = 2;
    this.nextPowerupKind = 'triplet';

    // Pre-populate initial visible waves ahead of the slimes
    while (this.nextWaveZ > -115) {
      this.spawnNextWave(1, false);
    }
  }

  public update(
    dt: number,
    scrollSpeed: number,
    elapsed: number,
    level: number,
    activeSpawning: boolean,
    bossActive = false
  ): void {
    // Scroll track PBR textures smoothly
    const uvDelta = (scrollSpeed * dt) / 4.16;
    for (const tex of this.trackTextures) {
      tex.offset.y += uvDelta;
    }

    // Scroll central chevrons
    for (const chev of this.centerChevrons) {
      chev.position.z += scrollSpeed * dt;
      if (chev.position.z > 14) {
        chev.position.z -= 22 * 6.5;
      }
    }

    // Scroll overarching prism arches
    for (const arch of this.prismArches) {
      arch.position.z += scrollSpeed * dt * 0.92;
      if (arch.position.z > 14) {
        arch.position.z -= 6 * 24;
      }
    }

    // Scroll & gently bob flanking crystal spires
    for (const spire of this.sideCrystals) {
      spire.position.z += scrollSpeed * dt * 0.78;
      spire.rotation.y += dt * 0.45;
      spire.position.y = spire.userData.baseY + Math.sin(elapsed * 1.5 + spire.userData.phase) * 0.35;
      if (spire.position.z > 16) {
        spire.position.z -= 28 * 5.2;
      }
    }

    if (!activeSpawning) return;

    // Move walls toward camera (+Z)
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.z += scrollSpeed * dt;
      w.mesh.position.z = w.z;
      if (w.z > 14) {
        this.obstacleGroup.remove(w.mesh);
        this.walls.splice(i, 1);
      }
    }

    // Move & animate sliding and rotating barriers
    for (let i = this.movingBarriers.length - 1; i >= 0; i--) {
      const b = this.movingBarriers[i];
      b.z += scrollSpeed * dt;
      b.mesh.position.z = b.z;

      if (b.kind === 'sliding') {
        const offsetX = Math.sin(elapsed * b.speed + b.phase) * b.amplitude;
        b.currentX = b.centerX + offsetX;
        b.movingPart.position.x = offsetX;
        b.coreMesh.rotation.y += dt * 4.5;
        b.coreMesh.rotation.z = Math.cos(elapsed * b.speed + b.phase) * 0.25;
      } else {
        b.angle = elapsed * b.speed + b.phase;
        b.movingPart.rotation.y = b.angle;
        b.coreMesh.rotation.y -= dt * 5.2;
        b.coreMesh.position.y = 1.32 + Math.sin(elapsed * 6.5 + b.phase) * 0.08;
      }

      if (b.z > 14) {
        this.obstacleGroup.remove(b.mesh);
        this.movingBarriers.splice(i, 1);
      }
    }

    // Move & animate bubbling sticky tiles
    for (let i = this.stickyTiles.length - 1; i >= 0; i--) {
      const st = this.stickyTiles[i];
      st.z += scrollSpeed * dt;
      st.mesh.position.z = st.z;
      const pulse = 1 + Math.sin(elapsed * 8 + st.id) * 0.08;
      st.mesh.scale.set(pulse, 1, pulse);
      if (st.z > 14) {
        this.obstacleGroup.remove(st.mesh);
        this.stickyTiles.splice(i, 1);
      }
    }

    // Move & animate glowing rotating score crystals
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i];
      c.z += scrollSpeed * dt;
      c.mesh.position.z = c.z;
      c.mesh.position.y = 0.78 + Math.sin(elapsed * 4.4 + c.phase) * 0.16;
      c.gemMesh.rotation.y += dt * 2.9;
      c.haloMesh.rotation.z -= dt * 3.4;
      const haloScale = 0.94 + Math.sin(elapsed * 6.0 + c.phase) * 0.1;
      c.haloMesh.scale.setScalar(haloScale);

      if (c.z > 14) {
        this.obstacleGroup.remove(c.mesh);
        this.crystals.splice(i, 1);
      }
    }

    // Move & animate larger collectible Prism Powerups (Triplet Split & Invulnerability)
    this.invulnCoreMat.emissive.setHSL((elapsed * 0.55) % 1, 0.95, 0.58);
    this.invulnRingMat.emissive.setHSL(((elapsed * 0.55) + 0.18) % 1, 0.95, 0.62);
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.z += scrollSpeed * dt;
      p.mesh.position.z = p.z;
      p.mesh.position.y = 0.98 + Math.sin(elapsed * 3.8 + p.phase) * 0.2;
      p.coreMesh.rotation.y += dt * 3.4;
      p.coreMesh.rotation.x += dt * 1.4;
      p.ringA.rotation.z += dt * 4.2;
      p.ringB.rotation.z -= dt * 3.6;
      p.ringB.rotation.y += dt * 2.4;
      const beaconPulse = 0.88 + Math.sin(elapsed * 6.5 + p.phase) * 0.14;
      p.beaconMesh.scale.set(beaconPulse, 1, beaconPulse);

      if (p.z > 14) {
        this.obstacleGroup.remove(p.mesh);
        this.powerups.splice(i, 1);
      }
    }

    // Move & animate pulsing gravity wells (directional inward/outward energy rings)
    for (let i = this.gravityWells.length - 1; i >= 0; i--) {
      const gw = this.gravityWells[i];
      gw.z += scrollSpeed * dt;
      gw.mesh.position.z = gw.z;

      gw.coreMesh.rotation.y += dt * (gw.mode === 'pull' ? 4.2 : -4.2);
      gw.coreMesh.rotation.x += dt * 1.8;
      const corePulse = 1.0 + Math.sin(elapsed * 7.5 + gw.phase) * 0.18;
      gw.coreMesh.scale.setScalar(corePulse);

      // Animate 3 staggered concentric rings shrinking inward (pull) or expanding outward (push)
      for (let rIdx = 0; rIdx < gw.rings.length; rIdx++) {
        const ring = gw.rings[rIdx];
        const cycle = (elapsed * 1.35 + gw.phase + rIdx / gw.rings.length) % 1.0;
        const frac = gw.mode === 'pull' ? 1.0 - cycle : cycle;
        const radiusScale = 0.45 + frac * 3.55;
        ring.scale.setScalar(radiusScale);
        ring.position.y = 0.14 + (1.0 - Math.abs(frac - 0.5) * 2.0) * 0.16;
        const rMat = ring.material as THREE.MeshStandardMaterial;
        rMat.opacity = Math.sin(cycle * Math.PI) * 0.92;
      }

      if (gw.z > 14) {
        this.obstacleGroup.remove(gw.mesh);
        this.disposeGravityWell(gw);
        this.gravityWells.splice(i, 1);
      }
    }

    // Move wave trackers
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i].z += scrollSpeed * dt;
      if (this.waves[i].z > 14) {
        this.waves.splice(i, 1);
      }
    }

    // Advance nextWaveZ and spawn ahead using current level difficulty
    this.nextWaveZ += scrollSpeed * dt;
    while (this.nextWaveZ > -115) {
      this.spawnNextWave(level, bossActive);
    }
  }

  private spawnNextWave(level: number, bossActive = false): void {
    this.waveCount++;
    const z = this.nextWaveZ;
    const cfg = getLevelConfig(level);
    const stageDef = this.activeCoopStage ? getCoopStageDef(this.activeCoopStage) : null;

    // Give extra breathing room during active boss laser encounters
    const baseSpacing = stageDef ? cfg.waveSpacing * stageDef.waveSpacingMultiplier : cfg.waveSpacing;
    const spacing = bossActive ? baseSpacing * 1.45 : baseSpacing;
    this.nextWaveZ -= spacing;

    const subLanes = [-1, 0, 1];

    // Stage-themed coordinated 2P Co-op hazards (paused during boss encounters for fair readability)
    if (!bossActive && stageDef && this.waveCount >= 2) {
      const roll = Math.random();
      if (roll < stageDef.laserGateChance) {
        this.spawnFactoryLaserGateWave(z, spacing);
        return;
      }
      if (roll < stageDef.laserGateChance + stageDef.pistonBarrierChance) {
        this.spawnPistonBarrierWave(z, cfg.barrierSpeedScale * 1.18, spacing);
        return;
      }
      if (roll < stageDef.laserGateChance + stageDef.pistonBarrierChance + stageDef.gravityPairChance) {
        this.spawnGravityRiftPairWave(z, spacing);
        return;
      }
      if (
        roll <
        stageDef.laserGateChance +
          stageDef.pistonBarrierChance +
          stageDef.gravityPairChance +
          stageDef.staggerCorridorChance
      ) {
        this.spawnStaggeredCorridorWave(z, spacing);
        return;
      }
      if (
        roll <
        stageDef.laserGateChance +
          stageDef.pistonBarrierChance +
          stageDef.gravityPairChance +
          stageDef.staggerCorridorChance +
          stageDef.mirrorBarrierChance
      ) {
        this.spawnMirrorBarrierWave(z, spacing);
        return;
      }
      if (
        roll <
        stageDef.laserGateChance +
          stageDef.pistonBarrierChance +
          stageDef.gravityPairChance +
          stageDef.staggerCorridorChance +
          stageDef.mirrorBarrierChance +
          stageDef.fastRotorChance
      ) {
        this.spawnFastPrismRotorWave(z, cfg.barrierSpeedScale * 1.38, spacing);
        return;
      }
    }

    // Progressive introduction of dynamic Sliding & Rotating Barrier waves (Level 2+, paused during boss)
    if (!bossActive && level >= 2 && this.waveCount >= 2 && Math.random() < cfg.movingBarrierChance) {
      this.spawnMovingBarrierWave(z, level, cfg.barrierSpeedScale, spacing);
      return;
    }

    // Pick a mirrored safe pair (safeA, safeB) where safeB = -safeA
    const possiblePairs: Array<[number, number]> = [
      [-1, 1],
      [0, 0],
      [1, -1],
    ];
    const [safeA, safeB] = possiblePairs[Math.floor(Math.random() * possiblePairs.length)];

    const isDualGap = !bossActive && this.waveCount >= 3 && Math.random() < cfg.dualGapChance;
    let wallsA: number[];
    let wallsB: number[];

    if (bossActive) {
      // Lighter wall pressure while boss is firing telegraphed lane beams
      const otherA = subLanes.filter((s) => s !== safeA);
      const otherB = subLanes.filter((s) => s !== safeB);
      wallsA = [otherA[Math.floor(Math.random() * otherA.length)]];
      wallsB = [otherB[Math.floor(Math.random() * otherB.length)]];
    } else if (isDualGap) {
      wallsA = subLanes.filter((s) => s !== safeA);
      wallsB = subLanes.filter((s) => s !== safeB);
    } else {
      const otherA = subLanes.filter((s) => s !== safeA);
      const otherB = subLanes.filter((s) => s !== safeB);
      wallsA = Math.random() < 0.52 ? [otherA[Math.floor(Math.random() * otherA.length)]] : otherA;
      wallsB = Math.random() < 0.52 ? [otherB[Math.floor(Math.random() * otherB.length)]] : otherB;
    }

    // Subtle progressive Z-stagger between Lane A and Lane B as levels increase
    const staggerB = cfg.staggerAmp > 0 && !isDualGap ? (Math.random() - 0.5) * cfg.staggerAmp : 0;

    for (const s of wallsA) {
      this.createWall('A', s, z);
    }
    for (const s of wallsB) {
      this.createWall('B', s, z + staggerB);
    }

    this.waves.push({
      z,
      isDualGapPass: isDualGap && safeA !== safeB,
      scored: false,
    });

    // Periodically spawn collectible Prism Powerups (Triplet Split or Invulnerability) along safe gaps!
    // Wave 2 = Tri-Prism, Wave 5 = Golden Invulnerability Prism, then every 4 waves alternating reliably.
    if (this.waveCount >= this.nextPowerupWave) {
      const kind = this.nextPowerupKind;
      this.nextPowerupKind = kind === 'triplet' ? 'invulnerability' : 'triplet';
      this.nextPowerupWave = this.waveCount === 2 ? 5 : this.waveCount + 4;
      const pLane: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      const pSub = pLane === 'A' ? safeA : safeB;
      this.createPrismPowerup(kind, pLane, pSub, z - spacing * 0.22);
    } else if (Math.random() < cfg.crystalChance) {
      // Spawn glowing Score Crystals along safe gaps or in trailing lines between waves
      const crystalLane: 'A' | 'B' | 'both' =
        Math.random() < 0.38 ? 'both' : Math.random() < 0.5 ? 'A' : 'B';
      if (crystalLane === 'A' || crystalLane === 'both') {
        this.createScoreCrystal('A', safeA, z);
        if (Math.random() < 0.45) {
          this.createScoreCrystal('A', safeA, z - spacing * 0.25);
        }
      }
      if (crystalLane === 'B' || crystalLane === 'both') {
        this.createScoreCrystal('B', safeB, z + staggerB);
        if (Math.random() < 0.45) {
          this.createScoreCrystal('B', safeB, z + staggerB - spacing * 0.25);
        }
      }
    }

    // Between waves, spawn either a Pulsing Gravity Well or a Sticky Flip Tile
    const midZ = z - spacing * 0.5;
    if (!bossActive && this.waveCount >= 3 && (this.waveCount === 3 || Math.random() < cfg.gravityChance)) {
      const mode: GravityWellMode = Math.random() < 0.5 ? 'pull' : 'push';
      this.createGravityWell(mode, midZ);
    } else if (!bossActive && this.waveCount >= 4 && Math.random() < cfg.stickyChance) {
      const tileLane: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      const tileSub = subLanes[Math.floor(Math.random() * subLanes.length)];
      this.createStickyTile(tileLane, tileSub, midZ);
    }
  }

  private spawnMovingBarrierWave(
    z: number,
    level: number,
    speedScale: number,
    spacing: number
  ): void {
    const roll = Math.random();
    const basePhase = Math.random() * Math.PI * 2;

    if (level === 2 || roll < 0.38) {
      // Paired horizontal sliding laser-crystal barriers on Lane A & Lane B
      // Mirrored phase (basePhase vs basePhase + PI) so mirrored slimes can cleanly time the weave
      const slideSpeed = (2.15 + Math.random() * 0.55) * speedScale;
      this.createSlidingBarrier('A', z, slideSpeed, basePhase);
      this.createSlidingBarrier('B', z, slideSpeed, basePhase + Math.PI);
    } else if (roll < 0.72) {
      // Rotating prism-blade sweepers on Lane A and Lane B (counter-rotating!)
      const rotSpeed = (2.1 + Math.random() * 0.6) * speedScale;
      this.createRotatingBarrier('A', z, rotSpeed, basePhase);
      this.createRotatingBarrier('B', z, -rotSpeed, basePhase + Math.PI * 0.5);
    } else if (level >= 4 && roll < 0.88) {
      // Wide dual-track drifting barrier that sweeps across the central divider into both tracks!
      const dualSpeed = (1.75 + Math.random() * 0.45) * speedScale;
      this.createSlidingBarrier('both', z, dualSpeed, basePhase);
    } else {
      // Hybrid reflex test: Slider on one lane + Rotating sweeper on the other!
      const slideSpeed = (2.2 + Math.random() * 0.5) * speedScale;
      const rotSpeed = (2.15 + Math.random() * 0.55) * speedScale;
      if (Math.random() < 0.5) {
        this.createSlidingBarrier('A', z, slideSpeed, basePhase);
        this.createRotatingBarrier('B', z, rotSpeed, basePhase);
      } else {
        this.createRotatingBarrier('A', z, -rotSpeed, basePhase);
        this.createSlidingBarrier('B', z, slideSpeed, basePhase);
      }
    }

    // If a Prism Powerup is due on this wave, spawn it behind the barrier so moving barriers never skip powerups!
    if (this.waveCount >= this.nextPowerupWave) {
      const kind = this.nextPowerupKind;
      this.nextPowerupKind = kind === 'triplet' ? 'invulnerability' : 'triplet';
      this.nextPowerupWave = this.waveCount === 2 ? 5 : this.waveCount + 4;
      const pLane: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      const sub = [-1, 0, 1][Math.floor(Math.random() * 3)];
      this.createPrismPowerup(kind, pLane, sub, z - spacing * 0.34);
    } else if (Math.random() < 0.75) {
      // Place enticing reward crystals slightly behind the moving barrier wave
      const sub = [-1, 0, 1][Math.floor(Math.random() * 3)];
      this.createScoreCrystal('A', sub, z - spacing * 0.28);
      this.createScoreCrystal('B', -sub, z - spacing * 0.28);
    }

    this.waves.push({
      z,
      isDualGapPass: false,
      scored: false,
    });
  }

  private createWall(lane: 'A' | 'B', subLane: number, z: number): void {
    const group = new THREE.Group();
    const mat = lane === 'A' ? this.wallMatA : this.wallMatB;
    const geo = this.wallTemplate ?? new THREE.BoxGeometry(1.0, 1.32, 0.72);
    const body = new THREE.Mesh(geo, mat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const accentMat = lane === 'A' ? this.wallCapMatA : this.wallCapMatB;
    const cap = new THREE.Mesh(this.wallCapGeo, accentMat);
    cap.position.y = 1.32;
    group.add(cap);

    const baseCollar = new THREE.Mesh(this.wallBaseGeo, accentMat);
    baseCollar.position.y = 0.03;
    group.add(baseCollar);

    group.position.set(getSubLaneWorldX(lane, subLane), 0, z);
    this.obstacleGroup.add(group);

    this.walls.push({
      id: this.nextId++,
      lane,
      subLane,
      z,
      mesh: group,
      smashed: false,
      colorHex: lane === 'A' ? 0xff5ec8 : 0x3ef0ff,
    });
  }

  private createScoreCrystal(lane: 'A' | 'B', subLane: number, z: number): void {
    const group = new THREE.Group();

    const gemMesh = new THREE.Mesh(this.scoreGemGeo, this.scoreGemMat);
    gemMesh.scale.set(0.82, 1.38, 0.82);
    gemMesh.castShadow = true;
    group.add(gemMesh);

    const haloMesh = new THREE.Mesh(this.scoreHaloGeo, this.scoreHaloMat);
    haloMesh.rotation.x = Math.PI * 0.38;
    group.add(haloMesh);

    const phase = Math.random() * Math.PI * 2;
    group.position.set(getSubLaneWorldX(lane, subLane), 0.78, z);
    this.obstacleGroup.add(group);

    this.crystals.push({
      id: this.nextId++,
      lane,
      subLane,
      z,
      mesh: group,
      gemMesh,
      haloMesh,
      phase,
      collected: false,
    });
  }

  private createGravityWell(mode: GravityWellMode, z: number): void {
    const group = new THREE.Group();
    const mainCol = mode === 'pull' ? this.pullColor : this.pushColor;
    const accentHex = mode === 'pull' ? 0xff56f0 : 0x62f8ff;

    // Translucent energy field disc spanning across the center into both tracks
    const padMat = new THREE.MeshBasicMaterial({
      color: mainCol,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pad = new THREE.Mesh(this.wellPadGeo, padMat);
    pad.position.y = 0.04;
    group.add(pad);

    // Floating swirling crystal vortex core in the center divider
    const coreMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: mainCol,
      emissiveIntensity: 2.3,
      roughness: 0.1,
      metalness: 0.35,
    });
    const coreMesh = new THREE.Mesh(this.wellCoreGeo, coreMat);
    coreMesh.position.y = 0.72;
    group.add(coreMesh);

    // 3 concentric animated energy rings that shrink inward (pull) or expand outward (push)
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const rMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: mainCol,
        emissiveIntensity: 2.1,
        roughness: 0.1,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(this.wellRingGeo, rMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.16;
      group.add(ring);
      rings.push(ring);
    }

    // Directional glowing arrow indicators on both Lane A and Lane B so the pull/push direction is unmistakable
    const arrowGeo = new THREE.ConeGeometry(0.28, 0.56, 4);
    const arrowMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: mainCol,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    });
    for (const side of [-1, 1]) {
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.position.set(side * 2.45, 0.24, 0);
      // Cone points +Y by default; rotate around Z so it points inward (-side) for pull or outward (+side) for push
      const pointDir = mode === 'pull' ? -side : side;
      arrow.rotation.z = pointDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(arrow);
    }

    group.position.set(0, 0, z);
    this.obstacleGroup.add(group);

    this.gravityWells.push({
      id: this.nextId++,
      mode,
      z,
      mesh: group,
      rings,
      coreMesh,
      pulsed: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private disposeGravityWell(gw: GravityWell): void {
    gw.mesh.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
  }

  private createStickyTile(lane: 'A' | 'B', subLane: number, z: number): void {
    const group = new THREE.Group();

    const padGeo = new THREE.CylinderGeometry(0.52, 0.58, 0.08, 24);
    const padMat = new THREE.MeshPhysicalMaterial({
      color: 0xc6ff24,
      emissive: 0x9ce600,
      emissiveIntensity: 1.45,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.04;
    group.add(pad);

    const bGeo = new THREE.SphereGeometry(0.11, 12, 12);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xffe44d,
      emissive: 0xffaa00,
      emissiveIntensity: 1.2,
      roughness: 0.1,
    });
    const offsets: Array<[number, number, number]> = [
      [-0.22, 0.11, -0.14],
      [0.24, 0.13, 0.12],
      [0.02, 0.15, -0.22],
      [-0.12, 0.1, 0.24],
    ];
    for (const [bx, by, bz] of offsets) {
      const b = new THREE.Mesh(bGeo, bMat);
      b.position.set(bx, by, bz);
      group.add(b);
    }

    group.position.set(getSubLaneWorldX(lane, subLane), 0, z);
    this.obstacleGroup.add(group);

    this.stickyTiles.push({
      id: this.nextId++,
      lane,
      subLane,
      z,
      mesh: group,
      triggered: false,
    });
  }

  private createSlidingBarrier(
    lane: 'A' | 'B' | 'both',
    z: number,
    speed: number,
    phase: number
  ): void {
    const group = new THREE.Group();
    const isDual = lane === 'both';
    const centerX = isDual ? 0 : lane === 'A' ? LANE_A_CENTER : LANE_B_CENTER;
    const amplitude = isDual ? 2.55 : SUB_LANE_STEP * 0.96;
    const gateWidth = isDual ? 1.85 : 1.12;
    const halfWidth = gateWidth * 0.5;
    const railSpan = amplitude * 2 + gateWidth * 0.85;

    // Glowing horizontal telegraph rail so players read the exact drift path
    const railGeo = new THREE.BoxGeometry(railSpan, 0.06, 0.16);
    const rail = new THREE.Mesh(railGeo, this.sliderRailMat);
    rail.position.y = 0.04;
    group.add(rail);

    // End-cap pylons framing the slider track
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(this.barrierPylonGeo, this.barrierFrameMat);
      pylon.position.set(side * (railSpan * 0.5), 0.25, 0);
      group.add(pylon);
    }

    // Moving laser-crystal barrier carriage
    const movingPart = new THREE.Group();

    const sledGeo = new THREE.BoxGeometry(gateWidth + 0.16, 0.18, 0.58);
    const sled = new THREE.Mesh(sledGeo, this.barrierFrameMat);
    sled.position.y = 0.11;
    sled.castShadow = true;
    movingPart.add(sled);

    // Side emitter pillars on the carriage
    const postGeo = new THREE.BoxGeometry(0.18, 1.24, 0.34);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, this.barrierFrameMat);
      post.position.set(side * (halfWidth - 0.05), 0.72, 0);
      post.castShadow = true;
      movingPart.add(post);
    }

    // Glowing horizontal candy-laser crystal beams across the gate
    const beamGeo = new THREE.BoxGeometry(gateWidth - 0.12, 0.24, 0.22);
    for (const by of [0.46, 0.86, 1.2]) {
      const beam = new THREE.Mesh(beamGeo, this.sliderLaserMat);
      beam.position.y = by;
      beam.castShadow = true;
      movingPart.add(beam);
    }

    // Spinning faceted prism core hovering above the sliding gate
    const coreMesh = new THREE.Mesh(this.barrierCoreGeo, this.sliderLaserMat);
    coreMesh.position.y = 1.62;
    movingPart.add(coreMesh);

    const initialOffset = Math.sin(phase) * amplitude;
    movingPart.position.x = initialOffset;
    group.add(movingPart);

    group.position.set(centerX, 0, z);
    this.obstacleGroup.add(group);

    this.movingBarriers.push({
      id: this.nextId++,
      kind: 'sliding',
      lane,
      z,
      centerX,
      currentX: centerX + initialOffset,
      amplitude,
      speed,
      phase,
      angle: 0,
      halfWidth,
      halfDepth: 0.34,
      mesh: group,
      movingPart,
      coreMesh,
      smashed: false,
      colorHex: 0xff4664,
    });
  }

  private createRotatingBarrier(
    lane: 'A' | 'B',
    z: number,
    angularSpeed: number,
    phase: number
  ): void {
    const group = new THREE.Group();
    const centerX = lane === 'A' ? LANE_A_CENTER : LANE_B_CENTER;
    const armLength = 1.28; // Sweeps across ~2.56 width of the 3.72 track, leaving outer timing windows!

    // Glowing floor sweep-radius telegraph ring
    const ringGeo = new THREE.TorusGeometry(armLength, 0.045, 10, 44);
    const ring = new THREE.Mesh(ringGeo, this.rotorRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    // Central armored crystal hub pedestal
    const hubGeo = new THREE.CylinderGeometry(0.32, 0.42, 1.05, 8);
    const hub = new THREE.Mesh(hubGeo, this.barrierFrameMat);
    hub.position.y = 0.52;
    hub.castShadow = true;
    hub.receiveShadow = true;
    group.add(hub);

    // Floating spinning diamond crown above the hub
    const coreMesh = new THREE.Mesh(this.barrierCoreGeo, this.rotorLaserMat);
    coreMesh.position.y = 1.32;
    coreMesh.scale.setScalar(1.12);
    group.add(coreMesh);

    // Rotating twin laser-crystal sweeper blades
    const movingPart = new THREE.Group();
    movingPart.position.y = 0.62;

    const bladeGeo = new THREE.BoxGeometry(armLength * 2, 0.36, 0.24);
    const blade = new THREE.Mesh(bladeGeo, this.rotorLaserMat);
    blade.castShadow = true;
    movingPart.add(blade);

    // Crisp metallic spine along the blade center + glowing end tips
    const spineGeo = new THREE.BoxGeometry(armLength * 1.92, 0.12, 0.3);
    const spine = new THREE.Mesh(spineGeo, this.barrierFrameMat);
    movingPart.add(spine);

    const tipGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(tipGeo, this.rotorLaserMat);
      tip.position.x = side * armLength;
      tip.scale.set(1.25, 0.85, 0.85);
      movingPart.add(tip);
    }

    movingPart.rotation.y = phase;
    group.add(movingPart);

    group.position.set(centerX, 0, z);
    this.obstacleGroup.add(group);

    this.movingBarriers.push({
      id: this.nextId++,
      kind: 'rotating',
      lane,
      z,
      centerX,
      currentX: centerX,
      amplitude: 0,
      speed: angularSpeed,
      phase,
      angle: phase,
      halfWidth: armLength,
      halfDepth: 0.22,
      mesh: group,
      movingPart,
      coreMesh,
      smashed: false,
      colorHex: 0xffb830,
    });
  }

  private createPrismPowerup(
    kind: PrismPowerupKind,
    lane: 'A' | 'B',
    subLane: number,
    z: number
  ): void {
    const group = new THREE.Group();
    const isInvuln = kind === 'invulnerability';

    // Core visual: Golden/Rainbow Octahedron for Invulnerability, or Cyan/Magenta Tri-Prism cluster for Triplet Split
    let coreMesh: THREE.Object3D;
    if (isInvuln) {
      const gem = new THREE.Mesh(this.powerupCoreGeo, this.invulnCoreMat);
      gem.scale.set(1.0, 1.38, 1.0);
      gem.castShadow = true;
      coreMesh = gem;
    } else {
      const triGroup = new THREE.Group();
      const centerGem = new THREE.Mesh(this.powerupCoreGeo, this.tripletCoreMat);
      centerGem.scale.set(0.68, 0.92, 0.68);
      triGroup.add(centerGem);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const mini = new THREE.Mesh(this.powerupMiniGeo, this.tripletCoreMat);
        mini.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.16, Math.sin(a) * 0.56);
        triGroup.add(mini);
      }
      coreMesh = triGroup;
    }
    group.add(coreMesh);

    // Dual counter-rotating orbital prism rings for unmistakable readability
    const ringMat = isInvuln ? this.invulnRingMat : this.tripletRingMat;
    const ringA = new THREE.Mesh(this.powerupRingGeo, ringMat);
    ringA.rotation.x = Math.PI * 0.36;
    group.add(ringA);

    const ringB = new THREE.Mesh(this.powerupRingGeo, ringMat);
    ringB.scale.setScalar(0.78);
    ringB.rotation.x = -Math.PI * 0.36;
    ringB.rotation.y = Math.PI * 0.4;
    group.add(ringB);

    // Glowing floor target halo on the track so the exact pickup lane is crystal clear from afar
    const groundHalo = new THREE.Mesh(this.powerupGroundHaloGeo, ringMat);
    groundHalo.rotation.x = Math.PI / 2;
    groundHalo.position.y = -0.92;
    group.add(groundHalo);

    // Tall luminous additive light beacon column so players spot powerups well ahead
    const beaconMesh = new THREE.Mesh(
      this.powerupBeaconGeo,
      isInvuln ? this.invulnBeaconMat : this.tripletBeaconMat
    );
    beaconMesh.position.y = 1.45;
    group.add(beaconMesh);

    const phase = Math.random() * Math.PI * 2;
    group.position.set(getSubLaneWorldX(lane, subLane), 1.02, z);
    this.obstacleGroup.add(group);

    this.powerups.push({
      id: this.nextId++,
      kind,
      lane,
      subLane,
      z,
      mesh: group,
      coreMesh,
      ringA,
      ringB,
      beaconMesh,
      phase,
      collected: false,
    });
  }

  private spawnStageReward(safeA: number, safeB: number, z: number, spacing: number): void {
    if (this.waveCount >= this.nextPowerupWave) {
      const kind = this.nextPowerupKind;
      this.nextPowerupKind = kind === 'triplet' ? 'invulnerability' : 'triplet';
      this.nextPowerupWave = this.waveCount === 2 ? 5 : this.waveCount + 4;
      const pLane: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      this.createPrismPowerup(kind, pLane, pLane === 'A' ? safeA : safeB, z - spacing * 0.25);
    } else if (Math.random() < 0.8) {
      this.createScoreCrystal('A', safeA, z - spacing * 0.22);
      this.createScoreCrystal('B', safeB, z - spacing * 0.22);
    }
  }

  // Stage 1 (Neon Prism Factory): Synchronized Laser Gates requiring coordinated safe-slot alignment
  private spawnFactoryLaserGateWave(z: number, spacing: number): void {
    const pairs: Array<[number, number]> = [
      [1, -1], // Both inner
      [-1, 1], // Both outer
      [0, 0],  // Both center
      [-1, -1], // Both left
      [1, 1],  // Both right
    ];
    const [safeA, safeB] = pairs[Math.floor(Math.random() * pairs.length)];
    for (const s of [-1, 0, 1]) {
      if (s !== safeA) this.createFactoryLaserGate('A', s, z);
      if (s !== safeB) this.createFactoryLaserGate('B', s, z);
    }
    this.spawnStageReward(safeA, safeB, z, spacing);
    this.waves.push({ z, isDualGapPass: true, scored: false });
  }

  // Stage 1 (Neon Prism Factory): Shifting Conveyor / Piston Barriers
  private spawnPistonBarrierWave(z: number, speedScale: number, spacing: number): void {
    const basePhase = Math.random() * Math.PI * 2;
    const speed = (2.65 + Math.random() * 0.55) * speedScale;
    this.createSlidingBarrier('A', z, speed, basePhase);
    this.createSlidingBarrier('B', z, speed, basePhase + Math.PI);
    const safeSub = [-1, 0, 1][Math.floor(Math.random() * 3)];
    this.spawnStageReward(safeSub, -safeSub, z, spacing);
    this.waves.push({ z, isDualGapPass: false, scored: false });
  }

  // Stage 2 (Gravity Rift Canyon): Paired Push/Pull Gravity Anomalies + crystal wall test
  private spawnGravityRiftPairWave(z: number, spacing: number): void {
    const firstMode: GravityWellMode = Math.random() < 0.5 ? 'pull' : 'push';
    const secondMode: GravityWellMode = firstMode === 'pull' ? 'push' : 'pull';
    this.createGravityWell(firstMode, z + spacing * 0.16);
    this.createGravityWell(secondMode, z - spacing * 0.34);

    // Place a fair crystal gate between the paired anomalies
    const safeA = firstMode === 'pull' ? 1 : -1;
    const safeB = firstMode === 'pull' ? -1 : 1;
    for (const s of [-1, 0, 1]) {
      if (s !== safeA && Math.random() < 0.7) this.createWall('A', s, z - spacing * 0.08);
      if (s !== safeB && Math.random() < 0.7) this.createWall('B', s, z - spacing * 0.08);
    }
    this.spawnStageReward(safeA, safeB, z, spacing);
    this.waves.push({ z, isDualGapPass: true, scored: false });
  }

  // Stage 2 (Gravity Rift Canyon): Staggered Crystal-Wall Corridors (two-row zig-zagging corridor)
  private spawnStaggeredCorridorWave(z: number, spacing: number): void {
    const firstInner = Math.random() < 0.5;
    const safeA1 = firstInner ? 1 : -1;
    const safeB1 = firstInner ? -1 : 1;
    const safeA2 = -safeA1;
    const safeB2 = -safeB1;

    for (const s of [-1, 0, 1]) {
      if (s !== safeA1) this.createWall('A', s, z);
      if (s !== safeB1) this.createWall('B', s, z - 2.1);
    }
    const row2Z = z - Math.max(5.8, spacing * 0.48);
    for (const s of [-1, 0, 1]) {
      if (s !== safeA2) this.createWall('A', s, row2Z);
      if (s !== safeB2) this.createWall('B', s, row2Z - 2.1);
    }
    this.spawnStageReward(safeA2, safeB2, row2Z, spacing);
    this.waves.push({ z: row2Z, isDualGapPass: true, scored: false });
  }

  // Stage 3 (Shatterglass Citadel): Crystalline Mirror Barriers
  private spawnMirrorBarrierWave(z: number, spacing: number): void {
    const pairs: Array<[number, number]> = [
      [-1, 1],
      [0, 0],
      [1, -1],
    ];
    const [safeA, safeB] = pairs[Math.floor(Math.random() * pairs.length)];
    for (const s of [-1, 0, 1]) {
      if (s !== safeA) this.createMirrorBarrier('A', s, z);
      if (s !== safeB) this.createMirrorBarrier('B', s, z);
    }
    this.spawnStageReward(safeA, safeB, z, spacing);
    this.waves.push({ z, isDualGapPass: true, scored: false });
  }

  // Stage 3 (Shatterglass Citadel): High-Speed Rotating Prism Hazards
  private spawnFastPrismRotorWave(z: number, speedScale: number, spacing: number): void {
    const basePhase = Math.random() * Math.PI * 2;
    const rotSpeed = (2.85 + Math.random() * 0.65) * speedScale;
    this.createRotatingBarrier('A', z, rotSpeed, basePhase);
    this.createRotatingBarrier('B', z, -rotSpeed, basePhase + Math.PI * 0.5);
    const safeSub = [-1, 0, 1][Math.floor(Math.random() * 3)];
    this.spawnStageReward(safeSub, -safeSub, z, spacing);
    this.waves.push({ z, isDualGapPass: false, scored: false });
  }

  private createFactoryLaserGate(lane: 'A' | 'B', subLane: number, z: number): void {
    const group = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(this.laserPostGeo, this.barrierFrameMat);
      post.position.set(side * 0.45, 0.69, 0);
      post.castShadow = true;
      group.add(post);
    }
    for (const by of [0.32, 0.72, 1.12]) {
      const beam = new THREE.Mesh(this.laserBeamGeo, this.factoryLaserMat);
      beam.position.y = by;
      group.add(beam);
    }
    const topCap = new THREE.Mesh(this.wallCapGeo, this.barrierFrameMat);
    topCap.position.y = 1.38;
    group.add(topCap);

    group.position.set(getSubLaneWorldX(lane, subLane), 0, z);
    this.obstacleGroup.add(group);
    this.walls.push({
      id: this.nextId++,
      lane,
      subLane,
      z,
      mesh: group,
      smashed: false,
      colorHex: 0xff4838,
    });
  }

  private createMirrorBarrier(lane: 'A' | 'B', subLane: number, z: number): void {
    const group = new THREE.Group();
    const pane = new THREE.Mesh(this.mirrorPaneGeo, this.mirrorGlassMat);
    pane.position.y = 0.74;
    pane.castShadow = true;
    group.add(pane);

    const topRim = new THREE.Mesh(this.mirrorRimGeo, this.mirrorFrameMat);
    topRim.position.y = 1.5;
    group.add(topRim);

    const botRim = new THREE.Mesh(this.mirrorRimGeo, this.mirrorFrameMat);
    botRim.position.y = 0.05;
    group.add(botRim);

    group.position.set(getSubLaneWorldX(lane, subLane), 0, z);
    this.obstacleGroup.add(group);
    this.walls.push({
      id: this.nextId++,
      lane,
      subLane,
      z,
      mesh: group,
      smashed: false,
      colorHex: 0x8ef8ff,
    });
  }

  public removeWall(wall: ObstacleWall): void {
    wall.smashed = true;
    this.obstacleGroup.remove(wall.mesh);
  }

  public removeMovingBarrier(barrier: MovingBarrier): void {
    barrier.smashed = true;
    this.obstacleGroup.remove(barrier.mesh);
  }

  public removeStickyTile(tile: StickyTile): void {
    tile.triggered = true;
    this.obstacleGroup.remove(tile.mesh);
  }

  public removeCrystal(crystal: ScoreCrystal): void {
    crystal.collected = true;
    this.obstacleGroup.remove(crystal.mesh);
  }

  public removePowerup(powerup: PrismPowerup): void {
    powerup.collected = true;
    this.obstacleGroup.remove(powerup.mesh);
  }
}
