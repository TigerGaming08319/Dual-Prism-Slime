import * as THREE from 'three';
import { getSubLaneWorldX } from './course';
import type { BossPhase } from './types';

export type SyncFormationKind =
  | 'both_inner'
  | 'both_outer'
  | 'both_center'
  | 'both_left'
  | 'both_right';

export interface CoopBossCallbacks {
  onWarningStart: (encounterNum: number) => void;
  onSyncTelegraph: (formationLabel: string) => void;
  onBeamFire: () => void;
  onCoreChargeStart: () => void;
  onCoreBreakInterrupt: (corePosA: THREE.Vector3, corePosB: THREE.Vector3) => void;
  onSyncVolleySurvived: (formationLabel: string, isFinalVolley: boolean) => void;
  onRetreatStart: (smashed: boolean, coreBroken: boolean) => void;
  onPlayerBeamHit: (lane: 'A' | 'B', hitPos: THREE.Vector3) => void;
  onShieldDeflect: (lane: 'A' | 'B', hitPos: THREE.Vector3) => void;
}

interface DangerLaneSlot {
  lane: 'A' | 'B';
  subLane: number;
  floorZone: THREE.Mesh;
  telegraphBeam: THREE.Mesh;
  fireBeamOuter: THREE.Mesh;
  fireBeamCore: THREE.Mesh;
  impactRing: THREE.Mesh;
}

interface SafeLaneMarker {
  lane: 'A' | 'B';
  subLane: number;
  floorPad: THREE.Mesh;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
}

const WARNING_DURATION = 1.55;
const SYNC_TELEGRAPH_DURATION = 1.18;
const SYNC_FIRE_DURATION = 0.62;
const CORE_CHARGE_DURATION = 2.65;
const CORE_BLAST_DURATION = 0.65;
const RECOVER_DURATION = 0.34;
const RETREAT_DURATION = 1.15;
const TOTAL_VOLLEYS = 4; // 3 Synchronized Safe-Zone Gate volleys + 1 Core Break Interrupt Window
const UP_AXIS = new THREE.Vector3(0, 1, 0);

const FORMATIONS: Array<{
  kind: SyncFormationKind;
  safeA: number;
  safeB: number;
  label: string;
}> = [
  { kind: 'both_inner', safeA: 1, safeB: -1, label: 'SYNC: BOTH INNER!' },
  { kind: 'both_outer', safeA: -1, safeB: 1, label: 'SYNC: BOTH OUTER!' },
  { kind: 'both_center', safeA: 0, safeB: 0, label: 'SYNC: BOTH CENTER!' },
  { kind: 'both_left', safeA: -1, safeB: -1, label: 'SYNC: BOTH LEFT!' },
  { kind: 'both_right', safeA: 1, safeB: 1, label: 'SYNC: BOTH RIGHT!' },
];

/**
 * Twin-Core Prism Warden: Dedicated 2P Cooperative Boss Encounter.
 * Features twin hovering prism cores linked by a synchronized energy bridge:
 *  - Volleys 1..3: Synchronized Safe-Zone Gates / Mirror Beams requiring coordinated P1 & P2 lane positions.
 *  - Volley 4 (Climax): Core Break Charge Window where unleashing Team Super shatters the synchronized barrier & cores!
 */
export class TwinCorePrismWarden {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly coreAGroup = new THREE.Group();
  private readonly coreBGroup = new THREE.Group();
  private readonly coreAMesh: THREE.Mesh;
  private readonly coreBMesh: THREE.Mesh;
  private readonly coreAMat: THREE.MeshPhysicalMaterial;
  private readonly coreBMat: THREE.MeshPhysicalMaterial;
  private readonly ringA: THREE.Mesh;
  private readonly ringB: THREE.Mesh;
  private readonly linkBridge: THREE.Mesh;
  private readonly linkBridgeMat: THREE.MeshBasicMaterial;
  private readonly syncBarrierGroup = new THREE.Group();
  private readonly syncBarrierMesh: THREE.Mesh;
  private readonly syncBarrierMat: THREE.MeshBasicMaterial;
  private readonly targetReticle: THREE.Mesh;
  private readonly targetReticleMat: THREE.MeshBasicMaterial;

