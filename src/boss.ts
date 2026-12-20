import * as THREE from 'three';
import { getSubLaneWorldX } from './course';
import type { BossPhase } from './types';

export interface BossUpdateCallbacks {
  onWarningStart: (encounterNum: number) => void;
  onBeamFire: () => void;
  onSweepFire: () => void;
  onRetreatStart: (smashed: boolean) => void;
  onPlayerBeamHit: (lane: 'A' | 'B', hitPos: THREE.Vector3) => void;
  onShieldDeflect: (lane: 'A' | 'B', hitPos: THREE.Vector3) => void;
  onSweepLaserSmash: (hitPos: THREE.Vector3, lane?: 'A' | 'B') => void;
  onSweepNearMiss?: (lane: 'A' | 'B') => void;
  onVolleySurvived?: (kind: 'crisscross' | 'targeted', isFinalVolley: boolean) => void;
  onBossSmashed: (corePos: THREE.Vector3) => void;
}

interface LaneTargetSlot {
  lane: 'A' | 'B';
  subLane: number;
  floorZone: THREE.Mesh;
  telegraphBeam: THREE.Mesh;
  fireBeam: THREE.Mesh;
  impactRing: THREE.Mesh;
}

interface SweepLaserSlot {
  emitterSide: -1 | 1; // -1 = left wing pod, +1 = right wing pod
  startX: number;
  endX: number;
  startZ: number;
  endZ: number;
  hitX: number;
  prevX: number;
  prevZ: number;
  currentX: number;
  currentZ: number;
  smashed: boolean;
  nearMissCheckedA: boolean;
  nearMissCheckedB: boolean;
  telegraphBeam: THREE.Mesh;
  telegraphFloor: THREE.Mesh;
  fireBeamOuter: THREE.Mesh;
  fireBeamCore: THREE.Mesh;
  impactRing: THREE.Mesh;
  impactHalo: THREE.Mesh;
}

type VolleyKind = 'targeted' | 'crisscross';
type SweepPattern = 'wide_x' | 'scissor_x';

// Tuned high-intensity boss chase frequency & thrilling swoop pacing
const FIRST_BOSS_INTERVAL = 5.8; // seconds of play before first boss chase
const BASE_NEXT_BOSS_INTERVAL = 9.4; // snappier interval between encounters (scales down with level/distance)
const MIN_BOSS_INTERVAL = 5.4; // thrilling floor interval at high levels/distance
const BASE_WARNING_DURATION = 1.45; // crisp warning banner + flashing vignette before rapid swoop
const MIN_WARNING_DURATION = 1.05;
const TELEGRAPH_DURATION = 0.82;
const SWEEP_TELEGRAPH_DURATION = 0.66;
const FIRE_DURATION = 0.50;
const BASE_SWEEP_DURATION = 1.06;
const MIN_SWEEP_DURATION = 0.74;
const RECOVER_DURATION = 0.28;
const RETREAT_DURATION = 1.05;
const BASE_VOLLEYS_PER_ENCOUNTER = 4;
const MAX_VOLLEYS_PER_ENCOUNTER = 5;

const SWEEP_SPAN_X = 4.35; // Sweeps cleanly across both tracks (Lane A: -3.57..-1.33, Lane B: +1.33..+3.57)
const SWEEP_SCISSOR_X = 3.25; // Cross-track scissor origin for dramatic X-lattice sweeps
const SWEEP_START_Z = -15.2;
const SWEEP_END_Z = 3.2;
const SWEEP_HIT_T = (0 - SWEEP_START_Z) / (SWEEP_END_Z - SWEEP_START_Z); // progress where beam crosses z = 0
const UP_AXIS = new THREE.Vector3(0, 1, 0);

export class MechanicalPrismBoss {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly coreMesh: THREE.Mesh;
  private readonly coreMat: THREE.MeshPhysicalMaterial;
  private readonly innerRing: THREE.Group;
  private readonly outerRing: THREE.Group;
  private readonly wingLeft: THREE.Group;
  private readonly wingRight: THREE.Group;
  private readonly wingChargeLeft: THREE.Mesh;
  private readonly wingChargeRight: THREE.Mesh;
  private readonly slamBarrierGroup: THREE.Group;
  private readonly hazardGroup = new THREE.Group();
  private readonly sweepGroup = new THREE.Group();
  private readonly crossFlareMesh: THREE.Mesh;
  private readonly crossRingMesh: THREE.Mesh;

  // Reusable scratch vectors for zero-allocation 3D beam aiming
  private readonly tmpStart = new THREE.Vector3();
  private readonly tmpEnd = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  // Up to 4 simultaneous lane hazard slots (2 on Lane A, 2 on Lane B), always leaving a mirrored safe pair
  private readonly slots: LaneTargetSlot[] = [];
  // 2 crisscrossing sweeping laser beams that sweep across both tracks
  private readonly sweepSlots: SweepLaserSlot[] = [];

  private phase: BossPhase = 'idle';
  private phaseTimer = 0;
  private currentWarningDuration = BASE_WARNING_DURATION;
  private nextSpawnTimer = FIRST_BOSS_INTERVAL;
  private encounters = 0;
  private volleysThisEncounter = BASE_VOLLEYS_PER_ENCOUNTER;
  private volleyIndex = 0;
  private volleyKind: VolleyKind = 'crisscross';
  private sweepPattern: SweepPattern = 'wide_x';
  private volleySubPhase: 'telegraph' | 'fire' | 'recover' = 'telegraph';
  private volleyTimer = 0;
  private volleyTelegraphDuration = SWEEP_TELEGRAPH_DURATION;
  private sweepDuration = BASE_SWEEP_DURATION;
  private sweepElapsed = 0;
  private activeTargets: Array<{ lane: 'A' | 'B'; subLane: number }> = [];
  private slamChargeActive = false;
  private hitSmashedThisEncounter = false;
  private beamHitCooldown = 0;

  // Shared materials for smooth uniform/opacity animation without reallocations
  private readonly telegraphFloorMat: THREE.MeshBasicMaterial;
  private readonly telegraphBeamMat: THREE.MeshBasicMaterial;
  private readonly fireBeamMat: THREE.MeshBasicMaterial;
  private readonly impactRingMat: THREE.MeshBasicMaterial;