  private readonly hazardGroup = new THREE.Group();
  private readonly dangerSlots: DangerLaneSlot[] = [];
  private readonly safeMarkers: SafeLaneMarker[] = [];

  private readonly tmpStart = new THREE.Vector3();
  private readonly tmpEnd = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  private readonly dangerFloorMat: THREE.MeshBasicMaterial;
  private readonly dangerTeleMat: THREE.MeshBasicMaterial;
  private readonly dangerBeamMatA: THREE.MeshBasicMaterial;
  private readonly dangerBeamMatB: THREE.MeshBasicMaterial;
  private readonly dangerCoreMat: THREE.MeshBasicMaterial;
  private readonly dangerRingMat: THREE.MeshBasicMaterial;
  private readonly safePadMat: THREE.MeshBasicMaterial;
  private readonly safeRingMat: THREE.MeshBasicMaterial;
  private readonly safeBeaconMat: THREE.MeshBasicMaterial;

  private phase: BossPhase = 'idle';
  private phaseTimer = 0;
  private encounters = 0;
  private volleyIndex = 0;
  private volleySubPhase: 'telegraph' | 'fire' | 'recover' = 'telegraph';
  private volleyTimer = 0;
  private currentTelegraphDuration = SYNC_TELEGRAPH_DURATION;
  private coreChargeActive = false;
  private coreBrokenThisEncounter = false;
  private smashedThisEncounter = false;
  private beamHitCooldown = 0;
  private currentFormation = FORMATIONS[0];
  private activeDangerTargets: Array<{ lane: 'A' | 'B'; subLane: number }> = [];

  constructor(scene: THREE.Scene) {
    const armorMat = new THREE.MeshPhysicalMaterial({
      color: 0x181038,
      emissive: 0x381674,
      emissiveIntensity: 0.68,
      roughness: 0.12,
      metalness: 0.88,
      clearcoat: 1.0,
      iridescence: 0.9,
      envMapIntensity: 1.8,
    });

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe86e,
      emissive: 0xffa820,
      emissiveIntensity: 1.5,
      roughness: 0.08,
      metalness: 0.65,
      clearcoat: 1.0,
    });

    this.coreAMat = new THREE.MeshPhysicalMaterial({
      color: 0xff36a8,
      emissive: 0xff1678,
      emissiveIntensity: 2.0,
      roughness: 0.04,
      metalness: 0.25,
      clearcoat: 1.0,
      iridescence: 1.0,
      envMapIntensity: 2.0,
    });

    this.coreBMat = new THREE.MeshPhysicalMaterial({
      color: 0x1ee8ff,
      emissive: 0x00b8ff,
      emissiveIntensity: 2.0,
      roughness: 0.04,
      metalness: 0.25,
      clearcoat: 1.0,
      iridescence: 1.0,
      envMapIntensity: 2.0,
    });

    const coreGeo = new THREE.OctahedronGeometry(1.18, 0);
    const haloGeo = new THREE.TorusGeometry(1.78, 0.11, 12, 36);
    const crownGeo = new THREE.CylinderGeometry(1.38, 1.08, 0.42, 6);
    const spireGeo = new THREE.ConeGeometry(0.92, 1.2, 6);
    const bladeGeo = new THREE.ConeGeometry(0.24, 0.95, 4);

    const buildCoreUnit = (
      group: THREE.Group,
      coreMat: THREE.MeshPhysicalMaterial,
      xPos: number
    ): { coreMesh: THREE.Mesh; ringMesh: THREE.Mesh } => {
      group.position.set(xPos, 0, 0);

      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.scale.set(1.0, 1.35, 1.0);
      group.add(coreMesh);

      const crown = new THREE.Mesh(crownGeo, armorMat);
      crown.position.y = 0.85;
      group.add(crown);

      const chin = new THREE.Mesh(spireGeo, armorMat);
      chin.rotation.x = Math.PI;
      chin.position.y = -1.18;
      group.add(chin);

      const ringMesh = new THREE.Mesh(haloGeo, goldMat);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, coreMat);
        blade.position.set(Math.cos(a) * 2.05, Math.sin(a) * 2.05, 0);
        blade.rotation.z = a - Math.PI / 2;
        ringMesh.add(blade);
      }
      group.add(ringMesh);
      return { coreMesh, ringMesh };
    };

    const builtA = buildCoreUnit(this.coreAGroup, this.coreAMat, -2.55);
    const builtB = buildCoreUnit(this.coreBGroup, this.coreBMat, 2.55);
    this.coreAMesh = builtA.coreMesh;
    this.ringA = builtA.ringMesh;
    this.coreBMesh = builtB.coreMesh;
    this.ringB = builtB.ringMesh;

    this.bodyGroup.add(this.coreAGroup);
    this.bodyGroup.add(this.coreBGroup);

    // Pulsing energy bridge linking Core A and Core B
    const bridgeGeo = new THREE.CylinderGeometry(0.22, 0.22, 5.1, 12, 1, true);
    bridgeGeo.rotateZ(Math.PI * 0.5);
    this.linkBridgeMat = new THREE.MeshBasicMaterial({
      color: 0xffe878,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.linkBridge = new THREE.Mesh(bridgeGeo, this.linkBridgeMat);
    this.bodyGroup.add(this.linkBridge);

    // Central Synchronized Barrier + Core Break Target Reticle (revealed during Core Break Window!)
    this.syncBarrierMat = new THREE.MeshBasicMaterial({
      color: 0xffe45e,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.syncBarrierMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 6.4, 16, 1, true),
      this.syncBarrierMat
    );
    this.syncBarrierMesh.rotation.z = Math.PI * 0.5;
    this.syncBarrierGroup.add(this.syncBarrierMesh);

    this.targetReticleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.targetReticle = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.14, 12, 36),
      this.targetReticleMat
    );
    this.targetReticle.position.set(0, 0, 1.25);
    this.syncBarrierGroup.add(this.targetReticle);

    this.syncBarrierGroup.visible = false;
    this.bodyGroup.add(this.syncBarrierGroup);

    this.root.add(this.bodyGroup);
    this.root.position.set(0, 16.5, -54);
    this.root.visible = false;
    scene.add(this.root);

    // Shared Hazard & Safe-Zone Materials (pre-allocated, animated via opacity/color only)
    this.dangerFloorMat = new THREE.MeshBasicMaterial({
      color: 0xff2858,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.dangerTeleMat = new THREE.MeshBasicMaterial({
      color: 0xffc045,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dangerBeamMatA = new THREE.MeshBasicMaterial({
      color: 0xff2898,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dangerBeamMatB = new THREE.MeshBasicMaterial({
      color: 0x00e8ff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dangerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dangerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd85c,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.safePadMat = new THREE.MeshBasicMaterial({
      color: 0x26ff9c,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.safeRingMat = new THREE.MeshBasicMaterial({
      color: 0x58ffbe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.safeBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38ffaa,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const floorGeo = new THREE.PlaneGeometry(1.06, 20.0);
    const teleGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.0, 10, 1, true);
    const fireOuterGeo = new THREE.CylinderGeometry(0.36, 0.56, 1.0, 14, 1, true);
    const fireCoreGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.0, 10, 1, true);
    const ringGeo = new THREE.TorusGeometry(0.68, 0.1, 10, 28);

    // 4 Danger Lane Slots (2 on Lane A, 2 on Lane B)
    for (let i = 0; i < 4; i++) {
      const lane: 'A' | 'B' = i < 2 ? 'A' : 'B';
      const floorZone = new THREE.Mesh(floorGeo, this.dangerFloorMat);
      floorZone.rotation.x = -Math.PI / 2;
      floorZone.position.set(0, 0.06, -6.5);
      floorZone.visible = false;
      this.hazardGroup.add(floorZone);

      const telegraphBeam = new THREE.Mesh(teleGeo, this.dangerTeleMat);
      telegraphBeam.visible = false;
      this.hazardGroup.add(telegraphBeam);

      const fireBeamOuter = new THREE.Mesh(
        fireOuterGeo,
        lane === 'A' ? this.dangerBeamMatA : this.dangerBeamMatB
      );
      fireBeamOuter.visible = false;
      this.hazardGroup.add(fireBeamOuter);

      const fireBeamCore = new THREE.Mesh(fireCoreGeo, this.dangerCoreMat);
      fireBeamCore.visible = false;
      this.hazardGroup.add(fireBeamCore);

      const impactRing = new THREE.Mesh(ringGeo, this.dangerRingMat);
      impactRing.rotation.x = Math.PI / 2;
      impactRing.position.set(0, 0.15, 0);
      impactRing.visible = false;
      this.hazardGroup.add(impactRing);

      this.dangerSlots.push({
        lane,
        subLane: 0,
        floorZone,
        telegraphBeam,
        fireBeamOuter,
        fireBeamCore,
        impactRing,
      });
    }

    // 2 Safe-Zone Markers (1 on Lane A, 1 on Lane B) so players immediately spot their coordinated safe spot
    const safePadGeo = new THREE.PlaneGeometry(1.06, 20.0);
    const safeRingGeo = new THREE.TorusGeometry(0.64, 0.09, 10, 28);
    const safeBeaconGeo = new THREE.CylinderGeometry(0.48, 0.56, 3.8, 16, 1, true);
    for (let i = 0; i < 2; i++) {
      const lane: 'A' | 'B' = i === 0 ? 'A' : 'B';
      const floorPad = new THREE.Mesh(safePadGeo, this.safePadMat);
      floorPad.rotation.x = -Math.PI / 2;
      floorPad.position.set(0, 0.07, -6.5);
      floorPad.visible = false;
      this.hazardGroup.add(floorPad);

      const ringMesh = new THREE.Mesh(safeRingGeo, this.safeRingMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.set(0, 0.16, 0);
      ringMesh.visible = false;
      this.hazardGroup.add(ringMesh);

      const beaconMesh = new THREE.Mesh(safeBeaconGeo, this.safeBeaconMat);
      beaconMesh.position.set(0, 1.9, 0);
      beaconMesh.visible = false;
      this.hazardGroup.add(beaconMesh);

      this.safeMarkers.push({
        lane,
        subLane: 0,
        floorPad,
        ringMesh,
        beaconMesh,
      });
    }

    this.hazardGroup.visible = false;
    scene.add(this.hazardGroup);
  }

  public reset(): void {
    this.phase = 'idle';
    this.phaseTimer = 0;
    this.encounters = 0;
    this.volleyIndex = 0;
    this.volleySubPhase = 'telegraph';
    this.volleyTimer = 0;
    this.coreChargeActive = false;
    this.coreBrokenThisEncounter = false;
    this.smashedThisEncounter = false;
    this.beamHitCooldown = 0;
    this.activeDangerTargets = [];

    this.root.visible = false;
    this.root.position.set(0, 16.5, -54);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.syncBarrierGroup.visible = false;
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

  public isCoreBreakWindow(): boolean {
    return this.phase === 'attack' && this.coreChargeActive && this.volleySubPhase === 'telegraph';
  }

  public getStatusLabel(): string {
    if (this.phase === 'warning') return 'TWIN-CORE PRISM WARDEN INCOMING!';
    if (this.phase === 'retreat') {
      if (this.coreBrokenThisEncounter) return '⚡ TWIN-CORE SHATTERED! +500 ⚡';
      return this.smashedThisEncounter ? 'WARDEN SMASHED!' : 'TWIN-CORE WARDEN RETREATING';
    }
    if (this.phase === 'attack') {
      if (this.coreChargeActive) {
        return this.volleySubPhase === 'telegraph'
          ? '⚡ DUAL-CORE CHARGE! UNLEASH TEAM SUPER! ⚡'
          : 'DUAL-CORE NOVA · HOLD CENTER SAFE ZONE!';
      }
      return `TWIN-CORE WARDEN · ${this.currentFormation.label}`;
    }
    return '';
  }

  public triggerEncounter(callbacks: CoopBossCallbacks): void {
    if (this.phase !== 'idle') return;
    this.encounters++;
    this.phase = 'warning';
    this.phaseTimer = WARNING_DURATION;
    this.volleyIndex = 0;
    this.coreChargeActive = false;
    this.coreBrokenThisEncounter = false;
    this.smashedThisEncounter = false;
    this.beamHitCooldown = 0;

    this.root.visible = true;
    this.root.position.set(0, 17.5, -58);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.syncBarrierGroup.visible = false;
    this.hideAllHazards();
    callbacks.onWarningStart(this.encounters);
  }

  private hideAllHazards(): void {
    this.hazardGroup.visible = false;
    for (const s of this.dangerSlots) {
      s.floorZone.visible = false;
      s.telegraphBeam.visible = false;
      s.fireBeamOuter.visible = false;
      s.fireBeamCore.visible = false;
      s.impactRing.visible = false;
    }
    for (const m of this.safeMarkers) {
      m.floorPad.visible = false;
      m.ringMesh.visible = false;
      m.beaconMesh.visible = false;
    }
  }

  private orientBeamFromCore(
    beam: THREE.Mesh,
    lane: 'A' | 'B',
    targetX: number,
    targetZ: number,
    radiusScale: number
  ): void {
    const coreGroup = lane === 'A' ? this.coreAGroup : this.coreBGroup;
    this.tmpStart.set(
      this.root.position.x + coreGroup.position.x,
      this.root.position.y + coreGroup.position.y - 0.9,
      this.root.position.z + coreGroup.position.z
    );
    this.tmpEnd.set(targetX, 0.08, targetZ);

    this.tmpDir.subVectors(this.tmpEnd, this.tmpStart);
    const len = Math.max(0.1, this.tmpDir.length());
    this.tmpDir.divideScalar(len);

    beam.position.addVectors(this.tmpStart, this.tmpEnd).multiplyScalar(0.5);
    beam.scale.set(radiusScale, len, radiusScale);
    beam.quaternion.setFromUnitVectors(UP_AXIS, this.tmpDir);
  }

  private startNextVolley(level: number, callbacks: CoopBossCallbacks): void {
    this.hideAllHazards();
    this.coreChargeActive = this.volleyIndex >= TOTAL_VOLLEYS - 1;
    this.syncBarrierGroup.visible = this.coreChargeActive;

    const speedTrim = Math.min(0.28, (level - 1) * 0.015 + (this.encounters - 1) * 0.04);

    if (this.coreChargeActive) {
      // Climax Core Break Charge Window: both outer & inner lanes danger, center safe, huge Team Super Interrupt target!
      this.currentFormation = FORMATIONS[2]; // both_center
      this.currentTelegraphDuration = CORE_CHARGE_DURATION;
      callbacks.onCoreChargeStart();
    } else {
      // Pick distinct synchronized co-op formations across the 3 volleys
      const idx = (this.encounters * 2 + this.volleyIndex) % FORMATIONS.length;
      this.currentFormation = FORMATIONS[idx];
      this.currentTelegraphDuration = Math.max(0.86, SYNC_TELEGRAPH_DURATION - speedTrim);
      callbacks.onSyncTelegraph(this.currentFormation.label);
    }

    const allSubs = [-1, 0, 1];
    const dangerA = allSubs.filter((s) => s !== this.currentFormation.safeA);
    const dangerB = allSubs.filter((s) => s !== this.currentFormation.safeB);

    this.activeDangerTargets = [
      { lane: 'A', subLane: dangerA[0] },
      { lane: 'A', subLane: dangerA[1] },
      { lane: 'B', subLane: dangerB[0] },
      { lane: 'B', subLane: dangerB[1] },
    ];

    this.volleySubPhase = 'telegraph';
    this.volleyTimer = this.currentTelegraphDuration;
    this.hazardGroup.visible = true;

    for (let i = 0; i < this.dangerSlots.length; i++) {
      const slot = this.dangerSlots[i];
      const tgt = this.activeDangerTargets[i];
      slot.lane = tgt.lane;
      slot.subLane = tgt.subLane;
      const wx = getSubLaneWorldX(tgt.lane, tgt.subLane);
      slot.floorZone.position.set(wx, 0.06, -6.5);
      slot.floorZone.visible = true;

      this.orientBeamFromCore(slot.telegraphBeam, tgt.lane, wx, 0, 1.0);
      slot.telegraphBeam.visible = true;
      slot.fireBeamOuter.visible = false;
      slot.fireBeamCore.visible = false;

      slot.impactRing.position.set(wx, 0.15, 0);
      slot.impactRing.scale.setScalar(0.8);
      slot.impactRing.visible = true;
    }

    // Position glowing emerald SAFE-ZONE markers on the required synchronized lanes
    const safeSubs: [number, number] = [this.currentFormation.safeA, this.currentFormation.safeB];
    for (let i = 0; i < 2; i++) {
      const marker = this.safeMarkers[i];
      marker.subLane = safeSubs[i];
      const wx = getSubLaneWorldX(marker.lane, marker.subLane);
      marker.floorPad.position.set(wx, 0.07, -6.5);
      marker.floorPad.visible = true;
      marker.ringMesh.position.set(wx, 0.16, 0);
      marker.ringMesh.scale.setScalar(0.95);
      marker.ringMesh.visible = true;
      marker.beaconMesh.position.set(wx, 1.9, 0);
      marker.beaconMesh.visible = true;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    level: number,
    merged: boolean,
    teamSuperActive: boolean,
    invulnerable: boolean,
    slimeAX: number,
    slimeAZ: number,
    slimeBX: number,
    slimeBZ: number,
    callbacks: CoopBossCallbacks
  ): void {
    if (this.phase === 'idle') return;

    if (this.beamHitCooldown > 0) {
      this.beamHitCooldown = Math.max(0, this.beamHitCooldown - dt);
    }

    // Animate Twin Cores & Gyro Halos
    const spinMult = this.coreChargeActive ? 2.4 : this.volleySubPhase === 'fire' ? 1.8 : 1.0;
    this.coreAMesh.rotation.y += dt * 3.1 * spinMult;
    this.coreBMesh.rotation.y -= dt * 3.1 * spinMult;
    this.ringA.rotation.z += dt * 4.2 * spinMult;
    this.ringB.rotation.z -= dt * 4.2 * spinMult;
    this.ringA.rotation.x = Math.sin(elapsed * 2.5) * 0.32;
    this.ringB.rotation.x = -Math.sin(elapsed * 2.5) * 0.32;

    const hoverA = Math.sin(elapsed * 5.2) * 0.32;
    this.coreAGroup.position.y = hoverA;
    this.coreBGroup.position.y = -hoverA;
    this.linkBridge.rotation.z = Math.PI * 0.5 + Math.atan2(-hoverA * 2, 5.1);

    if (this.phase === 'warning') {
      this.phaseTimer -= dt;
      const t = 1 - Math.max(0, this.phaseTimer / WARNING_DURATION);
      const ease = 1 - Math.pow(1 - t, 3.5);
      this.root.position.set(
        0,
        THREE.MathUtils.lerp(17.5, 3.15, ease),
        THREE.MathUtils.lerp(-58.0, -14.2, ease)
      );
      this.bodyGroup.rotation.x = THREE.MathUtils.lerp(0.45, 0.1, ease);
      const pulse = 2.0 + Math.sin(elapsed * 30) * 1.1;
      this.coreAMat.emissiveIntensity = pulse;
      this.coreBMat.emissiveIntensity = pulse;

      if (this.phaseTimer <= 0) {
        this.phase = 'attack';
        this.volleyIndex = 0;
        this.startNextVolley(level, callbacks);
      }
      return;
    }

    if (this.phase === 'attack') {
      const targetY = this.coreChargeActive ? 2.35 : this.volleySubPhase === 'fire' ? 2.85 : 3.25;
      const targetZ = this.coreChargeActive ? -10.8 : -13.8;
      this.root.position.x += (Math.sin(elapsed * 2.4) * 0.45 - this.root.position.x) * Math.min(1, dt * 6.5);
      this.root.position.y += (targetY - this.root.position.y) * Math.min(1, dt * 7.5);
      this.root.position.z += (targetZ - this.root.position.z) * Math.min(1, dt * 7.5);

      // Animate Synchronized Barrier & Core Break Target Reticle when charging
      if (this.coreChargeActive) {
        const chargePulse = 0.5 + 0.5 * Math.sin(elapsed * 28);
        this.syncBarrierMat.color.setHSL((elapsed * 1.4) % 1, 1.0, 0.62);
        this.syncBarrierMat.opacity = 0.48 + chargePulse * 0.42;
        this.syncBarrierMesh.scale.set(1.0 + chargePulse * 0.2, 1.0, 1.0 + chargePulse * 0.2);
        this.targetReticle.rotation.z = elapsed * 5.5;
        this.targetReticle.scale.setScalar(0.88 + chargePulse * 0.34);
        this.targetReticleMat.color.setHSL(((elapsed * 1.4) + 0.2) % 1, 1.0, 0.78);
      }

      // TEAM SUPER CORE BREAK INTERRUPT! Unleashing Team Super shatters the Twin-Core Warden!
      if (teamSuperActive && !this.coreBrokenThisEncounter && !this.smashedThisEncounter) {
        this.coreBrokenThisEncounter = true;
        this.smashedThisEncounter = true;
        this.coreChargeActive = false;
        this.syncBarrierGroup.visible = false;
        this.hideAllHazards();

        const posA = this.coreAGroup.getWorldPosition(new THREE.Vector3());
        const posB = this.coreBGroup.getWorldPosition(new THREE.Vector3());
        this.phase = 'retreat';
        this.phaseTimer = RETREAT_DURATION;
        callbacks.onCoreBreakInterrupt(posA, posB);
        callbacks.onRetreatStart(true, true);
        return;
      }

      // Standard Merge-Smash can also shatter the Warden during the final Core Charge window
      if (merged && this.coreChargeActive && !this.smashedThisEncounter) {
        this.smashedThisEncounter = true;
        this.coreChargeActive = false;
        this.syncBarrierGroup.visible = false;
        this.hideAllHazards();

        const posA = this.coreAGroup.getWorldPosition(new THREE.Vector3());
        const posB = this.coreBGroup.getWorldPosition(new THREE.Vector3());
        this.phase = 'retreat';
        this.phaseTimer = RETREAT_DURATION;
        callbacks.onCoreBreakInterrupt(posA, posB);
        callbacks.onRetreatStart(true, false);
        return;
      }

      this.volleyTimer -= dt;

      if (this.volleySubPhase === 'telegraph') {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * (this.coreChargeActive ? 36 : 26));
        this.dangerFloorMat.opacity = 0.28 + pulse * 0.44;
        this.dangerTeleMat.opacity = 0.28 + pulse * 0.38;
        this.dangerRingMat.opacity = 0.5 + pulse * 0.45;
        this.safePadMat.opacity = 0.32 + pulse * 0.36;
        this.safeRingMat.opacity = 0.65 + pulse * 0.35;
        this.safeBeaconMat.opacity = 0.16 + pulse * 0.18;
        this.coreAMat.emissiveIntensity = 2.2 + pulse * 1.5;
        this.coreBMat.emissiveIntensity = 2.2 + pulse * 1.5;
        this.linkBridgeMat.opacity = 0.65 + pulse * 0.35;

        for (const slot of this.dangerSlots) {
          const wx = getSubLaneWorldX(slot.lane, slot.subLane);
          this.orientBeamFromCore(slot.telegraphBeam, slot.lane, wx, 0, 0.85 + pulse * 0.38);
          slot.impactRing.scale.setScalar(0.75 + pulse * 0.28);
        }
        for (const marker of this.safeMarkers) {
          marker.ringMesh.scale.setScalar(0.92 + pulse * 0.22);
          marker.beaconMesh.scale.set(0.9 + pulse * 0.16, 1, 0.9 + pulse * 0.16);
        }

        if (this.volleyTimer <= 0) {
          this.volleySubPhase = 'fire';
          this.volleyTimer = this.coreChargeActive ? CORE_BLAST_DURATION : SYNC_FIRE_DURATION;
          for (const slot of this.dangerSlots) {
            slot.telegraphBeam.visible = false;
            slot.fireBeamOuter.visible = true;
            slot.fireBeamCore.visible = true;
          }
          callbacks.onBeamFire();
        }
        return;
      }

      if (this.volleySubPhase === 'fire') {
        const firePulse = 0.9 + Math.sin(elapsed * 54) * 0.15;
        this.dangerFloorMat.opacity = 0.82;
        this.dangerBeamMatA.opacity = 0.96 * Math.min(1, firePulse);
        this.dangerBeamMatB.opacity = 0.96 * Math.min(1, firePulse);
        this.dangerCoreMat.opacity = 0.99;
        this.safePadMat.opacity = 0.55;
        this.coreAMat.emissiveIntensity = 3.8;
        this.coreBMat.emissiveIntensity = 3.8;

        for (const slot of this.dangerSlots) {
          const wx = getSubLaneWorldX(slot.lane, slot.subLane);
          this.orientBeamFromCore(slot.fireBeamOuter, slot.lane, wx, 0, firePulse);
          this.orientBeamFromCore(slot.fireBeamCore, slot.lane, wx, 0, firePulse * 0.95);
          slot.impactRing.scale.setScalar(1.05 + Math.sin(elapsed * 42) * 0.24);
        }

        // Check if Slime A or Slime B is outside the synchronized safe zone
        if (!merged && !teamSuperActive && this.beamHitCooldown <= 0) {
          for (const tgt of this.activeDangerTargets) {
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
          const isFinalVolley = this.volleyIndex >= TOTAL_VOLLEYS - 1;
          this.volleySubPhase = 'recover';
          this.volleyTimer = RECOVER_DURATION;
          this.hideAllHazards();
          callbacks.onSyncVolleySurvived(this.currentFormation.label, isFinalVolley);
        }
        return;
      }

      // Recover between volleys
      this.coreAMat.emissiveIntensity = 1.5;
      this.coreBMat.emissiveIntensity = 1.5;
      if (this.volleyTimer <= 0) {
        this.volleyIndex++;
        if (this.volleyIndex >= TOTAL_VOLLEYS) {
          this.phase = 'retreat';
          this.phaseTimer = RETREAT_DURATION;
          this.coreChargeActive = false;
          this.syncBarrierGroup.visible = false;
          this.hideAllHazards();
          callbacks.onRetreatStart(false, false);
        } else {
          this.startNextVolley(level, callbacks);
        }
      }
      return;
    }

    if (this.phase === 'retreat') {
      this.phaseTimer -= dt;
      const t = 1 - Math.max(0, this.phaseTimer / RETREAT_DURATION);
      this.root.position.y += dt * (this.smashedThisEncounter ? 12.8 : 10.6);
      this.root.position.z -= dt * (22.0 + t * t * 18.0);
      if (this.smashedThisEncounter) {
        this.bodyGroup.rotation.z = Math.sin(elapsed * 34) * 0.34;
      } else {
        this.bodyGroup.rotation.z *= Math.exp(-dt * 8);
      }

      if (this.phaseTimer <= 0) {
        this.phase = 'idle';
        this.root.visible = false;
        this.bodyGroup.rotation.set(0, 0, 0);
      }
    }
  }
}