  // Sweeping laser materials
  private readonly wingChargeMat: THREE.MeshBasicMaterial;
  private readonly sweepTeleBeamMat: THREE.MeshBasicMaterial;
  private readonly sweepTeleFloorMat: THREE.MeshBasicMaterial;
  private readonly sweepOuterMatA: THREE.MeshBasicMaterial;
  private readonly sweepOuterMatB: THREE.MeshBasicMaterial;
  private readonly sweepCoreMat: THREE.MeshBasicMaterial;
  private readonly sweepRingMat: THREE.MeshBasicMaterial;
  private readonly sweepHaloMat: THREE.MeshBasicMaterial;
  private readonly crossFlareMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    // Armored dark-prism metallic material
    const armorMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b0e36,
      emissive: 0x3b1268,
      emissiveIntensity: 0.62,
      roughness: 0.14,
      metalness: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.85,
      envMapIntensity: 1.8,
    });

    const bladeMat = new THREE.MeshPhysicalMaterial({
      color: 0xff2878,
      emissive: 0xff1c58,
      emissiveIntensity: 1.75,
      roughness: 0.06,
      metalness: 0.35,
      clearcoat: 1.0,
      iridescence: 1.0,
      envMapIntensity: 1.9,
    });

    const goldAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe45e,
      emissive: 0xff9d1a,
      emissiveIntensity: 1.55,
      roughness: 0.08,
      metalness: 0.65,
      clearcoat: 1.0,
    });

    // 1. Central Giant Faceted Mechanical Prism Core
    this.coreMat = new THREE.MeshPhysicalMaterial({
      color: 0xff3288,
      emissive: 0xff1654,
      emissiveIntensity: 1.9,
      roughness: 0.04,
      metalness: 0.25,
      clearcoat: 1.0,
      iridescence: 1.0,
      envMapIntensity: 2.0,
    });
    const coreGeo = new THREE.OctahedronGeometry(1.45, 0);
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreMesh.scale.set(1.05, 1.38, 1.05);
    this.bodyGroup.add(this.coreMesh);

    // Armored hexagonal collar & dorsal crown plates framing the prism core
    const collarGeo = new THREE.CylinderGeometry(1.85, 1.55, 0.55, 6);
    const collar = new THREE.Mesh(collarGeo, armorMat);
    collar.position.y = 0.85;
    this.bodyGroup.add(collar);

    const chinGeo = new THREE.ConeGeometry(1.35, 1.4, 6);
    const chin = new THREE.Mesh(chinGeo, armorMat);
    chin.rotation.x = Math.PI;
    chin.position.y = -1.35;
    this.bodyGroup.add(chin);

    // Menacing glowing visor eye slit on front of the core
    const visorGeo = new THREE.BoxGeometry(1.75, 0.28, 0.48);
    const visor = new THREE.Mesh(visorGeo, goldAccentMat);
    visor.position.set(0, 0.12, 1.18);
    this.bodyGroup.add(visor);

    // 2. Inner & Outer Counter-Rotating Mechanical Gyro-Rings with Prism Blades
    this.innerRing = new THREE.Group();
    const innerTorus = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.14, 12, 36), armorMat);
    this.innerRing.add(innerTorus);
    const smallBladeGeo = new THREE.ConeGeometry(0.28, 1.15, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(smallBladeGeo, bladeMat);
      blade.position.set(Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0);
      blade.rotation.z = a - Math.PI / 2;
      this.innerRing.add(blade);
    }
    this.bodyGroup.add(this.innerRing);

    this.outerRing = new THREE.Group();
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 12, 48), goldAccentMat);
    this.outerRing.add(outerTorus);
    const finGeo = new THREE.BoxGeometry(0.42, 0.92, 0.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, armorMat);
      fin.position.set(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0);
      fin.rotation.z = a;
      this.outerRing.add(fin);
    }
    this.outerRing.rotation.x = 0.32;
    this.bodyGroup.add(this.outerRing);

    // 3. Twin Wing Emitter Pods aligned over Lane A and Lane B
    this.wingChargeMat = new THREE.MeshBasicMaterial({
      color: 0xfff2a6,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chargeOrbGeo = new THREE.SphereGeometry(0.46, 12, 10);

    const buildWingPod = (side: -1 | 1): { pod: THREE.Group; chargeOrb: THREE.Mesh } => {
      const pod = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.55), armorMat);
      arm.position.set(side * 1.1, 0.35, 0);
      arm.rotation.z = -side * 0.22;
      pod.add(arm);

      const housing = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), armorMat);
      housing.position.set(side * 2.45, -0.15, 0.35);
      housing.scale.set(0.95, 1.25, 1.1);
      pod.add(housing);

      const emitter = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 6), bladeMat);
      emitter.rotation.x = Math.PI;
      emitter.position.set(side * 2.45, -0.92, 0.35);
      pod.add(emitter);

      const chargeOrb = new THREE.Mesh(chargeOrbGeo, this.wingChargeMat);
      chargeOrb.position.set(side * 2.45, -1.25, 0.35);
      chargeOrb.visible = false;
      pod.add(chargeOrb);

      return { pod, chargeOrb };
    };

    const leftBuilt = buildWingPod(-1);
    const rightBuilt = buildWingPod(1);
    this.wingLeft = leftBuilt.pod;
    this.wingRight = rightBuilt.pod;
    this.wingChargeLeft = leftBuilt.chargeOrb;
    this.wingChargeRight = rightBuilt.chargeOrb;
    this.bodyGroup.add(this.wingLeft);
    this.bodyGroup.add(this.wingRight);

    // 4. Lower Slam Barrier / Core Shield shown when boss swoops low for a Merge-Smash counterattack
    this.slamBarrierGroup = new THREE.Group();
    const barrierBeam = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.58, 0.48),
      bladeMat
    );
    barrierBeam.position.set(0, -1.85, 0.85);
    this.slamBarrierGroup.add(barrierBeam);
    const barrierCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), goldAccentMat);
    barrierCore.position.set(0, -1.85, 1.12);
    this.slamBarrierGroup.add(barrierCore);
    this.slamBarrierGroup.visible = false;
    this.bodyGroup.add(this.slamBarrierGroup);

    this.root.add(this.bodyGroup);
    this.root.position.set(0, 14.5, -46);
    this.root.visible = false;
    scene.add(this.root);

    // 5. Targeted Lane Hazard Telegraph & Laser Beam Pool (4 slots)
    this.telegraphFloorMat = new THREE.MeshBasicMaterial({
      color: 0xff3b5c,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.telegraphBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffb83b,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireBeamMat = new THREE.MeshBasicMaterial({
      color: 0xff2878,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const floorGeo = new THREE.PlaneGeometry(1.08, 19.0);
    const teleBeamGeo = new THREE.CylinderGeometry(0.12, 0.24, 1.0, 10, 1, true);
    const fireBeamGeo = new THREE.CylinderGeometry(0.36, 0.56, 1.0, 14, 1, true);
    const ringGeo = new THREE.TorusGeometry(0.68, 0.095, 10, 28);

    for (let i = 0; i < 4; i++) {
      const floorZone = new THREE.Mesh(floorGeo, this.telegraphFloorMat);
      floorZone.rotation.x = -Math.PI / 2;
      floorZone.position.set(0, 0.06, -6.5);
      floorZone.visible = false;
      this.hazardGroup.add(floorZone);

      const telegraphBeam = new THREE.Mesh(teleBeamGeo, this.telegraphBeamMat);
      telegraphBeam.visible = false;
      this.hazardGroup.add(telegraphBeam);

      const fireBeam = new THREE.Mesh(fireBeamGeo, this.fireBeamMat);
      fireBeam.visible = false;
      this.hazardGroup.add(fireBeam);

      const impactRing = new THREE.Mesh(ringGeo, this.impactRingMat);
      impactRing.rotation.x = Math.PI / 2;
      impactRing.position.set(0, 0.14, 0);
      impactRing.visible = false;
      this.hazardGroup.add(impactRing);

      this.slots.push({
        lane: i < 2 ? 'A' : 'B',
        subLane: 0,
        floorZone,
        telegraphBeam,
        fireBeam,
        impactRing,
      });
    }

    this.hazardGroup.visible = false;
    scene.add(this.hazardGroup);

    // 6. Crisscrossing Sweeping Laser Beams Pool (2 angled sweeping beams crossing both tracks)
    this.sweepTeleBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe85e,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sweepTeleFloorMat = new THREE.MeshBasicMaterial({
      color: 0xffd04d,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sweepOuterMatA = new THREE.MeshBasicMaterial({
      color: 0xff1e8e,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sweepOuterMatB = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sweepCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sweepRingMat = new THREE.MeshBasicMaterial({
      color: 0xfff07a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sweepHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff62d8,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.crossFlareMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const sweepTeleGeo = new THREE.CylinderGeometry(0.085, 0.16, 1.0, 8, 1, true);
    const sweepFloorGeo = new THREE.PlaneGeometry(0.56, 1.0);
    const sweepOuterGeo = new THREE.CylinderGeometry(0.30, 0.46, 1.0, 12, 1, true);
    const sweepCoreGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.0, 10, 1, true);
    const sweepRingGeo = new THREE.TorusGeometry(0.68, 0.12, 10, 24);
    const sweepHaloGeo = new THREE.RingGeometry(0.74, 1.22, 24);

    for (let i = 0; i < 2; i++) {
      const emitterSide: -1 | 1 = i === 0 ? -1 : 1;
      const telegraphBeam = new THREE.Mesh(sweepTeleGeo, this.sweepTeleBeamMat);
      telegraphBeam.visible = false;
      this.sweepGroup.add(telegraphBeam);

      const telegraphFloor = new THREE.Mesh(sweepFloorGeo, this.sweepTeleFloorMat);
      telegraphFloor.rotation.x = -Math.PI / 2;
      telegraphFloor.position.set(0, 0.08, -5.5);
      telegraphFloor.visible = false;
      this.sweepGroup.add(telegraphFloor);

      const fireBeamOuter = new THREE.Mesh(
        sweepOuterGeo,
        i === 0 ? this.sweepOuterMatA : this.sweepOuterMatB
      );
      fireBeamOuter.visible = false;
      this.sweepGroup.add(fireBeamOuter);

      const fireBeamCore = new THREE.Mesh(sweepCoreGeo, this.sweepCoreMat);
      fireBeamCore.visible = false;
      this.sweepGroup.add(fireBeamCore);

      const impactRing = new THREE.Mesh(sweepRingGeo, this.sweepRingMat);
      impactRing.rotation.x = Math.PI / 2;
      impactRing.position.set(0, 0.15, 0);
      impactRing.visible = false;
      this.sweepGroup.add(impactRing);

      const impactHalo = new THREE.Mesh(sweepHaloGeo, this.sweepHaloMat);
      impactHalo.rotation.x = -Math.PI / 2;
      impactHalo.position.set(0, 0.10, 0);
      impactHalo.visible = false;
      this.sweepGroup.add(impactHalo);

      this.sweepSlots.push({
        emitterSide,
        startX: -SWEEP_SPAN_X,
        endX: SWEEP_SPAN_X,
        startZ: SWEEP_START_Z,
        endZ: SWEEP_END_Z,
        hitX: 0,
        prevX: -SWEEP_SPAN_X,
        prevZ: SWEEP_START_Z,
        currentX: -SWEEP_SPAN_X,
        currentZ: SWEEP_START_Z,
        smashed: false,
        nearMissCheckedA: false,
        nearMissCheckedB: false,
        telegraphBeam,
        telegraphFloor,
        fireBeamOuter,
        fireBeamCore,
        impactRing,
        impactHalo,
      });
    }

    // Crisscross X-intersection plasma spark & shock ring when the two beams cross in mid-sweep
    this.crossFlareMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), this.crossFlareMat);
    this.crossFlareMesh.visible = false;
    this.sweepGroup.add(this.crossFlareMesh);

    this.crossRingMesh = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.12, 10, 28), this.sweepRingMat);
    this.crossRingMesh.rotation.x = Math.PI / 2;
    this.crossRingMesh.visible = false;
    this.sweepGroup.add(this.crossRingMesh);

    this.sweepGroup.visible = false;
    scene.add(this.sweepGroup);
  }

  public reset(): void {
    this.phase = 'idle';
    this.phaseTimer = 0;
    this.currentWarningDuration = BASE_WARNING_DURATION;
    this.nextSpawnTimer = FIRST_BOSS_INTERVAL;
    this.encounters = 0;
    this.volleysThisEncounter = BASE_VOLLEYS_PER_ENCOUNTER;
    this.volleyIndex = 0;
    this.volleyKind = 'crisscross';
    this.sweepPattern = 'wide_x';
    this.volleySubPhase = 'telegraph';
    this.volleyTimer = 0;
    this.volleyTelegraphDuration = SWEEP_TELEGRAPH_DURATION;
    this.sweepDuration = BASE_SWEEP_DURATION;
    this.sweepElapsed = 0;
    this.activeTargets = [];
    this.slamChargeActive = false;
    this.hitSmashedThisEncounter = false;
    this.beamHitCooldown = 0;

    this.root.visible = false;
    this.root.position.set(0, 14.5, -46);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.slamBarrierGroup.visible = false;
    this.hideAllHazards();
  }

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  public getPhase(): BossPhase {
    return this.phase;
  }

  public getEncounters(): number {
    return this.encounters;
  }

  public isSlamSwooping(): boolean {
    return this.phase === 'attack' && this.slamChargeActive;
  }

  public isSweepActive(): boolean {
    return (
      this.phase === 'attack' &&
      this.volleyKind === 'crisscross' &&
      this.volleySubPhase === 'fire'
    );
  }

  public getVolleyProgressLabel(): string {
    if (this.phase === 'warning') return 'PRISM TITAN SWOOPING IN!';
    if (this.phase === 'retreat') return this.hitSmashedThisEncounter ? 'BOSS SHATTERED!' : 'BOSS RETREATING';
    if (this.phase === 'attack') {
      if (this.slamChargeActive) return 'CORE SWOOP! MERGE-SMASH!';
      if (this.volleyKind === 'crisscross') {
        if (this.volleySubPhase === 'telegraph') {
          return this.sweepPattern === 'scissor_x'
            ? 'SCISSOR LASERS LOCKING!'
            : 'CRISSCROSS LASERS LOCKING!';
        }
        return this.sweepPattern === 'scissor_x'
          ? 'SCISSOR X-BEAMS · WEAVE!'
          : 'CRISSCROSS LASERS · WEAVE!';
      }
      return `PRISM BOSS · VOLLEY ${this.volleyIndex + 1}/${this.volleysThisEncounter}`;
    }
    return '';
  }

  public triggerEncounter(callbacks: BossUpdateCallbacks, level = 1, distance = 0): void {
    if (this.phase !== 'idle') return;
    this.encounters++;
    this.phase = 'warning';
    const scaleTrim = Math.min(0.4, (level - 1) * 0.024 + Math.floor(distance / 220) * 0.035 + (this.encounters - 1) * 0.04);
    this.currentWarningDuration = Math.max(MIN_WARNING_DURATION, BASE_WARNING_DURATION - scaleTrim);
    this.phaseTimer = this.currentWarningDuration;
    this.volleysThisEncounter = this.encounters >= 2 || level >= 4 ? MAX_VOLLEYS_PER_ENCOUNTER : BASE_VOLLEYS_PER_ENCOUNTER;
    this.volleyIndex = 0;
    this.hitSmashedThisEncounter = false;
    this.slamChargeActive = false;
    this.beamHitCooldown = 0;

    this.root.visible = true;
    this.root.position.set(0, 17.5, -56);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.slamBarrierGroup.visible = false;
    this.hideAllHazards();
    callbacks.onWarningStart(this.encounters);
  }

  private hideAllHazards(): void {
    this.wingChargeLeft.visible = false;
    this.wingChargeRight.visible = false;
    this.hazardGroup.visible = false;
    for (const s of this.slots) {
      s.floorZone.visible = false;
      s.telegraphBeam.visible = false;
      s.fireBeam.visible = false;
      s.impactRing.visible = false;
    }
    this.sweepGroup.visible = false;
    this.crossFlareMesh.visible = false;
    this.crossRingMesh.visible = false;
    for (const sw of this.sweepSlots) {
      sw.telegraphBeam.visible = false;
      sw.telegraphFloor.visible = false;
      sw.fireBeamOuter.visible = false;
      sw.fireBeamCore.visible = false;
      sw.impactRing.visible = false;
      sw.impactHalo.visible = false;
    }
  }

  private orientBeamFromPod(
    beam: THREE.Mesh,
    podSide: -1 | 1,
    targetX: number,
    targetZ: number,
    radiusScale: number
  ): void {
    const wingBob = podSide === -1 ? this.wingLeft.position.y : this.wingRight.position.y;
    this.tmpStart.set(
      this.root.position.x + podSide * 2.45,
      this.root.position.y - 1.12 + wingBob,
      this.root.position.z + 0.35
    );
    this.tmpEnd.set(targetX, 0.08, targetZ);

    this.tmpDir.subVectors(this.tmpEnd, this.tmpStart);
    const len = Math.max(0.1, this.tmpDir.length());
    this.tmpDir.divideScalar(len);

    beam.position.addVectors(this.tmpStart, this.tmpEnd).multiplyScalar(0.5);
    beam.scale.set(radiusScale, len, radiusScale);
    beam.quaternion.setFromUnitVectors(UP_AXIS, this.tmpDir);
  }

  private orientFloorStrip(
    strip: THREE.Mesh,
    startX: number,
    startZ: number,
    endX: number,
    endZ: number
  ): void {
    const dx = endX - startX;
    const dz = endZ - startZ;
    const len = Math.max(0.5, Math.hypot(dx, dz));
    strip.position.set((startX + endX) * 0.5, 0.08, (startZ + endZ) * 0.5);
    strip.scale.set(1, len, 1);
    // PlaneGeometry rotated by -PI/2 on X lies in XZ with local +Y pointing along -Z
    strip.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, -dz));
  }

  private startNextVolley(level: number, distance: number): void {
    this.hideAllHazards();

    // High-energy mix of crisscrossing sweeping lasers & targeted lane volleys:
    // Volleys 0, 2, 3+ use alternating Wide-X and Scissor-X crisscrossing sweeps;
    // Volley 1 uses a crisp Targeted Lane Beam volley; Final volley triggers Low Core Swoop + fast Crisscross!
    this.slamChargeActive = this.volleyIndex === this.volleysThisEncounter - 1;
    this.slamBarrierGroup.visible = this.slamChargeActive;
    this.volleyKind = this.volleyIndex === 1 ? 'targeted' : 'crisscross';

    const intensityBoost = Math.min(
      0.45,
      (this.encounters - 1) * 0.075 + (level - 1) * 0.018 + Math.floor(distance / 240) * 0.025
    );

    if (this.volleyKind === 'crisscross') {
      // Alternate between Wide-X (outer-to-opposite-track) and Scissor-X (cross-track scissor sweep)
      this.sweepPattern = (this.volleyIndex + this.encounters) % 2 === 0 ? 'wide_x' : 'scissor_x';

      // Always slice through a mirrored sub-lane pair at z = 0 so both Solo (Mirrored) and 2P Co-op
      // players have 2 fair safe sub-lanes on each track to weave into OR Merge-Smash through!
      const subLaneChoices = [-1, 0, 1];
      const targetSubA = subLaneChoices[(this.volleyIndex + this.encounters + Math.floor(Math.random() * 3)) % 3];
      const targetSubB = -targetSubA;
      const hitXA = getSubLaneWorldX('A', targetSubA);
      const hitXB = getSubLaneWorldX('B', targetSubB);

      let start0X: number;
      let hit0X: number;
      let start1X: number;
      let hit1X: number;

      if (this.sweepPattern === 'wide_x') {
        // Beam 0 (left wing pod): starts far-left (-SWEEP_SPAN_X) and sweeps across both tracks to Lane B (hitXB, 0)
        start0X = -SWEEP_SPAN_X;
        hit0X = hitXB;
        // Beam 1 (right wing pod): starts far-right (+SWEEP_SPAN_X) and sweeps across both tracks to Lane A (hitXA, 0)
        start1X = SWEEP_SPAN_X;
        hit1X = hitXA;
      } else {
        // Scissor-X: Left wing pod starts over Lane B (+SWEEP_SCISSOR_X) and slices diagonally back to Lane A (hitXA, 0);
        // Right wing pod starts over Lane A (-SWEEP_SCISSOR_X) and slices diagonally back to Lane B (hitXB, 0).
        start0X = SWEEP_SCISSOR_X;
        hit0X = hitXA;
        start1X = -SWEEP_SCISSOR_X;
        hit1X = hitXB;
      }

      const end0X = start0X + (hit0X - start0X) / SWEEP_HIT_T;
      const end1X = start1X + (hit1X - start1X) / SWEEP_HIT_T;

      this.sweepSlots[0].emitterSide = -1;
      this.sweepSlots[0].startX = start0X;
      this.sweepSlots[0].endX = end0X;
      this.sweepSlots[0].startZ = SWEEP_START_Z;
      this.sweepSlots[0].endZ = SWEEP_END_Z;
      this.sweepSlots[0].hitX = hit0X;
      this.sweepSlots[0].prevX = start0X;
      this.sweepSlots[0].prevZ = SWEEP_START_Z;
      this.sweepSlots[0].currentX = start0X;
      this.sweepSlots[0].currentZ = SWEEP_START_Z;
      this.sweepSlots[0].smashed = false;
      this.sweepSlots[0].nearMissCheckedA = false;
      this.sweepSlots[0].nearMissCheckedB = false;

      this.sweepSlots[1].emitterSide = 1;
      this.sweepSlots[1].startX = start1X;
      this.sweepSlots[1].endX = end1X;
      this.sweepSlots[1].startZ = SWEEP_START_Z;
      this.sweepSlots[1].endZ = SWEEP_END_Z;
      this.sweepSlots[1].hitX = hit1X;
      this.sweepSlots[1].prevX = start1X;
      this.sweepSlots[1].prevZ = SWEEP_START_Z;
      this.sweepSlots[1].currentX = start1X;
      this.sweepSlots[1].currentZ = SWEEP_START_Z;
      this.sweepSlots[1].smashed = false;
      this.sweepSlots[1].nearMissCheckedA = false;
      this.sweepSlots[1].nearMissCheckedB = false;

      this.volleySubPhase = 'telegraph';
      this.volleyTelegraphDuration = Math.max(0.48, SWEEP_TELEGRAPH_DURATION - intensityBoost * 0.42);
      this.volleyTimer = this.volleyTelegraphDuration;
      // Final slam swoop volley sweeps even faster for a thrilling climax!
      const slamSpeedup = this.slamChargeActive ? 0.14 : 0;
      this.sweepDuration = Math.max(MIN_SWEEP_DURATION, BASE_SWEEP_DURATION - intensityBoost * 0.78 - slamSpeedup);
      this.sweepElapsed = 0;

      this.wingChargeLeft.visible = true;
      this.wingChargeRight.visible = true;
      this.sweepGroup.visible = true;
      for (const sw of this.sweepSlots) {
        this.orientBeamFromPod(sw.telegraphBeam, sw.emitterSide, sw.startX, sw.startZ, 1.0);
        sw.telegraphBeam.visible = true;
        this.orientFloorStrip(sw.telegraphFloor, sw.startX, sw.startZ, sw.endX, sw.endZ);
        sw.telegraphFloor.visible = true;
        sw.fireBeamOuter.visible = false;
        sw.fireBeamCore.visible = false;
        sw.impactRing.position.set(sw.hitX, 0.16, 0);
        sw.impactRing.scale.setScalar(0.85);
        sw.impactRing.visible = true;
        sw.impactHalo.position.set(sw.hitX, 0.10, 0);
        sw.impactHalo.scale.setScalar(0.8);
        sw.impactHalo.visible = true;
      }
      return;
    }

    // Targeted Lane Volley: always guarantee at least 1 mirrored-reachable safe pair (safeA, safeB = -safeA)
    const pairs: Array<[number, number]> = [
      [-1, 1],
      [0, 0],
      [1, -1],
    ];
    const [safeA, safeB] = pairs[Math.floor(Math.random() * pairs.length)];
    const allSubs = [-1, 0, 1];
    const dangerA = allSubs.filter((s) => s !== safeA);
    const dangerB = allSubs.filter((s) => s !== safeB);

    this.activeTargets = [
      { lane: 'A', subLane: dangerA[0] },
      { lane: 'A', subLane: dangerA[1] },
      { lane: 'B', subLane: dangerB[0] },
      { lane: 'B', subLane: dangerB[1] },
    ];

    this.volleySubPhase = 'telegraph';
    this.volleyTelegraphDuration = Math.max(0.62, TELEGRAPH_DURATION - intensityBoost * 0.55);
    this.volleyTimer = this.volleyTelegraphDuration;

    this.wingChargeLeft.visible = true;
    this.wingChargeRight.visible = true;
    this.hazardGroup.visible = true;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const tgt = this.activeTargets[i];
      slot.lane = tgt.lane;
      slot.subLane = tgt.subLane;
      const wx = getSubLaneWorldX(tgt.lane, tgt.subLane);
      const podSide: -1 | 1 = tgt.lane === 'A' ? -1 : 1;
      slot.floorZone.position.set(wx, 0.06, -6.5);
      slot.floorZone.visible = true;

      this.orientBeamFromPod(slot.telegraphBeam, podSide, wx, 0, 1.0);
      slot.telegraphBeam.visible = true;

      this.orientBeamFromPod(slot.fireBeam, podSide, wx, 0, 1.0);
      slot.fireBeam.visible = false;

      slot.impactRing.position.set(wx, 0.14, 0);
      slot.impactRing.visible = true;
      slot.impactRing.scale.setScalar(0.75);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    level: number,
    distance: number,
    merged: boolean,
    invulnerable: boolean,
    slimeAX: number,
    slimeAZ: number,
    slimeBX: number,
    slimeBZ: number,
    callbacks: BossUpdateCallbacks
  ): void {
    if (this.beamHitCooldown > 0) {
      this.beamHitCooldown = Math.max(0, this.beamHitCooldown - dt);
    }

    // Scale boss speed & swoop intensity smoothly with level, distance, and encounter count
    const paceFactor = 1 + Math.min(0.85, (level - 1) * 0.045 + (distance / 1000) * 0.22 + (this.encounters - 1) * 0.08);

    if (this.phase === 'idle') {
      this.nextSpawnTimer -= dt;
      if (this.nextSpawnTimer <= 0) {
        this.triggerEncounter(callbacks, level, distance);
      }
      return;
    }

    // High-energy mechanical gyro-ring & prism core animation
    const firingBoost = this.volleySubPhase === 'fire' ? 1.45 : 1.0;
    this.coreMesh.rotation.y += dt * 3.2 * paceFactor * firingBoost;
    this.coreMesh.rotation.x = Math.sin(elapsed * 3.4 * paceFactor) * 0.24;
    this.innerRing.rotation.z += dt * (this.slamChargeActive ? 8.2 : 4.6) * paceFactor * firingBoost;
    this.outerRing.rotation.z -= dt * (this.slamChargeActive ? 5.8 : 3.2) * paceFactor * firingBoost;
    this.outerRing.rotation.y = Math.sin(elapsed * 2.4 * paceFactor) * 0.32;

    // Wing pods dynamically bob & flare over Lane A / Lane B centers
    const wingBob = Math.sin(elapsed * 6.8 * paceFactor) * 0.28;
    this.wingLeft.position.y = wingBob;
    this.wingRight.position.y = -wingBob;

    if (this.phase === 'warning') {
      this.phaseTimer -= dt;
      const t = 1 - Math.max(0, this.phaseTimer / Math.max(0.1, this.currentWarningDuration));
      // Crisp warning flash first, then an aggressive high-speed predator swoop dive!
      const swoopT = THREE.MathUtils.clamp((t - 0.25) / 0.75, 0, 1);
      const ease = 1 - Math.pow(1 - swoopT, 4);
      this.root.position.set(
        Math.sin(elapsed * 6.0) * 0.85 * (1 - swoopT * 0.35),
        THREE.MathUtils.lerp(17.5, 2.95, ease),
        THREE.MathUtils.lerp(-56.0, -13.4, ease)
      );
      this.bodyGroup.rotation.x = THREE.MathUtils.lerp(0.54, 0.14, ease);
      this.bodyGroup.rotation.z = Math.sin(swoopT * Math.PI) * 0.18 * (this.encounters % 2 === 0 ? 1 : -1);
      this.coreMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 32) * 1.1;

      if (this.phaseTimer <= 0) {
        this.phase = 'attack';
        this.volleyIndex = 0;
        this.startNextVolley(level, distance);
      }
      return;
    }

    if (this.phase === 'attack') {
      // Rhythmic predator swoop choreography: coil up on recover, lunge low & close on every fire!
      const isFiringSweep = this.volleyKind === 'crisscross' && this.volleySubPhase === 'fire';
      const isRecovering = this.volleySubPhase === 'recover';
      const sweepProg = isFiringSweep
        ? THREE.MathUtils.clamp(this.sweepElapsed / Math.max(0.1, this.sweepDuration), 0, 1)
        : 0;
      const swoopArc = isFiringSweep ? Math.sin(sweepProg * Math.PI) : 0;

      const baseTargetY = isRecovering
        ? 3.85
        : this.slamChargeActive
          ? 2.05
          : isFiringSweep
            ? 2.55
            : 3.05;
      const baseTargetZ = isRecovering
        ? -15.4
        : this.slamChargeActive
          ? -7.6
          : isFiringSweep
            ? -11.4
            : -13.6;

      const targetY = baseTargetY - swoopArc * 0.52;
      const targetZ = baseTargetZ + swoopArc * 2.1;
      const weaveAmp = isFiringSweep ? 1.45 : isRecovering ? 0.55 : 0.92;
      const weaveX = Math.sin(elapsed * 4.2 * paceFactor) * weaveAmp;

      this.root.position.x += (weaveX - this.root.position.x) * Math.min(1, dt * 8.8 * paceFactor);
      this.root.position.y += (targetY + Math.sin(elapsed * 6.2 * paceFactor) * 0.22 - this.root.position.y) * Math.min(1, dt * 9.2);
      this.root.position.z += (targetZ - this.root.position.z) * Math.min(1, dt * 8.8);

      const targetPitch = isFiringSweep ? 0.36 : this.volleySubPhase === 'fire' ? 0.28 : this.slamChargeActive ? 0.24 : 0.08;
      this.bodyGroup.rotation.x += (targetPitch - this.bodyGroup.rotation.x) * Math.min(1, dt * 9.5);
      this.bodyGroup.rotation.z += (-weaveX * 0.12 - this.bodyGroup.rotation.z) * Math.min(1, dt * 8.0);

      // Merge-Smash counterplay! Smashing during boss attack shatters any active sweeping lasers AND the boss core!
      if (merged && !this.hitSmashedThisEncounter) {
        this.hitSmashedThisEncounter = true;
        this.slamChargeActive = false;
        this.slamBarrierGroup.visible = false;
        if (this.volleyKind === 'crisscross' && this.volleySubPhase === 'fire') {
          for (const sw of this.sweepSlots) {
            if (!sw.smashed) {
              sw.smashed = true;
              callbacks.onSweepLaserSmash(new THREE.Vector3(sw.currentX, 0.5, sw.currentZ));
            }
          }
        }
        this.hideAllHazards();
        this.phase = 'retreat';
        this.phaseTimer = RETREAT_DURATION;
        callbacks.onBossSmashed(this.root.position.clone());
        callbacks.onRetreatStart(true);
        return;
      }

      this.volleyTimer -= dt;

      if (this.volleyKind === 'crisscross') {
        this.updateCrisscrossVolley(dt, elapsed, level, distance, merged, invulnerable, slimeAX, slimeAZ, slimeBX, slimeBZ, callbacks);
      } else {
        this.updateTargetedVolley(elapsed, level, distance, merged, invulnerable, slimeAX, slimeAZ, slimeBX, slimeBZ, callbacks);
      }
      return;
    }

    if (this.phase === 'retreat') {
      this.phaseTimer -= dt;
      const t = 1 - Math.max(0, this.phaseTimer / RETREAT_DURATION);
      const ease = t * t;
      this.root.position.y += dt * (this.hitSmashedThisEncounter ? 12.2 : 10.4);
      this.root.position.z -= dt * (22.0 + ease * 18.0);
      if (this.hitSmashedThisEncounter) {
        this.bodyGroup.rotation.z = Math.sin(elapsed * 32) * 0.32;
      } else {
        this.bodyGroup.rotation.z *= Math.exp(-dt * 8);
        this.bodyGroup.rotation.x *= Math.exp(-dt * 8);
      }

      if (this.phaseTimer <= 0) {
        this.phase = 'idle';
        this.root.visible = false;
        this.bodyGroup.rotation.set(0, 0, 0);
        // More frequent chases as level, distance & encounter count climb!
        const nextInterval =
          BASE_NEXT_BOSS_INTERVAL -
          (level - 1) * 0.34 -
          Math.floor(distance / 180) * 0.42 -
          (this.encounters - 1) * 0.65;
        this.nextSpawnTimer = Math.max(MIN_BOSS_INTERVAL, nextInterval);
      }
    }
  }

  private updateCrisscrossVolley(
    dt: number,
    elapsed: number,
    level: number,
    distance: number,
    merged: boolean,
    invulnerable: boolean,
    slimeAX: number,
    slimeAZ: number,
    slimeBX: number,
    slimeBZ: number,
    callbacks: BossUpdateCallbacks
  ): void {
    if (this.volleySubPhase === 'telegraph') {
      const teleFrac = THREE.MathUtils.clamp(
        1 - this.volleyTimer / Math.max(0.1, this.volleyTelegraphDuration),
        0,
        1
      );
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 40);
      this.sweepTeleBeamMat.opacity = 0.44 + pulse * 0.52;
      this.sweepTeleFloorMat.opacity = 0.32 + pulse * 0.46;
      this.sweepRingMat.opacity = 0.65 + pulse * 0.35;
      this.sweepHaloMat.opacity = 0.35 + pulse * 0.4;
      this.coreMat.emissiveIntensity = 2.2 + pulse * 1.6;

      // Swell wing emitter plasma charge orbs during lock-on telegraph
      const chargeScale = 0.45 + teleFrac * 0.95 + pulse * 0.18;
      this.wingChargeMat.opacity = 0.55 + teleFrac * 0.45;
      this.wingChargeLeft.scale.setScalar(chargeScale);
      this.wingChargeRight.scale.setScalar(chargeScale);

      // Animate sightline sweeping swiftly from start toward the z=0 impact point so trajectory is unmistakable
      const lockT = Math.min(1, teleFrac * 1.25);
      for (const sw of this.sweepSlots) {
        const previewX = THREE.MathUtils.lerp(sw.startX, sw.hitX, lockT);
        const previewZ = THREE.MathUtils.lerp(sw.startZ, 0, lockT);
        this.orientBeamFromPod(sw.telegraphBeam, sw.emitterSide, previewX, previewZ, 0.85 + pulse * 0.45);
        sw.impactRing.position.set(sw.hitX, 0.16, 0);
        sw.impactRing.scale.setScalar(0.75 + pulse * 0.36);
        sw.impactHalo.position.set(sw.hitX, 0.10, 0);
        sw.impactHalo.scale.setScalar(0.85 + (1 - teleFrac) * 0.55);
      }

      if (this.volleyTimer <= 0) {
        this.volleySubPhase = 'fire';
        this.volleyTimer = this.sweepDuration;
        this.sweepElapsed = 0;
        for (const sw of this.sweepSlots) {
          sw.prevX = sw.startX;
          sw.prevZ = sw.startZ;
          sw.currentX = sw.startX;
          sw.currentZ = sw.startZ;
          sw.telegraphBeam.visible = false;
          sw.telegraphFloor.visible = !sw.smashed;
          sw.fireBeamOuter.visible = !sw.smashed;
          sw.fireBeamCore.visible = !sw.smashed;
          sw.impactRing.visible = !sw.smashed;
          sw.impactHalo.visible = !sw.smashed;
        }
        callbacks.onSweepFire();
      }
      return;
    }

    if (this.volleySubPhase === 'fire') {
      this.sweepElapsed += dt;
      const progress = THREE.MathUtils.clamp(this.sweepElapsed / Math.max(0.1, this.sweepDuration), 0, 1);
      // Crisp, rapid sweep velocity across both tracks with a snappy ease-in launch
      const smoothProgress = progress < 0.06
        ? progress * progress * (1 / 0.06) * 0.4 + progress * 0.6
        : progress;

      const firePulse = 0.90 + Math.sin(elapsed * 58) * 0.16;
      this.sweepTeleFloorMat.opacity = 0.24 * (1 - progress * 0.55);
      this.sweepOuterMatA.opacity = 0.96 * Math.min(1, firePulse);
      this.sweepOuterMatB.opacity = 0.96 * Math.min(1, firePulse);
      this.sweepCoreMat.opacity = 0.99;
      this.sweepRingMat.opacity = 0.96;
      this.sweepHaloMat.opacity = 0.62 * Math.min(1, firePulse);
      this.coreMat.emissiveIntensity = 3.9;

      // Intense muzzle flares on both wing emitters while beams fire
      const muzzleScale = 1.15 + Math.sin(elapsed * 64) * 0.22;
      this.wingChargeMat.opacity = 0.95;
      this.wingChargeLeft.scale.setScalar(muzzleScale);
      this.wingChargeRight.scale.setScalar(muzzleScale);

      for (const sw of this.sweepSlots) {
        sw.prevX = sw.currentX;
        sw.prevZ = sw.currentZ;
        sw.currentX = THREE.MathUtils.lerp(sw.startX, sw.endX, smoothProgress);
        sw.currentZ = THREE.MathUtils.lerp(sw.startZ, sw.endZ, smoothProgress);
        if (sw.smashed) continue;

        this.orientBeamFromPod(sw.fireBeamOuter, sw.emitterSide, sw.currentX, sw.currentZ, firePulse);
        this.orientBeamFromPod(sw.fireBeamCore, sw.emitterSide, sw.currentX, sw.currentZ, firePulse * 0.95);
        sw.impactRing.position.set(sw.currentX, 0.16, sw.currentZ);
        sw.impactRing.scale.setScalar(1.02 + Math.sin(elapsed * 42) * 0.26);
        sw.impactHalo.position.set(sw.currentX, 0.10, sw.currentZ);
        sw.impactHalo.scale.setScalar(1.0 + Math.sin(elapsed * 32) * 0.22);

        // Tunnel-proof swept-segment collision & near-miss check against Slime A and Slime B
        if (!merged) {
          const segDX = sw.currentX - sw.prevX;
          const segDZ = sw.currentZ - sw.prevZ;
          const segLenSq = segDX * segDX + segDZ * segDZ;

          const targets: Array<{ lane: 'A' | 'B'; x: number; z: number }> = [
            { lane: 'A', x: slimeAX, z: slimeAZ },
            { lane: 'B', x: slimeBX, z: slimeBZ },
          ];
          for (const tgt of targets) {
            let closestX = sw.currentX;
            let closestZ = sw.currentZ;
            if (segLenSq > 0.0001) {
              const proj = THREE.MathUtils.clamp(
                ((tgt.x - sw.prevX) * segDX + (tgt.z - sw.prevZ) * segDZ) / segLenSq,
                0,
                1
              );
              closestX = sw.prevX + segDX * proj;
              closestZ = sw.prevZ + segDZ * proj;
            }

            const dz = Math.abs(tgt.z - closestZ);
            const dx = Math.abs(tgt.x - closestX);
            if (dz < 0.62 && dx < 0.52) {
              const hitPos = new THREE.Vector3(tgt.x, 0.5, tgt.z);
              if (invulnerable) {
                // Golden Prism Shield smashes right through the sweeping laser!
                sw.smashed = true;
                sw.telegraphFloor.visible = false;
                sw.fireBeamOuter.visible = false;
                sw.fireBeamCore.visible = false;
                sw.impactRing.visible = false;
                sw.impactHalo.visible = false;
                callbacks.onSweepLaserSmash(hitPos, tgt.lane);
                break;
              } else if (this.beamHitCooldown <= 0) {
                this.beamHitCooldown = 0.5;
                callbacks.onPlayerBeamHit(tgt.lane, hitPos);
                return;
              }
            } else if (sw.currentZ > tgt.z + 0.55) {
              const checked = tgt.lane === 'A' ? sw.nearMissCheckedA : sw.nearMissCheckedB;
              if (!checked) {
                if (tgt.lane === 'A') sw.nearMissCheckedA = true;
                else sw.nearMissCheckedB = true;
                // Credit near-miss dodge when this beam targeted that player's track
                if (Math.abs(tgt.x - sw.hitX) < 1.65) {
                  callbacks.onSweepNearMiss?.(tgt.lane);
                }
              }
            }
          }
        }
      }

      // Crisscross X-intersection plasma spark when the two active beams cross near the center divider!
      const sw0 = this.sweepSlots[0];
      const sw1 = this.sweepSlots[1];
      if (!sw0.smashed && !sw1.smashed) {
        const beamGapX = Math.abs(sw0.currentX - sw1.currentX);
        if (beamGapX < 1.45) {
          const proximity = 1 - beamGapX / 1.45;
          const midX = (sw0.currentX + sw1.currentX) * 0.5;
          const midZ = (sw0.currentZ + sw1.currentZ) * 0.5;
          this.crossFlareMesh.visible = true;
          this.crossRingMesh.visible = true;
          this.crossFlareMesh.position.set(midX, 0.55, midZ);
          this.crossFlareMesh.rotation.y += dt * 14;
          this.crossFlareMesh.rotation.x += dt * 9;
          this.crossFlareMesh.scale.setScalar(0.55 + proximity * 1.15);
          this.crossFlareMat.opacity = 0.5 + proximity * 0.5;

          this.crossRingMesh.position.set(midX, 0.22, midZ);
          this.crossRingMesh.scale.setScalar(0.65 + (1 - proximity) * 1.25);
        } else {
          this.crossFlareMesh.visible = false;
          this.crossRingMesh.visible = false;
        }
      } else {
        this.crossFlareMesh.visible = false;
        this.crossRingMesh.visible = false;
      }

      if (this.volleyTimer <= 0) {
        const isFinalVolley = this.volleyIndex >= this.volleysThisEncounter - 1;
        this.volleySubPhase = 'recover';
        this.volleyTimer = Math.max(0.16, RECOVER_DURATION - Math.min(0.12, (level - 1) * 0.008));
        this.hideAllHazards();
        callbacks.onVolleySurvived?.('crisscross', isFinalVolley);
      }
      return;
    }

    // Recover between volleys
    this.coreMat.emissiveIntensity = 1.45;
    if (this.volleyTimer <= 0) {
      this.advanceVolley(level, distance, callbacks);
    }
  }

  private updateTargetedVolley(
    elapsed: number,
    level: number,
    distance: number,
    merged: boolean,
    invulnerable: boolean,
    slimeAX: number,
    slimeAZ: number,
    slimeBX: number,
    slimeBZ: number,
    callbacks: BossUpdateCallbacks
  ): void {
    if (this.volleySubPhase === 'telegraph') {
      const teleFrac = THREE.MathUtils.clamp(
        1 - this.volleyTimer / Math.max(0.1, this.volleyTelegraphDuration),
        0,
        1
      );
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 32);
      this.telegraphFloorMat.opacity = 0.28 + pulse * 0.46;
      this.telegraphBeamMat.opacity = 0.24 + pulse * 0.36;
      this.impactRingMat.opacity = 0.45 + pulse * 0.45;
      this.coreMat.emissiveIntensity = 2.0 + pulse * 1.3;

      const chargeScale = 0.45 + teleFrac * 0.9 + pulse * 0.15;
      this.wingChargeMat.opacity = 0.55 + teleFrac * 0.45;
      this.wingChargeLeft.scale.setScalar(chargeScale);
      this.wingChargeRight.scale.setScalar(chargeScale);

      for (const slot of this.slots) {
        const wx = getSubLaneWorldX(slot.lane, slot.subLane);
        const podSide: -1 | 1 = slot.lane === 'A' ? -1 : 1;
        this.orientBeamFromPod(slot.telegraphBeam, podSide, wx, 0, 0.85 + pulse * 0.35);
        slot.impactRing.scale.setScalar(0.7 + pulse * 0.28);
      }

      if (this.volleyTimer <= 0) {
        this.volleySubPhase = 'fire';
        this.volleyTimer = FIRE_DURATION;
        for (const slot of this.slots) {
          slot.telegraphBeam.visible = false;
          slot.fireBeam.visible = true;
          slot.impactRing.visible = true;
        }
        callbacks.onBeamFire();
      }
    } else if (this.volleySubPhase === 'fire') {
      const firePulse = 0.88 + Math.sin(elapsed * 52) * 0.16;
      this.fireBeamMat.opacity = 0.94 * Math.min(1, firePulse);
      this.telegraphFloorMat.opacity = 0.78;
      this.impactRingMat.opacity = 0.96;
      this.coreMat.emissiveIntensity = 3.6;

      const muzzleScale = 1.1 + Math.sin(elapsed * 60) * 0.2;
      this.wingChargeMat.opacity = 0.95;
      this.wingChargeLeft.scale.setScalar(muzzleScale);
      this.wingChargeRight.scale.setScalar(muzzleScale);

      for (const slot of this.slots) {
        const wx = getSubLaneWorldX(slot.lane, slot.subLane);
        const podSide: -1 | 1 = slot.lane === 'A' ? -1 : 1;
        this.orientBeamFromPod(slot.fireBeam, podSide, wx, 0, firePulse);
        const ringScale = 1.0 + Math.sin(elapsed * 38) * 0.28;
        slot.impactRing.scale.setScalar(ringScale);
      }

      if (!merged && this.beamHitCooldown <= 0) {
        for (const tgt of this.activeTargets) {
          const wx = getSubLaneWorldX(tgt.lane, tgt.subLane);
          const sx = tgt.lane === 'A' ? slimeAX : slimeBX;
          const sz = tgt.lane === 'A' ? slimeAZ : slimeBZ;
          if (Math.abs(sx - wx) < 0.58) {
            const hitPos = new THREE.Vector3(sx, 0.5, sz);
            if (invulnerable) {
              this.beamHitCooldown = 0.45;
              callbacks.onShieldDeflect(tgt.lane, hitPos);
            } else {
              this.beamHitCooldown = 0.5;
              callbacks.onPlayerBeamHit(tgt.lane, hitPos);
            }
            break;
          }
        }
      }

      if (this.volleyTimer <= 0) {
        const isFinalVolley = this.volleyIndex >= this.volleysThisEncounter - 1;
        this.volleySubPhase = 'recover';
        this.volleyTimer = Math.max(0.16, RECOVER_DURATION - Math.min(0.12, (level - 1) * 0.008));
        this.hideAllHazards();
        callbacks.onVolleySurvived?.('targeted', isFinalVolley);
      }
    } else {
      this.coreMat.emissiveIntensity = 1.4;
      if (this.volleyTimer <= 0) {
        this.advanceVolley(level, distance, callbacks);
      }
    }
  }

  private advanceVolley(level: number, distance: number, callbacks: BossUpdateCallbacks): void {
    this.volleyIndex++;
    if (this.volleyIndex >= this.volleysThisEncounter) {
      this.phase = 'retreat';
      this.phaseTimer = RETREAT_DURATION;
      this.slamChargeActive = false;
      this.slamBarrierGroup.visible = false;
      this.hideAllHazards();
      callbacks.onRetreatStart(false);
    } else {
      this.startNextVolley(level, distance);
    }
  }
}
