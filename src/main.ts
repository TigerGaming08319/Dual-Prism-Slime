import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  evaluateCoopAchievements,
  getAchievementDef,
  type CoopAchievementId,
} from './achievements';
import { AudioManager } from './audio';
import { MechanicalPrismBoss } from './boss';
import { TwinCorePrismWarden } from './coopBoss';
import {
  recordCoopRun,
  updateTeamNameInLeaderboard,
  type CoopLeaderboardTab,
} from './coopLeaderboard';
import { getCoopStageDef, getNextCoopStageId, type CoopStageId } from './coopStages';
import { CourseManager, getSubLaneWorldX } from './course';
import {
  getThemeDef,
  type FacePortraitId,
  type JellyThemeId,
} from './customization';
import { createPrismStudioEnvironment } from './environment';
import { SlimeFaceSticker } from './faceTexture';
import { HudController } from './hud';
import { InputController } from './input';
import { getUiStrings, setActiveLocale } from './i18n';
import { getDistanceForLevel, getLevelConfig, getLevelProgress } from './levels';
import { ParticleSystem } from './particles';
import {
  DEFAULT_SAVE,
  evaluateUnlocks,
  flushSave,
  loadSave,
  persistSave,
  registerAutoSave,
} from './platform';
import { ytPlayables, REWARD_IDS } from './ytPlayables';
import {
  applyMergedTheme,
  applyMiniSlimeTheme,
  applySlimeTheme,
  createMiniSlimeVisual,
  createSlimeVisual,
  setSlimeExpression,
  setSlimeQuality,
  type MiniSlimeVisual,
  type SlimeVisual,
} from './slimeMesh';
import { TeamSuperBeamRig } from './teamSuperBeam';
import type {
  BossPhase,
  BossType,
  CoopPlayerStats,
  CoopRunSummary,
  GameHandle,
  GameMode,
  GameStateSnapshot,
  GravityWellMode,
  PrismPowerupKind,
  QualityPreset,
  SaveData,
  ScreenState,
} from './types';

// Lightweight single-pass Ultra 8K clarity finish: clamped contrast-adaptive sharpening,
// subtle outer-corner optical prism dispersion, cinematic vignette, and rich vibrance curve.
const UltraClarityShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.42 },
    uChroma: { value: 0.0011 },
    uVignette: { value: 0.22 },
    uVibrance: { value: 0.1 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uChroma;
    uniform float uVignette;
    uniform float uVibrance;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 centered = vUv - 0.5;
      float radialSq = dot(centered, centered);

      // Subtle optical prism dispersion only near screen corners (keeps center razor-sharp)
      vec3 base;
      if (uChroma > 0.00001) {
        vec2 offset = centered * radialSq * uChroma * 4.0;
        base.r = texture2D(tDiffuse, vUv + offset).r;
        base.g = texture2D(tDiffuse, vUv).g;
        base.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        base = texture2D(tDiffuse, vUv).rgb;
      }

      // Clamped 5-tap contrast-adaptive sharpening (CAS-lite) for crisp 8K micro-detail
      if (uSharpness > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
        vec3 avg = (n + s + e + w) * 0.25;
        vec3 detail = clamp(base - avg, vec3(-0.12), vec3(0.12));
        base += detail * uSharpness;
      }

      // Gentle vibrance lift so candy-prism neon accents sing without clipping highlights
      float luma = dot(base, vec3(0.2126, 0.7152, 0.0722));
      float maxC = max(base.r, max(base.g, base.b));
      float minC = min(base.r, min(base.g, base.b));
      float sat = maxC - minC;
      base = mix(vec3(luma), base, 1.0 + uVibrance * (1.0 - sat));

      // Subtle studio vignette framing the twin tracks
      float vig = 1.0 - smoothstep(0.24, 0.82, radialSq * 2.0) * uVignette;
      base *= vig;

      gl_FragColor = vec4(clamp(base, 0.0, 1.0), 1.0);
    }
  `,
};

const MERGE_DURATION = 3.0;
const MERGE_COOLDOWN = 11.0;
const TEAM_SUPER_DURATION = 4.6;
const TEAM_SUPER_RANGE = 88;
const CRYSTAL_SUPER_CHARGE = 14;
const SYNC_BONUS_WINDOW = 1.5;
const SYNC_BONUS_CHARGE = 18;
const SYNC_BONUS_POINTS = 50;
const FLIP_DURATION = 1.8;
const GRAVITY_BANNER_DURATION = 1.45;
const TRIPLET_DURATION = 6.5;
const INVULN_DURATION = 5.5;
const BASE_SPEED = 15.5;

class DualPrismSlimeGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly clarityPass: ShaderPass;
  private readonly timer = new THREE.Timer();

  private readonly course: CourseManager;
  private readonly boss: MechanicalPrismBoss;
  private readonly coopBoss: TwinCorePrismWarden;
  private readonly teamSuperBeam: TeamSuperBeamRig;
  private readonly particles: ParticleSystem;
  private readonly audio: AudioManager;
  private readonly hud: HudController;
  private readonly input: InputController;

  private readonly faceSticker: SlimeFaceSticker;
  private readonly faceStickerB: SlimeFaceSticker;
  private readonly slimeA: SlimeVisual;
  private readonly slimeB: SlimeVisual;
  private readonly mergedSlime: SlimeVisual;
  private readonly wingmenA: [MiniSlimeVisual, MiniSlimeVisual];
  private readonly wingmenB: [MiniSlimeVisual, MiniSlimeVisual];
  private readonly dirLight: THREE.DirectionalLight;
  private readonly rimLightA: THREE.DirectionalLight;
  private readonly rimLightB: THREE.DirectionalLight;
  private readonly slimeGlowLight: THREE.PointLight;
  private skyMat: THREE.MeshBasicMaterial | null = null;

  private readonly targetBgColor = new THREE.Color(0x1b0d36);
  private readonly targetFogColor = new THREE.Color(0x211042);
  private readonly targetSkyTint = new THREE.Color(0x765aa8);
  private readonly targetRimA = new THREE.Color(0xff4ac8);
  private readonly targetRimB = new THREE.Color(0x2ce8ff);

  private saveData: SaveData = structuredClone(DEFAULT_SAVE);
  private qualityPreset: QualityPreset = 'ultra';
  private gameMode: GameMode = 'solo';
  private coopStage: CoopStageId = 'neon_factory';
  private coopBossSpawnTimer = 6.5;
  private coopBossNextTwinCore = true;
  private lastBossType: BossType = 'none';
  private lastBossCoreBroken = false;

  // Gameplay state
  private screen: ScreenState = 'title';
  private paused = false;
  private manualPaused = false;
  private systemPaused = false;
  private adInProgress = false;
  private bootFinished = false;
  private firstFrameRendered = false;
  private revivedThisRun = false;
  private doubledScoreThisRun = false;
  private runElapsedSec = 0;
  private customizeOpen = false;
  private coopVictoryOpen = false;
  private coopLeaderboardOpen = false;
  private elapsed = 0;
  private distance = 0;
  private bonusScore = 0;
  private crystals = 0;
  private currentLevel = 1;
  private levelName = 'Candy Prism';
  private levelProgress = 0;
  private speed = BASE_SPEED;

  // Per-player & shared Co-op run stats + achievements + stage leaderboard tracking
  private coopBossesSurvived = 0;
  private coopBossBonusTotal = 0;
  private coopP1Stats: CoopPlayerStats = { crystals: 0, smashes: 0, dodges: 0, bossesSurvived: 0 };
  private coopP2Stats: CoopPlayerStats = { crystals: 0, smashes: 0, dodges: 0, bossesSurvived: 0 };
  private runSharedUnlocks: string[] = [];
  private runNewAchievements: CoopAchievementId[] = [];
  private bossChaseHitCount = 0;
  private flawlessBossSurvivals = 0;
  private bossEncounterStartTime: number | null = null;
  private bestBossClearTimeSec: number | null = null;
  private activeCoopRunId = `run_${Date.now()}`;
  private latestSavedCoopRunId: string | null = null;
  private latestSavedCoopIsRecord = false;
  private nearMissWallIds = new Set<number>();
  private nearMissBarrierIds = new Set<number>();
  private lastCoopSummary: CoopRunSummary | null = null;
  private mergeAnnouncerToggle = false;

  // Shared Team Super Meter & Synchronized Beam Smash state
  private teamSuperCharge = 0; // 0..100
  private teamSuperActive = false;
  private teamSuperTimeLeft = 0;
  private teamSuperUsedCount = 0;
  private lastCrystalTimeA = -10;
  private lastCrystalTimeB = -10;
  private superShatterSfxCooldown = 0;

  private slimeALane = 0; // -1, 0, +1
  private slimeBLane = 0;
  private slimeAX = getSubLaneWorldX('A', 0);
  private slimeBX = getSubLaneWorldX('B', 0);
  private slimeAVelX = 0;
  private slimeBVelX = 0;
  private slimeASquash = 0;
  private slimeASquashVel = 0;
  private slimeBSquash = 0;
  private slimeBSquashVel = 0;
  private slimeAZ = 0;
  private slimeBZ = 0;
  private slimeTrailAccum = 0;

  // Merge-Smash state (3.0s duration)
  private merged = false;
  private mergeTimeLeft = 0;
  private mergeCooldown = 0;
  private mergeTrailAccum = 0;
  private mergeSquash = 0;
  private mergeSquashVel = 0;

  // Sticky Mirror-Flip / Co-op Steering Inversion state
  private flipTimeA = 0;
  private flipTimeB = 0;

  // Gravity Well pulse state
  private gravityMode: 'none' | GravityWellMode = 'none';
  private gravityTimeLeft = 0;

  // Prism Powerup states (Triplet Split & Invulnerability Shield)
  private tripletTimeLeft = 0;
  private invulnTimeLeft = 0;

  // Camera juice (trauma-based multi-axis shake + recoil punch)
  private shakeTrauma = 0;
  private shakeTime = 0;
  private shakePunchZ = 0;
  private shakeFovKick = 0;
  private readonly baseCamPos = new THREE.Vector3(0, 5.2, 6.9);
  private readonly camLookAt = new THREE.Vector3(0, 0.55, -5.8);

  private rafId = 0;
  private readonly onResizeBound: () => void;

  constructor() {
    ytPlayables.installHealthHooks();

    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x160a30);
    this.scene.fog = new THREE.FogExp2(0x1b0c3a, 0.0082);

    // High-contrast procedural studio + candy-prism nebula environment map for realistic jelly & crystal reflections
    this.scene.environment = createPrismStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 1.22;

    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 220);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.camLookAt);

    // Rich cinematic candy-prism studio lighting with strong rim separation & dynamic track reflection light
    const hemi = new THREE.HemisphereLight(0xf6d4ff, 0x180a38, 0.88);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfffaff, 2.05);
    this.dirLight.position.set(7.5, 18.5, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 50;
    this.dirLight.shadow.camera.left = -10.5;
    this.dirLight.shadow.camera.right = 10.5;
    this.dirLight.shadow.camera.top = 12;
    this.dirLight.shadow.camera.bottom = -16;
    this.dirLight.shadow.bias = -0.00025;
    this.dirLight.shadow.normalBias = 0.018;
    this.dirLight.shadow.radius = 2.2;
    this.scene.add(this.dirLight);

    this.rimLightA = new THREE.DirectionalLight(0xff44cc, 1.38);
    this.rimLightA.position.set(-11, 7.2, -12);
    this.scene.add(this.rimLightA);

    this.rimLightB = new THREE.DirectionalLight(0x22eeff, 1.38);
    this.rimLightB.position.set(11, 7.2, -12);
    this.scene.add(this.rimLightB);

    // Dynamic point light for real-time candy-prism glow reflections across the wet-glossy tracks
    this.slimeGlowLight = new THREE.PointLight(0xff94e8, 2.6, 15, 1.65);
    this.slimeGlowLight.position.set(0, 1.8, 0.5);
    this.scene.add(this.slimeGlowLight);

    // Post-processing pipeline: WebGL2 4x MSAA + tuned selective bloom + OutputPass + Ultra 8K clarity finish
    const msaaSamples = this.renderer.capabilities.isWebGL2 ? 4 : 0;
    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: msaaSamples,
    });
    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.34,
      0.44,
      0.96
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.clarityPass = new ShaderPass(UltraClarityShader);
    this.clarityPass.uniforms.uResolution.value.set(width * dpr, height * dpr);
    this.composer.addPass(this.clarityPass);

    // Sky backdrop dome
    this.setupSkyBackdrop();

    // Core systems
    this.course = new CourseManager(this.scene);
    this.boss = new MechanicalPrismBoss(this.scene);
    this.coopBoss = new TwinCorePrismWarden(this.scene);
    this.teamSuperBeam = new TeamSuperBeamRig(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.audio = new AudioManager(false, ytPlayables.isAudioEnabled());

    // Slimes + Triplet Split mini-slime wingmen
    this.faceSticker = new SlimeFaceSticker('prism_pop');
    this.faceStickerB = new SlimeFaceSticker('cheeky_wink');
    this.slimeA = createSlimeVisual('A', this.faceSticker);
    this.slimeB = createSlimeVisual('B', this.faceStickerB);
    this.mergedSlime = createSlimeVisual('merged', this.faceSticker);
    this.mergedSlime.root.visible = false;

    this.wingmenA = [
      createMiniSlimeVisual(0xff289f, 0x8f0d5b),
      createMiniSlimeVisual(0xff289f, 0x8f0d5b),
    ];
    this.wingmenB = [
      createMiniSlimeVisual(0x00c8ff, 0x044d78),
      createMiniSlimeVisual(0x00c8ff, 0x044d78),
    ];

    this.slimeA.root.position.set(this.slimeAX, 0, 0);
    this.slimeB.root.position.set(this.slimeBX, 0, 0);
    this.mergedSlime.root.position.set(0, 0, 0);

    this.scene.add(this.slimeA.root);
    this.scene.add(this.slimeB.root);
    this.scene.add(this.mergedSlime.root);
    for (const w of [...this.wingmenA, ...this.wingmenB]) {
      this.scene.add(w.root);
    }

    // HUD & Input
    this.hud = new HudController({
      onStart: () => {
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.customizeOpen = false;
        this.coopLeaderboardOpen = false;
        this.startRun();
      },
      onRestart: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        void this.handleRetryFromUi();
      },
      onCoopContinue: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.continueCoopRun();
      },
      onMainMenu: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        void this.handleMainMenuFromUi();
      },
      onToggleMute: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        const userMuted = this.audio.toggleMute();
        this.hud.setMutedIcon(this.audio.isMuted());
        this.saveData.muted = userMuted;
        void persistSave(this.saveData);
      },
      onTogglePause: () => {
        if (this.adInProgress || this.systemPaused) return;
        if (this.coopLeaderboardOpen) {
          this.closeCoopLeaderboard();
          return;
        }
        if (this.screen !== 'playing' || this.coopVictoryOpen) return;
        if (this.customizeOpen) {
          this.closeCustomize();
          return;
        }
        this.manualPaused = !this.manualPaused;
        this.paused = this.manualPaused || this.systemPaused || this.adInProgress;
        if (this.paused) {
          this.audio.stopGravityWellPitch();
        }
        this.hud.setPausedIcon(this.paused);
        this.syncWindowState();
      },
      onResume: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.manualPaused = false;
        this.paused = this.systemPaused || this.adInProgress;
        this.customizeOpen = false;
        this.coopLeaderboardOpen = false;
        this.hud.setPausedIcon(this.paused);
        this.syncWindowState();
      },
      onMergeClick: () => {
        if (this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.triggerMerge();
      },
      onTeamSuperClick: () => {
        if (this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.triggerTeamSuper();
      },
      onOpenCustomize: () => {
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.openCustomize();
      },
      onCloseCustomize: () => {
        this.audio.play('ui_click');
        this.closeCustomize();
      },
      onOpenCoopLeaderboard: (tab) => {
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.openCoopLeaderboard(tab);
      },
      onCloseCoopLeaderboard: () => {
        this.audio.play('ui_click');
        this.closeCoopLeaderboard();
      },
      onUpdateTeamName: (name) => {
        this.setCoopTeamName(name);
      },
      onSelectPortrait: (slot, id) => {
        this.audio.unlockAndStartBgm();
        if (this.selectPortrait(id, slot)) {
          this.audio.play('crystal', slot === 'A' ? 1.15 : 1.24);
        }
      },
      onSelectTheme: (slot, id) => {
        this.audio.unlockAndStartBgm();
        if (this.selectTheme(slot, id)) {
          this.audio.play('squish', 1.12);
        }
      },
      onToggleQuality: () => {
        this.audio.play('ui_click');
        this.setQuality(this.qualityPreset === 'ultra' ? 'high' : 'ultra');
      },
      onSelectMode: (mode) => {
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.setGameMode(mode);
      },
      onSelectCoopStage: (stageId) => {
        this.audio.unlockAndStartBgm();
        this.audio.play('ui_click');
        this.selectCoopStage(stageId);
      },
      onReviveWithAd: () => {
        void this.handleReviveWithAd();
      },
      onDoubleScoreWithAd: () => {
        void this.handleDoubleScoreWithAd();
      },
    });

    this.input = new InputController(this.canvas, {
      onMove: (dir) => {
        if (this.customizeOpen || this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.moveMirrored(dir);
      },
      onMoveSlime: (slot, dir) => {
        if (this.customizeOpen || this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.moveSlime(slot, dir);
      },
      onMerge: () => {
        if (this.customizeOpen || this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.triggerMerge();
      },
      onTeamSuper: () => {
        if (this.customizeOpen || this.coopVictoryOpen || this.coopLeaderboardOpen) return;
        this.audio.unlockAndStartBgm();
        this.triggerTeamSuper();
      },
      onToggleMute: () => {
        if (this.adInProgress || this.systemPaused) return;
        this.audio.unlockAndStartBgm();
        const userMuted = this.audio.toggleMute();
        this.hud.setMutedIcon(this.audio.isMuted());
        this.saveData.muted = userMuted;
        void persistSave(this.saveData);
      },
      onTogglePause: () => {
        if (this.adInProgress || this.systemPaused) return;
        if (this.coopLeaderboardOpen) {
          this.closeCoopLeaderboard();
          return;
        }
        if (this.customizeOpen) {
          this.closeCustomize();
          return;
        }
        if (this.screen !== 'playing' || this.coopVictoryOpen) return;
        this.manualPaused = !this.manualPaused;
        this.paused = this.manualPaused || this.systemPaused || this.adInProgress;
        if (this.paused) {
          this.audio.stopGravityWellPitch();
        }
        this.hud.setPausedIcon(this.paused);
        this.syncWindowState();
      },
      onPrimaryAction: () => {
        if (this.adInProgress || this.systemPaused || this.customizeOpen || this.coopLeaderboardOpen) return;
        if (this.coopVictoryOpen) {
          this.audio.unlockAndStartBgm();
          this.audio.play('ui_click');
          if (this.screen === 'playing') {
            this.continueCoopRun();
          } else {
            void this.handleRetryFromUi();
          }
          return;
        }
        if (this.screen === 'title' || this.screen === 'gameover') {
          this.audio.unlockAndStartBgm();
          this.audio.play('ui_click');
          if (this.screen === 'gameover') {
            void this.handleRetryFromUi();
          } else {
            this.startRun();
          }
        }
      },
    });

    this.hud.setMutedIcon(this.audio.isMuted());
    this.bindPlayablesLifecycle();

    // Resize & WebGL context loss handlers
    this.onResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.rafId);
      ytPlayables.logWarning();
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.timer.reset();
      this.animate();
    });

    this.handleResize();
    this.registerWindowHandle();
    this.timer.reset();
    this.animate();
    void this.boot().catch((err) => {
      console.error('Dual Prism Slime boot error:', err);
      ytPlayables.logError();
      this.hud.hideBootSplash();
      ytPlayables.notifyGameReady();
    });
  }

  private bindPlayablesLifecycle(): void {
    ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
      this.audio.setSystemAudioEnabled(isAudioEnabled);
      this.hud.setMutedIcon(this.audio.isMuted());
    });

    ytPlayables.onPause(() => {
      this.systemPaused = true;
      this.paused = true;
      this.input.setEnabled(false);
      this.audio.stopGravityWellPitch();
      this.audio.suspendForPause();
      this.hud.setPausedIcon(true);
      this.hud.setMutedIcon(this.audio.isMuted());
      if (this.screen === 'playing') {
        const currentScore = this.getTotalScore();
        const distFloor = Math.floor(this.distance);
        if (currentScore > this.saveData.bestScore) this.saveData.bestScore = currentScore;
        if (distFloor > this.saveData.bestDistance) this.saveData.bestDistance = distFloor;
        if (this.currentLevel > this.saveData.maxLevel) this.saveData.maxLevel = this.currentLevel;
        evaluateUnlocks(this.saveData);
      }
      void flushSave(this.saveData);
      this.syncWindowState();
    });

    ytPlayables.onResume(() => {
      this.systemPaused = false;
      this.timer.reset();
      if (!this.adInProgress && !this.manualPaused) {
        this.paused = false;
        this.input.setEnabled(true);
      }
      this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
      this.audio.resumeFromPause();
      this.hud.setMutedIcon(this.audio.isMuted());
      this.hud.setPausedIcon(this.paused);
      void ytPlayables.getLanguage().then((tag) => {
        setActiveLocale(tag);
        this.hud.applyLocalization();
      });
      this.syncWindowState();
    });
  }

  private async showInterstitialAdSafe(): Promise<void> {
    if (this.adInProgress || !ytPlayables.canRequestInterstitial()) return;
    this.adInProgress = true;
    this.paused = true;
    this.input.setEnabled(false);
    this.audio.stopGravityWellPitch();
    this.audio.suspendForPause();
    this.hud.setAdButtonsBusy(true);
    try {
      await ytPlayables.requestInterstitialAd();
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      this.hud.setAdButtonsBusy(false);
      if (!this.systemPaused && !this.manualPaused) {
        this.paused = false;
        this.input.setEnabled(true);
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMutedIcon(this.audio.isMuted());
      }
    }
  }

  private async handleRetryFromUi(): Promise<void> {
    if (this.adInProgress || this.systemPaused) return;
    if (this.screen === 'gameover' && this.runElapsedSec >= 10) {
      await this.showInterstitialAdSafe();
    }
    this.customizeOpen = false;
    this.coopVictoryOpen = false;
    this.coopLeaderboardOpen = false;
    this.startRun();
  }

  private async handleMainMenuFromUi(): Promise<void> {
    if (this.adInProgress || this.systemPaused) return;
    if (this.screen === 'gameover' && this.runElapsedSec >= 10) {
      await this.showInterstitialAdSafe();
    }
    this.returnToTitle();
  }

  private async handleReviveWithAd(): Promise<void> {
    if (this.adInProgress || this.systemPaused || this.revivedThisRun || this.screen !== 'gameover') {
      return;
    }
    this.adInProgress = true;
    this.paused = true;
    this.input.setEnabled(false);
    this.audio.stopGravityWellPitch();
    this.audio.suspendForPause();
    this.hud.setAdButtonsBusy(true);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.REVIVE_RUN);
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      this.hud.setAdButtonsBusy(false);
      if (!this.systemPaused && !this.manualPaused) {
        this.paused = false;
        this.input.setEnabled(true);
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMutedIcon(this.audio.isMuted());
      }
    }

    if (!earned) {
      this.hud.showCallout(getUiStrings().adUnavailable);
      return;
    }

    this.revivedThisRun = true;
    this.screen = 'playing';
    this.manualPaused = false;
    this.paused = this.systemPaused;
    this.coopVictoryOpen = false;
    this.lastCoopSummary = null;
    this.customizeOpen = false;
    this.coopLeaderboardOpen = false;
    this.merged = false;
    this.mergeTimeLeft = 0;
    this.mergedSlime.root.visible = false;
    this.slimeA.root.visible = true;
    this.slimeB.root.visible = true;
    this.hud.setPausedIcon(this.paused);

    // Clear nearby hazards around the slimes and grant 4s of Prism Shield protection
    for (let i = this.course.walls.length - 1; i >= 0; i--) {
      const w = this.course.walls[i];
      if (w.z > -20 && w.z < 6) {
        this.course.removeWall(w);
      }
    }
    for (let i = this.course.movingBarriers.length - 1; i >= 0; i--) {
      const b = this.course.movingBarriers[i];
      if (b.z > -20 && b.z < 6) {
        this.course.removeMovingBarrier(b);
      }
    }
    this.boss.reset();
    this.coopBoss.reset();
    this.flipTimeA = 0;
    this.flipTimeB = 0;
    this.slimeA.flipRing.visible = false;
    this.slimeB.flipRing.visible = false;
    this.invulnTimeLeft = Math.max(this.invulnTimeLeft, 4.0);
    setSlimeExpression(this.slimeA, 'hype');
    setSlimeExpression(this.slimeB, 'hype');

    this.audio.unlockAndStartBgm();
    this.audio.play('levelup', 1.15);
    this.particles.spawnLevelUpBurst(this.slimeA.root.position, this.slimeB.root.position);
    this.hud.showCallout(getUiStrings().reviveCallout);
    this.syncWindowState();
  }

  private async handleDoubleScoreWithAd(): Promise<void> {
    if (
      this.adInProgress ||
      this.systemPaused ||
      this.doubledScoreThisRun ||
      this.screen !== 'gameover'
    ) {
      return;
    }
    const oldScore = this.getTotalScore();
    if (oldScore <= 0) return;

    this.adInProgress = true;
    this.paused = true;
    this.input.setEnabled(false);
    this.audio.stopGravityWellPitch();
    this.audio.suspendForPause();
    this.hud.setAdButtonsBusy(true);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.DOUBLE_SCORE);
    } finally {
      this.adInProgress = false;
      this.timer.reset();
      this.hud.setAdButtonsBusy(false);
      if (!this.systemPaused && !this.manualPaused) {
        this.paused = false;
        this.input.setEnabled(true);
        this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
        this.audio.resumeFromPause();
        this.hud.setMutedIcon(this.audio.isMuted());
      }
    }

    if (!earned) {
      this.hud.showCallout(getUiStrings().adUnavailable);
      return;
    }

    this.doubledScoreThisRun = true;
    this.bonusScore += oldScore;
    const newScore = this.getTotalScore();
    const isNewRecord = newScore > this.saveData.bestScore;
    if (isNewRecord) {
      this.saveData.bestScore = newScore;
    }

    const idx = this.saveData.leaderboard.findIndex(
      (e) => e.score === oldScore && e.level === this.currentLevel
    );
    if (idx >= 0) {
      this.saveData.leaderboard[idx] = {
        ...this.saveData.leaderboard[idx],
        score: newScore,
      };
      this.saveData.leaderboard.sort((a, b) => b.score - a.score);
      this.saveData.leaderboard = this.saveData.leaderboard.slice(0, 5);
    }

    let coopPlacement: { stageRank: number; allRank: number; isNewStageRecord: boolean; entryId: string } | null = null;
    if (this.gameMode === 'coop') {
      coopPlacement = this.saveCoopRunToLeaderboard();
    }

    const unlocked = evaluateUnlocks(this.saveData);
    this.recordNewUnlocks(unlocked);
    this.checkAndNotifyCoopAchievements(false);
    void persistSave(this.saveData);
    void ytPlayables.sendScore(this.saveData.bestScore);

    this.hud.showGameOver(
      newScore,
      this.currentLevel,
      this.saveData.bestScore,
      isNewRecord,
      this.saveData.leaderboard,
      !this.revivedThisRun,
      false
    );

    if (this.gameMode === 'coop' && coopPlacement) {
      const summary = this.buildCoopSummary(
        'run_complete',
        false,
        this.coopBossBonusTotal,
        isNewRecord,
        coopPlacement
      );
      this.lastCoopSummary = summary;
      this.hud.showCoopSummary(summary, this.getSnapshot(), !this.revivedThisRun, false);
    }

    this.audio.unlockAndStartBgm();
    this.audio.play('levelup', 1.2);
    this.hud.showCallout(getUiStrings().doubleScoreCallout);
    this.syncWindowState();
  }

  private setupSkyBackdrop(): Promise<void> {
    const loader = new THREE.TextureLoader();
    return new Promise((resolve) => {
      loader.load(
        'assets/textures/sky_backdrop.png',
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
          const skyGeo = new THREE.SphereGeometry(148, 32, 20);
          this.skyMat = new THREE.MeshBasicMaterial({
            map: tex,
            color: new THREE.Color(0x765aa8),
            side: THREE.BackSide,
            fog: false,
          });
          const sky = new THREE.Mesh(skyGeo, this.skyMat);
          sky.rotation.y = Math.PI * 0.5;
          this.scene.add(sky);
          resolve();
        },
        undefined,
        () => {
          ytPlayables.logWarning();
          resolve();
        }
      );
    });
  }

  private async boot(): Promise<void> {
    const fontsReady = document.fonts?.ready
      ? Promise.race([
          document.fonts.ready.catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 500)),
        ])
      : Promise.resolve();

    const savePromise = loadSave().then((loaded) => {
      this.saveData = loaded;
      this.audio.setMuted(loaded.muted);
      this.hud.setMutedIcon(this.audio.isMuted());
      this.applyCurrentCustomization();
      registerAutoSave(() => this.saveData);
      this.syncWindowState();
    });

    const langPromise = ytPlayables.getLanguage().then((tag) => {
      setActiveLocale(tag);
      this.hud.applyLocalization();
    });

    // Load sky backdrop asynchronously so it doesn't delay gameReady() past the 5s target
    void this.setupSkyBackdrop();

    await Promise.all([
      fontsReady,
      savePromise,
      langPromise,
      this.course.initAssets(this.renderer.capabilities.getMaxAnisotropy()),
    ]);

    this.applyCurrentCustomization();
    this.setQuality(this.qualityPreset);
    this.course.reset();
    this.bootFinished = true;
    this.timer.reset();

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    this.hud.hideBootSplash();
    ytPlayables.notifyGameReady();
  }

  private getTargetPixelRatio(): number {
    const native = window.devicePixelRatio || 1;
    const isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (this.qualityPreset === 'high') {
      return Math.min(native, 1.25);
    }
    // ULTRA 8K: full native high-DPI crispness (up to 2.5x desktop, 2x mobile) while staying 60fps
    return Math.min(native, isCoarse ? 2 : 2.5);
  }

  public setQuality(preset: QualityPreset): void {
    this.qualityPreset = preset;
    const isUltra = preset === 'ultra';
    const dpr = this.getTargetPixelRatio();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.renderer.toneMappingExposure = isUltra ? 1.08 : 1.02;
    this.scene.environmentIntensity = isUltra ? 1.22 : 0.82;

    // Crisp shadow map resolution & softness scaling
    const targetShadowSize = isUltra ? 2048 : 1024;
    if (this.dirLight.shadow.mapSize.x !== targetShadowSize) {
      this.dirLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      if (this.dirLight.shadow.map) {
        this.dirLight.shadow.map.dispose();
        this.dirLight.shadow.map = null;
      }
    }
    this.dirLight.shadow.radius = isUltra ? 2.2 : 1.4;

    // Studio rim & key intensity balance
    this.dirLight.intensity = isUltra ? 2.05 : 1.75;
    this.rimLightA.intensity = isUltra ? 1.38 : 0.9;
    this.rimLightB.intensity = isUltra ? 1.38 : 0.9;

    // Tuned selective bloom (pops neon rails & crystals without blowing out highlights)
    this.bloomPass.strength = isUltra ? 0.34 : 0.18;
    this.bloomPass.radius = isUltra ? 0.44 : 0.3;
    this.bloomPass.threshold = isUltra ? 0.96 : 1.08;

    // Ultra 8K clarity finish uniforms (zero shader recompile on toggle)
    this.clarityPass.uniforms.uSharpness.value = isUltra ? 0.42 : 0.1;
    this.clarityPass.uniforms.uChroma.value = isUltra ? 0.0011 : 0.0;
    this.clarityPass.uniforms.uVignette.value = isUltra ? 0.22 : 0.1;
    this.clarityPass.uniforms.uVibrance.value = isUltra ? 0.1 : 0.0;

    // Sync course textures/materials, jelly slimes, and sparkles
    this.course.setQuality(preset, maxAniso);
    this.particles.setQuality(preset);
    setSlimeQuality(this.slimeA, preset, maxAniso);
    setSlimeQuality(this.slimeB, preset, maxAniso);
    setSlimeQuality(this.mergedSlime, preset, maxAniso);

    this.handleResize();
    this.hud.setQualityLabel(preset);
    this.syncWindowState();
  }

  private applyCurrentCustomization(): void {
    this.faceSticker.setPortrait(this.saveData.selectedPortrait);
    this.faceStickerB.setPortrait(this.saveData.selectedPortraitB);
    const themeA = getThemeDef(this.saveData.selectedThemeA);
    const themeB = getThemeDef(this.saveData.selectedThemeB);
    applySlimeTheme(this.slimeA, themeA);
    applySlimeTheme(this.slimeB, themeB);
    applyMergedTheme(this.mergedSlime, themeA, themeB);
    for (const w of this.wingmenA) applyMiniSlimeTheme(w, themeA);
    for (const w of this.wingmenB) applyMiniSlimeTheme(w, themeB);
    this.course.applySlimeThemeAccents(themeA, themeB);
  }

  public openCustomize(): void {
    this.customizeOpen = true;
    this.coopLeaderboardOpen = false;
    const snap = this.getSnapshot();
    this.hud.refreshCustomizeModal(snap);
    this.syncWindowState();
  }

  public closeCustomize(): void {
    this.customizeOpen = false;
    if (this.coopVictoryOpen && this.lastCoopSummary) {
      const canAd = this.screen === 'gameover';
      this.hud.showCoopSummary(
        this.lastCoopSummary,
        this.getSnapshot(),
        canAd && !this.revivedThisRun,
        canAd && !this.doubledScoreThisRun && this.getTotalScore() > 0
      );
    }
    this.syncWindowState();
  }

  public openCoopLeaderboard(tab?: CoopLeaderboardTab): void {
    this.coopLeaderboardOpen = true;
    this.customizeOpen = false;
    const targetTab: CoopLeaderboardTab =
      tab ?? (this.gameMode === 'coop' ? this.coopStage : 'all');
    this.hud.refreshCoopLeaderboardModal(
      this.saveData.coopLeaderboard,
      targetTab,
      this.latestSavedCoopRunId,
      this.latestSavedCoopIsRecord
    );
    this.syncWindowState();
  }

  public closeCoopLeaderboard(): void {
    this.coopLeaderboardOpen = false;
    if (this.coopVictoryOpen && this.lastCoopSummary) {
      this.lastCoopSummary.teamName = this.saveData.coopLeaderboard.teamName;
      const canAd = this.screen === 'gameover';
      this.hud.showCoopSummary(
        this.lastCoopSummary,
        this.getSnapshot(),
        canAd && !this.revivedThisRun,
        canAd && !this.doubledScoreThisRun && this.getTotalScore() > 0
      );
    }
    this.syncWindowState();
  }

  public setCoopTeamName(name: string): string {
    const clean = updateTeamNameInLeaderboard(
      this.saveData.coopLeaderboard,
      name,
      this.latestSavedCoopRunId
    );
    if (this.lastCoopSummary) {
      this.lastCoopSummary.teamName = clean;
    }
    this.hud.syncTeamNameInputs(clean);
    if (this.coopLeaderboardOpen) {
      this.hud.refreshCoopLeaderboardModal(
        this.saveData.coopLeaderboard,
        undefined,
        this.latestSavedCoopRunId,
        this.latestSavedCoopIsRecord
      );
    }
    void persistSave(this.saveData);
    this.syncWindowState();
    return clean;
  }

  public selectPortrait(id: FacePortraitId, slot: 'A' | 'B' = 'A'): boolean {
    if (!this.saveData.unlockedPortraits.includes(id)) return false;
    if (slot === 'A') {
      this.saveData.selectedPortrait = id;
      this.slimeASquashVel += 3.6;
    } else {
      this.saveData.selectedPortraitB = id;
      this.slimeBSquashVel += 3.6;
    }
    this.applyCurrentCustomization();
    void persistSave(this.saveData);
    const snap = this.getSnapshot();
    this.hud.refreshCustomizeModal(snap);
    this.syncWindowState();
    return true;
  }

  public selectTheme(slot: 'A' | 'B', id: JellyThemeId): boolean {
    if (!this.saveData.unlockedThemes.includes(id)) return false;
    if (slot === 'A') {
      this.saveData.selectedThemeA = id;
      this.slimeASquashVel += 3.8;
    } else {
      this.saveData.selectedThemeB = id;
      this.slimeBSquashVel += 3.8;
    }
    this.applyCurrentCustomization();
    void persistSave(this.saveData);
    const snap = this.getSnapshot();
    this.hud.refreshCustomizeModal(snap);
    this.syncWindowState();
    return true;
  }

  private recordNewUnlocks(unlocked: string[]): void {
    for (const item of unlocked) {
      if (!this.runSharedUnlocks.includes(item)) {
        this.runSharedUnlocks.push(item);
      }
    }
  }

  private checkAndNotifyUnlocks(): void {
    const unlocked = evaluateUnlocks(this.saveData);
    if (unlocked.length > 0) {
      this.recordNewUnlocks(unlocked);
      void persistSave(this.saveData);
      this.hud.showCallout(`UNLOCKED: ${unlocked[0]}!`);
    }
  }

  private checkAndNotifyCoopAchievements(showCallout = true): void {
    if (this.gameMode !== 'coop') return;
    const newlyUnlocked = evaluateCoopAchievements(this.saveData.unlockedAchievements, {
      isCoop: true,
      flawlessBossSurvivals: this.flawlessBossSurvivals,
      totalScore: this.getTotalScore(),
      teamSuperUsedInCoop: this.teamSuperUsedCount,
      runCrystals: this.crystals,
      bossesSurvivedInRun: this.coopBossesSurvived,
    });
    if (newlyUnlocked.length > 0) {
      for (const id of newlyUnlocked) {
        if (!this.saveData.unlockedAchievements.includes(id)) {
          this.saveData.unlockedAchievements.push(id);
        }
        if (!this.runNewAchievements.includes(id)) {
          this.runNewAchievements.push(id);
        }
      }
      void persistSave(this.saveData);
      if (showCallout) {
        const first = getAchievementDef(newlyUnlocked[0]);
        this.hud.showCallout(`🏆 BADGE: ${first.name.toUpperCase()}!`);
      }
    }
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 66 : aspect < 1.15 ? 58 : 49;
    this.camera.updateProjectionMatrix();

    this.baseCamPos.set(0, aspect < 0.85 ? 6.8 : 5.2, aspect < 0.85 ? 9.8 : 6.9);
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    this.clarityPass.uniforms.uResolution.value.set(width * dpr, height * dpr);
  }

  private getTotalScore(): number {
    return Math.floor(this.distance) + this.bonusScore;
  }

  private saveCoopRunToLeaderboard(): {
    stageRank: number;
    allRank: number;
    isNewStageRecord: boolean;
    entryId: string;
  } {
    const res = recordCoopRun(this.saveData.coopLeaderboard, {
      runId: this.activeCoopRunId,
      stageId: this.coopStage,
      distance: Math.floor(this.distance),
      score: this.getTotalScore(),
      level: this.currentLevel,
      bossClearTimeSec: this.bestBossClearTimeSec,
      bossesDefeated: this.coopBossesSurvived,
      badges: [...this.saveData.unlockedAchievements],
    });
    this.latestSavedCoopRunId = res.entry.id;
    this.latestSavedCoopIsRecord = res.isNewStageRecord;
    return {
      stageRank: res.stageRank,
      allRank: res.allRank,
      isNewStageRecord: res.isNewStageRecord,
      entryId: res.entry.id,
    };
  }

  private buildCoopSummary(
    context: 'boss_victory' | 'run_complete',
    bossSmashed: boolean,
    coopBonusAwarded: number,
    isNewRecord: boolean,
    lbPlacement: { stageRank: number; allRank: number; isNewStageRecord: boolean; entryId: string }
  ): CoopRunSummary {
    const stageDef = getCoopStageDef(this.coopStage);
    return {
      context,
      bossSmashed,
      bossType: this.lastBossType,
      coreBroken: this.lastBossCoreBroken,
      coopStageId: this.coopStage,
      coopStageName: stageDef.name,
      coopBonusAwarded,
      combinedDistance: Math.floor(this.distance),
      totalScore: this.getTotalScore(),
      bestScore: Math.floor(Math.max(this.saveData.bestScore, this.getTotalScore())),
      level: this.currentLevel,
      levelName: this.levelName,
      isNewRecord,
      bossesSurvived: this.coopBossesSurvived,
      bossClearTimeSec: this.bestBossClearTimeSec,
      stageRank: lbPlacement.stageRank,
      allRank: lbPlacement.allRank,
      isNewStageRecord: lbPlacement.isNewStageRecord,
      teamName: this.saveData.coopLeaderboard.teamName,
      runEntryId: lbPlacement.entryId,
      p1: { ...this.coopP1Stats },
      p2: { ...this.coopP2Stats },
      sharedUnlocks: [...this.runSharedUnlocks],
      unlockedAchievements: [...this.saveData.unlockedAchievements],
      newlyUnlockedAchievements: [...this.runNewAchievements],
    };
  }

  public presentCoopBossVictory(smashed: boolean, bossType: BossType = 'mechanical', coreBroken = false): void {
    this.lastBossType = bossType;
    this.lastBossCoreBroken = coreBroken;
    const coopBonus = coreBroken ? 500 : smashed ? 250 : 200;
    this.bonusScore += coopBonus;
    this.coopBossBonusTotal += coopBonus;

    const totalScore = this.getTotalScore();
    const distFloor = Math.floor(this.distance);
    const isNewRecord = totalScore > this.saveData.bestScore;
    if (isNewRecord) this.saveData.bestScore = totalScore;
    if (distFloor > this.saveData.bestDistance) this.saveData.bestDistance = distFloor;
    if (this.currentLevel > this.saveData.maxLevel) this.saveData.maxLevel = this.currentLevel;

    const unlocked = evaluateUnlocks(this.saveData);
    this.recordNewUnlocks(unlocked);
    this.checkAndNotifyCoopAchievements(false);
    const lbPlacement = this.saveCoopRunToLeaderboard();
    void persistSave(this.saveData);
    void ytPlayables.sendScore(this.saveData.bestScore);

    this.audio.stopGravityWellPitch();
    this.audio.playCoopVictoryFanfare();
    if (!coreBroken) {
      this.audio.playAnnouncer('announcer_victory', 'Co-op victory! Champions!');
      this.audio.playCrowdCheer(2.2, 1.05);
    }
    this.particles.spawnLevelUpBurst(this.slimeA.root.position, this.slimeB.root.position);
    this.hud.pulseScore();

    this.coopVictoryOpen = true;
    const summary = this.buildCoopSummary('boss_victory', smashed, coopBonus, isNewRecord, lbPlacement);
    this.lastCoopSummary = summary;
    const snap = this.getSnapshot();
    this.hud.showCoopSummary(summary, snap);
    this.syncWindowState();
  }

  public continueCoopRun(): void {
    if (!this.coopVictoryOpen) return;
    this.coopVictoryOpen = false;
    this.coopLeaderboardOpen = false;
    this.paused = false;
    this.customizeOpen = false;
    if (this.screen === 'playing') {
      // Advance to the next themed Co-op Stage seamlessly with a brief grace shield & fresh stage leaderboard run ID!
      const nextStageId = getNextCoopStageId(this.coopStage);
      this.coopStage = nextStageId;
      this.activeCoopRunId = `run_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      this.bestBossClearTimeSec = null;
      this.bossEncounterStartTime = null;
      const nextStage = getCoopStageDef(nextStageId);
      this.hud.setCoopStage(nextStageId);
      this.course.setCoopStage(nextStageId);
      this.invulnTimeLeft = Math.max(this.invulnTimeLeft, 2.2);
      this.audio.playStageTransitionFanfare();
      this.hud.showStageBanner(nextStage.stageNumber, nextStage.name, nextStage.subtitle);
      this.hud.showCallout(`STAGE ${nextStage.stageNumber}: ${nextStage.shortName.toUpperCase()}!`);
    }
    this.hud.setPausedIcon(false);
    this.syncWindowState();
  }

  public returnToTitle(): void {
    this.screen = 'title';
    this.manualPaused = false;
    this.paused = this.systemPaused || this.adInProgress;
    this.customizeOpen = false;
    this.coopVictoryOpen = false;
    this.coopLeaderboardOpen = false;
    this.lastCoopSummary = null;
    this.audio.stopGravityWellPitch();
    this.hud.setPausedIcon(this.paused);

    this.merged = false;
    this.mergeTimeLeft = 0;
    this.mergeCooldown = 0;
    this.teamSuperCharge = 0;
    this.teamSuperActive = false;
    this.teamSuperTimeLeft = 0;
    this.teamSuperUsedCount = 0;
    this.lastCrystalTimeA = -10;
    this.lastCrystalTimeB = -10;
    this.bossChaseHitCount = 0;
    this.flawlessBossSurvivals = 0;
    this.bossEncounterStartTime = null;
    this.bestBossClearTimeSec = null;
    this.runNewAchievements = [];
    this.teamSuperBeam.setActive(false);
    this.flipTimeA = 0;
    this.flipTimeB = 0;
    this.gravityMode = 'none';
    this.gravityTimeLeft = 0;
    this.tripletTimeLeft = 0;
    this.invulnTimeLeft = 0;

    this.slimeALane = 0;
    this.slimeBLane = 0;
    this.slimeAX = getSubLaneWorldX('A', 0);
    this.slimeBX = getSubLaneWorldX('B', 0);
    this.slimeAVelX = 0;
    this.slimeBVelX = 0;
    this.slimeAZ = 0;
    this.slimeBZ = 0;
    this.slimeA.root.position.set(this.slimeAX, 0, 0);
    this.slimeB.root.position.set(this.slimeBX, 0, 0);
    this.slimeA.root.visible = true;
    this.slimeB.root.visible = true;
    this.slimeA.root.scale.setScalar(1);
    this.slimeB.root.scale.setScalar(1);
    this.slimeA.flipRing.visible = false;
    this.slimeB.flipRing.visible = false;
    if (this.slimeA.shieldMesh) this.slimeA.shieldMesh.visible = false;
    if (this.slimeA.shieldRing) this.slimeA.shieldRing.visible = false;
    if (this.slimeB.shieldMesh) this.slimeB.shieldMesh.visible = false;
    if (this.slimeB.shieldRing) this.slimeB.shieldRing.visible = false;
    for (const w of [...this.wingmenA, ...this.wingmenB]) {
      w.root.visible = false;
    }
    this.mergedSlime.root.visible = false;
    setSlimeExpression(this.slimeA, 'happy');
    setSlimeExpression(this.slimeB, 'happy');

    this.particles.clearBursts();
    this.course.setCoopStage(this.gameMode === 'coop' ? this.coopStage : null);
    this.course.reset();
    this.boss.reset();
    this.coopBoss.reset();
    this.coopBossSpawnTimer = 6.5;
    this.coopBossNextTwinCore = true;
    this.lastBossType = 'none';
    this.lastBossCoreBroken = false;
    this.syncWindowState();
  }

  public startRun(): void {
    this.screen = 'playing';
    this.manualPaused = false;
    this.paused = this.systemPaused || this.adInProgress;
    this.revivedThisRun = false;
    this.doubledScoreThisRun = false;
    this.runElapsedSec = 0;
    this.coopVictoryOpen = false;
    this.coopLeaderboardOpen = false;
    this.lastCoopSummary = null;
    this.hud.setPausedIcon(this.paused);

    this.distance = 0;
    this.bonusScore = 0;
    this.crystals = 0;
    this.currentLevel = 1;
    const lvlInfo = getLevelProgress(0);
    this.levelName = lvlInfo.levelName;
    this.levelProgress = 0;
    this.speed = BASE_SPEED;

    this.coopBossesSurvived = 0;
    this.coopBossBonusTotal = 0;
    this.coopP1Stats = { crystals: 0, smashes: 0, dodges: 0, bossesSurvived: 0 };
    this.coopP2Stats = { crystals: 0, smashes: 0, dodges: 0, bossesSurvived: 0 };
    this.runSharedUnlocks = [];
    this.runNewAchievements = [];
    this.bossChaseHitCount = 0;
    this.flawlessBossSurvivals = 0;
    this.bossEncounterStartTime = null;
    this.bestBossClearTimeSec = null;
    this.activeCoopRunId = `run_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    this.nearMissWallIds.clear();
    this.nearMissBarrierIds.clear();

    this.teamSuperCharge = 0;
    this.teamSuperActive = false;
    this.teamSuperTimeLeft = 0;
    this.teamSuperUsedCount = 0;
    this.lastCrystalTimeA = -10;
    this.lastCrystalTimeB = -10;
    this.superShatterSfxCooldown = 0;
    this.teamSuperBeam.setActive(false);

    this.slimeALane = 0;
    this.slimeBLane = 0;
    this.slimeAX = getSubLaneWorldX('A', 0);
    this.slimeBX = getSubLaneWorldX('B', 0);
    this.slimeAVelX = 0;
    this.slimeBVelX = 0;
    this.slimeAZ = 0;
    this.slimeBZ = 0;
    this.slimeASquash = 0.25;
    this.slimeBSquash = 0.25;

    this.merged = false;
    this.mergeTimeLeft = 0;
    this.mergeCooldown = 0;
    this.flipTimeA = 0;
    this.flipTimeB = 0;
    this.gravityMode = 'none';
    this.gravityTimeLeft = 0;
    this.tripletTimeLeft = 0;
    this.invulnTimeLeft = 0;
    this.shakeTrauma = 0;
    this.shakePunchZ = 0;
    this.shakeFovKick = 0;
    this.slimeTrailAccum = 0;
    this.mergeTrailAccum = 0;

    this.slimeA.root.visible = true;
    this.slimeB.root.visible = true;
    this.slimeA.root.scale.setScalar(1);
    this.slimeB.root.scale.setScalar(1);
    this.slimeA.flipRing.visible = false;
    this.slimeB.flipRing.visible = false;
    if (this.slimeA.shieldMesh) this.slimeA.shieldMesh.visible = false;
    if (this.slimeA.shieldRing) this.slimeA.shieldRing.visible = false;
    if (this.slimeB.shieldMesh) this.slimeB.shieldMesh.visible = false;
    if (this.slimeB.shieldRing) this.slimeB.shieldRing.visible = false;
    for (const w of [...this.wingmenA, ...this.wingmenB]) {
      w.root.visible = false;
    }
    this.mergedSlime.root.visible = false;
    setSlimeExpression(this.slimeA, 'happy');
    setSlimeExpression(this.slimeB, 'happy');

    this.particles.clearBursts();
    this.course.setCoopStage(this.gameMode === 'coop' ? this.coopStage : null);
    this.course.reset();
    this.boss.reset();
    this.coopBoss.reset();
    this.coopBossSpawnTimer = 6.5;
    this.coopBossNextTwinCore = true;
    this.lastBossType = 'none';
    this.lastBossCoreBroken = false;

    if (this.gameMode === 'coop') {
      const stageDef = getCoopStageDef(this.coopStage);
      this.hud.showStageBanner(stageDef.stageNumber, stageDef.name, stageDef.subtitle);
    }

    this.syncWindowState();
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.input.setMode(mode);
    this.hud.setGameMode(mode);
    this.course.setCoopStage(mode === 'coop' ? this.coopStage : null);
    this.syncWindowState();
  }

  public selectCoopStage(stageId: CoopStageId): void {
    this.coopStage = stageId;
    this.hud.setCoopStage(stageId);
    if (this.gameMode === 'coop') {
      this.course.setCoopStage(stageId);
      if (this.screen === 'playing') {
        const def = getCoopStageDef(stageId);
        this.hud.showStageBanner(def.stageNumber, def.name, def.subtitle);
      }
    }
    this.syncWindowState();
  }

  private addCameraShake(
    traumaDelta: number,
    maxTrauma = 1.0,
    zPunch = 0,
    fovKick = 0
  ): void {
    this.shakeTrauma = Math.min(maxTrauma, this.shakeTrauma + traumaDelta);
    this.shakePunchZ = Math.max(this.shakePunchZ, zPunch);
    this.shakeFovKick = Math.max(this.shakeFovKick, fovKick);
  }

  public jumpToLevel(level: number): void {
    const target = Math.max(1, Math.floor(level));
    this.distance = getDistanceForLevel(target);
    const info = getLevelProgress(this.distance);
    this.currentLevel = info.level;
    this.levelName = info.levelName;
    this.levelProgress = info.progress;
    this.syncWindowState();
  }

  public moveMirrored(dir: -1 | 1): void {
    if (this.screen !== 'playing' || this.paused) return;

    if (this.merged) {
      this.mergeSquashVel += 4.5;
      this.audio.play('squish', 0.8);
      return;
    }

    const deltaA = this.flipTimeA > 0 ? -dir : dir;
    const deltaB = this.flipTimeB > 0 ? dir : -dir;

    const nextA = Math.max(-1, Math.min(1, this.slimeALane + deltaA));
    const nextB = Math.max(-1, Math.min(1, this.slimeBLane + deltaB));

    const movedA = nextA !== this.slimeALane;
    const movedB = nextB !== this.slimeBLane;

    if (movedA || movedB) {
      const themeA = getThemeDef(this.saveData.selectedThemeA);
      const themeB = getThemeDef(this.saveData.selectedThemeB);
      if (movedA) {
        this.particles.spawnDashBurst(
          this.slimeA.root.position,
          themeA.colorHex,
          themeA.rimHex,
          deltaA,
          this.speed
        );
      }
      if (movedB) {
        this.particles.spawnDashBurst(
          this.slimeB.root.position,
          themeB.colorHex,
          themeB.rimHex,
          deltaB,
          this.speed
        );
      }
      this.slimeALane = nextA;
      this.slimeBLane = nextB;
      this.slimeASquashVel += 4.4;
      this.slimeBSquashVel += 4.4;
      this.audio.play('squish', 0.94 + Math.random() * 0.14);
    }
  }

  public moveSlime(slot: 'A' | 'B', dir: -1 | 1): void {
    if (this.screen !== 'playing' || this.paused) return;

    if (this.merged) {
      this.mergeSquashVel += 4.5;
      this.audio.play('squish', 0.8);
      return;
    }

    if (slot === 'A') {
      const deltaA = this.flipTimeA > 0 ? -dir : dir;
      const nextA = Math.max(-1, Math.min(1, this.slimeALane + deltaA));
      if (nextA !== this.slimeALane) {
        const themeA = getThemeDef(this.saveData.selectedThemeA);
        this.particles.spawnDashBurst(
          this.slimeA.root.position,
          themeA.colorHex,
          themeA.rimHex,
          deltaA,
          this.speed
        );
        this.slimeALane = nextA;
        this.slimeASquashVel += 4.4;
        this.audio.play('squish', 0.94 + Math.random() * 0.12);
      }
    } else {
      const deltaB = this.flipTimeB > 0 ? -dir : dir;
      const nextB = Math.max(-1, Math.min(1, this.slimeBLane + deltaB));
      if (nextB !== this.slimeBLane) {
        const themeB = getThemeDef(this.saveData.selectedThemeB);
        this.particles.spawnDashBurst(
          this.slimeB.root.position,
          themeB.colorHex,
          themeB.rimHex,
          deltaB,
          this.speed
        );
        this.slimeBLane = nextB;
        this.slimeBSquashVel += 4.4;
        this.audio.play('squish', 1.02 + Math.random() * 0.12);
      }
    }
  }

  public triggerMerge(): void {
    if (this.screen !== 'playing' || this.paused) return;
    if (this.merged || this.mergeCooldown > 0.01) return;

    this.merged = true;
    this.mergeTimeLeft = MERGE_DURATION;
    this.mergeCooldown = MERGE_COOLDOWN;
    this.mergeSquash = 0.48;
    this.mergeSquashVel = -3.2;
    this.addCameraShake(0.76, 0.92, 0.52, 4.8);

    this.slimeA.root.visible = false;
    this.slimeB.root.visible = false;
    for (const w of [...this.wingmenA, ...this.wingmenB]) {
      w.root.visible = false;
    }
    this.mergedSlime.root.visible = true;
    setSlimeExpression(this.mergedSlime, 'hype');

    const themeA = getThemeDef(this.saveData.selectedThemeA);
    const themeB = getThemeDef(this.saveData.selectedThemeB);
    this.particles.spawnJellyBurst(new THREE.Vector3(0, 0.6, 0), themeA.rimHex, 14);
    this.particles.spawnJellyBurst(new THREE.Vector3(0, 0.6, 0), themeB.rimHex, 14);
    this.audio.stopGravityWellPitch();
    this.audio.playMergeBassDrop();

    if (this.gameMode === 'coop') {
      this.mergeAnnouncerToggle = !this.mergeAnnouncerToggle;
      if (this.mergeAnnouncerToggle) {
        this.audio.playAnnouncer('announcer_merge_1', 'Mega Merge!');
        this.hud.showCallout('MEGA MERGE! 3s');
      } else {
        this.audio.playAnnouncer('announcer_merge_2', 'Double Smash!');
        this.hud.showCallout('DOUBLE SMASH! 3s');
      }
      this.audio.playCrowdCheer(1.35, 0.78);
    } else {
      this.hud.showCallout('PRISM RAMPAGE! 3s');
    }
  }

  public fillTeamSuper(): void {
    this.teamSuperCharge = 100;
    this.syncWindowState();
  }

  public triggerTeamSuper(): void {
    if (this.screen !== 'playing' || this.paused || this.coopVictoryOpen || this.customizeOpen || this.coopLeaderboardOpen) return;
    if (this.teamSuperActive || this.teamSuperCharge < 100) return;

    this.teamSuperActive = true;
    this.teamSuperTimeLeft = TEAM_SUPER_DURATION;
    this.teamSuperCharge = 0;
    this.teamSuperUsedCount++;
    this.superShatterSfxCooldown = 0;
    this.teamSuperBeam.setActive(true);

    this.slimeASquash = 0.48;
    this.slimeBSquash = 0.48;
    this.slimeASquashVel = -3.2;
    this.slimeBSquashVel = -3.2;
    setSlimeExpression(this.slimeA, 'hype');
    setSlimeExpression(this.slimeB, 'hype');
    if (this.merged) {
      setSlimeExpression(this.mergedSlime, 'hype');
    }

    this.addCameraShake(1.0, 1.0, 0.88, 8.4);
    this.particles.spawnLevelUpBurst(this.slimeA.root.position, this.slimeB.root.position);
    this.particles.spawnCrystalBurst(this.slimeA.root.position);
    this.particles.spawnCrystalBurst(this.slimeB.root.position);
    this.particles.spawnJellyBurst(new THREE.Vector3(0, 0.95, -1.2), 0xffe45e, 22);
    // Forward shockwave burst along the track for explosive boss-chase clearing feel
    this.particles.spawnCrystalBurst(new THREE.Vector3(0, 1.0, -14));
    this.particles.spawnCrystalBurst(new THREE.Vector3(0, 1.0, -32));

    this.audio.playTeamSuperBeam();
    this.audio.playAnnouncer('announcer_super', 'Team Super! Unstoppable!');
    this.audio.playCrowdCheer(2.4, 1.15);
    this.hud.showCallout('🌈 HYPER TEAM SUPER! UNSTOPPABLE!');

    this.checkAndNotifyCoopAchievements(false);
    this.syncWindowState();
  }

  public activatePowerup(kind: PrismPowerupKind): void {
    if (this.screen !== 'playing') return;
    this.bonusScore += 50;
    this.hud.pulseScore();
    this.slimeASquashVel += 4.6;
    this.slimeBSquashVel += 4.6;
    this.addCameraShake(0.38, 0.56, 0.16, 2.0);
    this.audio.playPowerupPickup(kind);

    if (kind === 'triplet') {
      this.tripletTimeLeft = TRIPLET_DURATION;
      this.particles.spawnCrystalBurst(this.slimeA.root.position);
      this.particles.spawnCrystalBurst(this.slimeB.root.position);
      this.particles.spawnJellyBurst(this.slimeA.root.position, 0x3ef4ff, 12);
      this.particles.spawnJellyBurst(this.slimeB.root.position, 0xff3ee0, 12);
      this.hud.showCallout('TRIPLET SPLIT! x3');
    } else {
      this.invulnTimeLeft = INVULN_DURATION;
      this.particles.spawnLevelUpBurst(this.slimeA.root.position, this.slimeB.root.position);
      this.particles.spawnCrystalBurst(this.slimeA.root.position);
      this.particles.spawnCrystalBurst(this.slimeB.root.position);
      this.hud.showCallout('PRISM SHIELD! INVINCIBLE');
    }
    this.syncWindowState();
  }

  private isAnyBossActive(): boolean {
    return this.boss.isActive() || this.coopBoss.isActive();
  }

  private getActiveBossType(): BossType {
    if (this.coopBoss.isActive()) return 'twin_core';
    if (this.boss.isActive()) return 'mechanical';
    return 'none';
  }

  private getActiveBossPhase(): BossPhase {
    if (this.coopBoss.isActive()) return this.coopBoss.getPhase();
    return this.boss.getPhase();
  }

  private getActiveBossLabel(): string {
    if (this.coopBoss.isActive()) return this.coopBoss.getStatusLabel();
    return this.boss.getVolleyProgressLabel();
  }

  private recordBossClearTime(): void {
    if (this.bossEncounterStartTime === null) return;
    const clearSec = Math.max(0.5, Number((this.elapsed - this.bossEncounterStartTime).toFixed(1)));
    this.bestBossClearTimeSec =
      this.bestBossClearTimeSec === null ? clearSec : Math.min(this.bestBossClearTimeSec, clearSec);
    this.bossEncounterStartTime = null;
  }

  private getBossCallbacks() {
    return {
      onWarningStart: (_encounterNum: number) => {
        this.bossChaseHitCount = 0;
        this.bossEncounterStartTime = this.elapsed;
        this.audio.playBossWarning();
        this.addCameraShake(0.62, 0.82, 0.28, 2.5);
      },
      onBeamFire: () => {
        this.audio.playBossBeamFire();
        this.addCameraShake(0.36, 0.58, 0.16, 1.4);
      },
      onSweepFire: () => {
        this.audio.playBossSweepFire();
        this.addCameraShake(0.42, 0.64, 0.18, 1.8);
      },
      onRetreatStart: (smashed: boolean) => {
        this.coopBossesSurvived++;
        this.coopP1Stats.bossesSurvived++;
        this.coopP2Stats.bossesSurvived++;
        this.recordBossClearTime();
        if (this.bossChaseHitCount === 0) {
          this.flawlessBossSurvivals++;
        }
        if (!smashed) {
          this.audio.playBossRetreat();
          this.bonusScore += 150;
          this.hud.pulseScore();
          this.hud.showCallout('BOSS SURVIVED! +150');
        }
        if (this.gameMode === 'coop') {
          this.presentCoopBossVictory(smashed, 'mechanical', false);
        } else {
          this.audio.playAnnouncer('announcer_boss_1', 'Boss survived! Incredible dodge!');
          this.audio.playCrowdCheer(1.6, 0.9);
        }
      },
      onPlayerBeamHit: (lane: 'A' | 'B', hitPos: THREE.Vector3) => {
        this.bossChaseHitCount++;
        const hitCol =
          lane === 'A'
            ? getThemeDef(this.saveData.selectedThemeA).colorHex
            : getThemeDef(this.saveData.selectedThemeB).colorHex;
        this.triggerGameOver(hitPos, hitCol);
      },
      onShieldDeflect: (lane: 'A' | 'B', hitPos: THREE.Vector3) => {
        this.bossChaseHitCount++;
        if (lane === 'A') this.coopP1Stats.smashes++;
        else this.coopP2Stats.smashes++;
        this.audio.playSmashImpact(false);
        this.particles.spawnCrystalBurst(hitPos);
        this.addCameraShake(0.28, 0.45, 0.1, 1.0);
        this.bonusScore += 25;
        this.hud.pulseScore();
        this.hud.showCallout('SHIELD DEFLECT! +25');
      },
      onSweepLaserSmash: (hitPos: THREE.Vector3, lane?: 'A' | 'B') => {
        if (lane === 'A') {
          this.coopP1Stats.smashes++;
        } else if (lane === 'B') {
          this.coopP2Stats.smashes++;
        } else {
          this.coopP1Stats.smashes++;
          this.coopP2Stats.smashes++;
        }
        this.audio.playSmashImpact(false);
        this.particles.spawnWallShatter(hitPos, 0x00f0ff);
        this.particles.spawnCrystalBurst(hitPos);
        this.addCameraShake(0.34, 0.54, 0.14, 1.2);
        this.bonusScore += 30;
        this.hud.pulseScore();
        this.hud.showCallout('LASER SMASH! +30');
      },
      onSweepNearMiss: (lane: 'A' | 'B') => {
        if (lane === 'A') this.coopP1Stats.dodges++;
        else this.coopP2Stats.dodges++;
      },
      onVolleySurvived: (kind: 'crisscross' | 'targeted', isFinalVolley: boolean) => {
        this.coopP1Stats.dodges++;
        this.coopP2Stats.dodges++;
        if (kind === 'crisscross' && !isFinalVolley) {
          this.audio.playAnnouncer('announcer_boss_2', 'Incredible dodge! Laser sweep cleared!');
          this.audio.playCrowdCheer(1.45, 0.86);
          this.hud.showCallout('INCREDIBLE DODGE! SWEEP CLEARED!');
        }
      },
      onBossSmashed: (corePos: THREE.Vector3) => {
        this.coopP1Stats.smashes++;
        this.coopP2Stats.smashes++;
        this.audio.playBossHit();
        this.particles.spawnWallShatter(corePos, 0xff3288);
        this.particles.spawnWallShatter(corePos, 0xffe45e);
        this.addCameraShake(0.95, 1.0, 0.62, 5.0);
        this.mergeSquashVel += 5.0;
        this.bonusScore += 250;
        this.hud.pulseScore();
        this.hud.showCallout('BOSS CORE SMASH! +250');
      },
    };
  }

  private getCoopBossCallbacks() {
    return {
      onWarningStart: (_encounterNum: number) => {
        this.bossChaseHitCount = 0;
        this.bossEncounterStartTime = this.elapsed;
        this.audio.playBossWarning();
        this.audio.playAnnouncer('announcer_twin_boss', 'Twin Core Prism Warden incoming! Sync up, team!');
        this.addCameraShake(0.68, 0.86, 0.3, 2.8);
      },
      onSyncTelegraph: (formationLabel: string) => {
        this.audio.play('pass', 1.15);
        this.hud.showCallout(formationLabel);
      },
      onBeamFire: () => {
        this.audio.playBossBeamFire();
        this.addCameraShake(0.4, 0.62, 0.18, 1.6);
      },
      onCoreChargeStart: () => {
        this.audio.playCoreChargeWarning();
        // Reward coordinated survival by resonating Team Super to 100% if close, giving a thrilling Core Break chance!
        if (!this.teamSuperActive && this.teamSuperCharge >= 60 && this.teamSuperCharge < 100) {
          this.teamSuperCharge = 100;
          this.audio.play('levelup', 1.24);
          this.hud.showCallout('⚡ CORE RESONANCE! UNLEASH TEAM SUPER!');
        } else {
          this.hud.showCallout('⚡ CORE CHARGE! TEAM SUPER TO SHATTER!');
        }
        this.addCameraShake(0.45, 0.65, 0.16, 1.8);
      },
      onCoreBreakInterrupt: (corePosA: THREE.Vector3, corePosB: THREE.Vector3) => {
        this.coopP1Stats.smashes += 2;
        this.coopP2Stats.smashes += 2;
        this.audio.playCoreBreakShatter();
        this.audio.playAnnouncer('announcer_core_break', 'Core break! Synchronized shatter!');
        this.audio.playCrowdCheer(2.5, 1.25);

        const midPos = new THREE.Vector3().addVectors(corePosA, corePosB).multiplyScalar(0.5);
        this.particles.spawnWallShatter(corePosA, 0xff36a8);
        this.particles.spawnWallShatter(corePosB, 0x1ee8ff);
        this.particles.spawnWallShatter(midPos, 0xffe45e);
        this.particles.spawnCrystalBurst(corePosA);
        this.particles.spawnCrystalBurst(corePosB);
        this.particles.spawnLevelUpBurst(corePosA, corePosB);

        this.addCameraShake(1.0, 1.0, 0.82, 7.2);
        this.bonusScore += 500;
        this.hud.pulseScore();
        this.hud.showCallout('💥 CORE BREAK INTERRUPT! +500');
      },
      onSyncVolleySurvived: (_formationLabel: string, isFinalVolley: boolean) => {
        this.coopP1Stats.dodges++;
        this.coopP2Stats.dodges++;
        this.bonusScore += 75;
        this.hud.pulseScore();
        if (!this.teamSuperActive) {
          const prev = this.teamSuperCharge;
          this.teamSuperCharge = Math.min(100, this.teamSuperCharge + 28);
          if (prev < 100 && this.teamSuperCharge >= 100) {
            this.audio.play('levelup', 1.22);
          }
        }
        if (!isFinalVolley) {
          this.audio.playSyncBonusChime();
          this.audio.playCrowdCheer(1.2, 0.78);
          this.hud.showCallout('✨ SYNC DODGE! +75');
        }
      },
      onRetreatStart: (smashed: boolean, coreBroken: boolean) => {
        this.coopBossesSurvived++;
        this.coopP1Stats.bossesSurvived++;
        this.coopP2Stats.bossesSurvived++;
        this.recordBossClearTime();
        if (this.bossChaseHitCount === 0) {
          this.flawlessBossSurvivals++;
        }
        if (!smashed) {
          this.audio.playBossRetreat();
          this.bonusScore += 180;
          this.hud.pulseScore();
          this.hud.showCallout('TWIN-CORE SURVIVED! +180');
        }
        this.coopBossSpawnTimer = Math.max(6.0, 10.2 - this.coopBossesSurvived * 0.6);
        if (this.gameMode === 'coop') {
          this.presentCoopBossVictory(smashed, 'twin_core', coreBroken);
        } else {
          this.audio.playAnnouncer('announcer_boss_1', 'Boss survived! Incredible dodge!');
          this.audio.playCrowdCheer(1.6, 0.9);
        }
      },
      onPlayerBeamHit: (lane: 'A' | 'B', hitPos: THREE.Vector3) => {
        this.bossChaseHitCount++;
        const hitCol =
          lane === 'A'
            ? getThemeDef(this.saveData.selectedThemeA).colorHex
            : getThemeDef(this.saveData.selectedThemeB).colorHex;
        this.triggerGameOver(hitPos, hitCol);
      },
      onShieldDeflect: (lane: 'A' | 'B', hitPos: THREE.Vector3) => {
        this.bossChaseHitCount++;
        if (lane === 'A') this.coopP1Stats.smashes++;
        else this.coopP2Stats.smashes++;
        this.audio.playSmashImpact(false);
        this.particles.spawnCrystalBurst(hitPos);
        this.addCameraShake(0.28, 0.45, 0.1, 1.0);
        this.bonusScore += 25;
        this.hud.pulseScore();
        this.hud.showCallout('SHIELD DEFLECT! +25');
      },
    };
  }

  public triggerBossNow(kind?: 'mechanical' | 'twin_core'): void {
    if (this.screen !== 'playing') return;
    if (this.isAnyBossActive()) return;
    const targetKind = kind ?? (this.gameMode === 'coop' ? 'twin_core' : 'mechanical');
    if (targetKind === 'twin_core') {
      this.coopBoss.triggerEncounter(this.getCoopBossCallbacks());
    } else {
      this.boss.triggerEncounter(this.getBossCallbacks(), this.currentLevel, this.distance);
    }
    this.syncWindowState();
  }

  public triggerCoopBossNow(): void {
    if (this.screen !== 'playing') return;
    if (this.boss.isActive()) this.boss.reset();
    if (!this.coopBoss.isActive()) {
      this.coopBoss.triggerEncounter(this.getCoopBossCallbacks());
    }
    this.syncWindowState();
  }

  private triggerGameOver(hitOrigin: THREE.Vector3, hitColor: number): void {
    this.screen = 'gameover';
    this.teamSuperActive = false;
    this.teamSuperTimeLeft = 0;
    this.teamSuperBeam.setActive(false);
    this.audio.stopGravityWellPitch();
    this.addCameraShake(0.95, 1.0, 0.68, 3.8);
    setSlimeExpression(this.slimeA, 'splat');
    setSlimeExpression(this.slimeB, 'splat');
    this.particles.spawnJellyBurst(hitOrigin, hitColor, 28);
    this.audio.play('gameover');

    const finalScore = this.getTotalScore();
    const finalDist = Math.floor(this.distance);
    const isNewRecord = finalScore > this.saveData.bestScore;
    if (isNewRecord) {
      this.saveData.bestScore = finalScore;
    }
    if (finalDist > this.saveData.bestDistance) {
      this.saveData.bestDistance = finalDist;
    }
    if (this.currentLevel > this.saveData.maxLevel) {
      this.saveData.maxLevel = this.currentLevel;
    }
    const unlocked = evaluateUnlocks(this.saveData);
    this.recordNewUnlocks(unlocked);
    this.checkAndNotifyCoopAchievements(false);

    if (finalScore > 0) {
      this.saveData.leaderboard.push({
        score: finalScore,
        distance: finalDist,
        level: this.currentLevel,
        date: Date.now(),
      });
      this.saveData.leaderboard.sort((a, b) => b.score - a.score);
      this.saveData.leaderboard = this.saveData.leaderboard.slice(0, 5);
    }

    let coopPlacement: { stageRank: number; allRank: number; isNewStageRecord: boolean; entryId: string } | null = null;
    if (this.gameMode === 'coop') {
      coopPlacement = this.saveCoopRunToLeaderboard();
    }
    void persistSave(this.saveData);
    void ytPlayables.sendScore(this.saveData.bestScore);

    const canRevive = !this.revivedThisRun;
    const canDouble = !this.doubledScoreThisRun && finalScore > 0;

    this.hud.showGameOver(
      finalScore,
      this.currentLevel,
      this.saveData.bestScore,
      isNewRecord,
      this.saveData.leaderboard,
      canRevive,
      canDouble
    );

    if (this.gameMode === 'coop' && coopPlacement) {
      this.coopVictoryOpen = true;
      if (this.coopBossesSurvived > 0) {
        this.audio.playAnnouncer('announcer_victory', 'Co-op victory! Champions!');
        this.audio.playCrowdCheer(2.0, 0.95);
      }
      const summary = this.buildCoopSummary(
        'run_complete',
        false,
        this.coopBossBonusTotal,
        isNewRecord,
        coopPlacement
      );
      this.lastCoopSummary = summary;
      this.hud.showCoopSummary(summary, this.getSnapshot(), canRevive, canDouble);
    }
    this.syncWindowState();
  }

  private updateRealmAtmosphere(dt: number): void {
    const useStage = this.gameMode === 'coop';
    const stageDef = useStage ? getCoopStageDef(this.coopStage) : null;
    const realm = stageDef ? stageDef.palette : getLevelConfig(this.currentLevel).realm;
    const alpha = Math.min(1, dt * 1.6);

    this.targetBgColor.setHex(realm.bgHex);
    this.targetFogColor.setHex(realm.fogHex);
    this.targetSkyTint.setHex(realm.skyTintHex);
    this.targetRimA.setHex(realm.rimAHex);
    this.targetRimB.setHex(realm.rimBHex);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this.targetBgColor, alpha);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(this.targetFogColor, alpha);
    }
    if (this.skyMat) {
      this.skyMat.color.lerp(this.targetSkyTint, alpha);
    }
    this.rimLightA.color.lerp(this.targetRimA, alpha);
    this.rimLightB.color.lerp(this.targetRimB, alpha);
    this.course.applyRealmPalette(realm, dt, stageDef?.archColorHex);
  }

  public stepSimulation(dt: number): void {
    this.input.pollGamepad();

    // Update title / gameover idle bounce
    if (this.screen !== 'playing') {
      this.elapsed += dt;
      const idleSpeed = this.screen === 'title' ? 8.0 : 0;
      this.course.update(dt, idleSpeed, this.elapsed, 1, false);
      this.particles.update(dt, idleSpeed);

      if (this.screen === 'title') {
        const bobA = Math.sin(this.elapsed * 4.4) * 0.16;
        const bobB = Math.sin(this.elapsed * 4.4 + 0.9) * 0.16;
        this.slimeA.uniforms.uTime.value = this.elapsed;
        this.slimeA.uniforms.uSquash.value = bobA;
        this.slimeA.uniforms.uLeanX.value = 0;
        this.slimeA.coreMesh.rotation.y += dt * 1.5;

        this.slimeB.uniforms.uTime.value = this.elapsed + 1.2;
        this.slimeB.uniforms.uSquash.value = bobB;
        this.slimeB.uniforms.uLeanX.value = 0;
        this.slimeB.coreMesh.rotation.y -= dt * 1.5;

        this.slimeTrailAccum += dt;
        if (this.slimeTrailAccum >= 0.06) {
          this.slimeTrailAccum = 0;
          const themeA = getThemeDef(this.saveData.selectedThemeA);
          const themeB = getThemeDef(this.saveData.selectedThemeB);
          this.particles.spawnSlimeTrail(
            this.slimeA.root.position,
            themeA.colorHex,
            themeA.rimHex,
            0,
            idleSpeed
          );
          this.particles.spawnSlimeTrail(
            this.slimeB.root.position,
            themeB.colorHex,
            themeB.rimHex,
            0,
            idleSpeed
          );
        }
      }

      this.updateRealmAtmosphere(dt);
      this.updateCamera(dt);
      this.syncWindowState();
      this.hud.update(
        this.getSnapshot(),
        dt,
        MERGE_DURATION,
        MERGE_COOLDOWN,
        FLIP_DURATION,
        GRAVITY_BANNER_DURATION
      );
      return;
    }

    if (this.paused || this.coopVictoryOpen || this.coopLeaderboardOpen) {
      if (this.coopVictoryOpen || this.coopLeaderboardOpen) {
        this.particles.update(dt, 0);
      }
      this.hud.update(
        this.getSnapshot(),
        dt,
        MERGE_DURATION,
        MERGE_COOLDOWN,
        FLIP_DURATION,
        GRAVITY_BANNER_DURATION
      );
      return;
    }

    this.elapsed += dt;
    this.runElapsedSec += dt;

    // Level-based progressive difficulty
    const levelInfo = getLevelProgress(this.distance);
    this.levelName = levelInfo.levelName;
    this.levelProgress = levelInfo.progress;

    if (levelInfo.level > this.currentLevel) {
      this.currentLevel = levelInfo.level;
      if (this.currentLevel > this.saveData.maxLevel) {
        this.saveData.maxLevel = this.currentLevel;
        this.checkAndNotifyUnlocks();
      }
      this.bonusScore += 100;
      this.hud.pulseScore();
      this.hud.showLevelUp(this.currentLevel, this.levelName);
      this.audio.play('levelup');
      this.addCameraShake(0.32, 0.48, 0.12, 1.2);
      this.particles.spawnLevelUpBurst(this.slimeA.root.position, this.slimeB.root.position);
    }

    const levelCfg = getLevelConfig(this.currentLevel);
    const stageSpeedMult = this.gameMode === 'coop' ? getCoopStageDef(this.coopStage).speedMultiplier : 1.0;
    const bossChaseMult = this.getActiveBossPhase() === 'attack' ? 1.09 : 1.0;
    this.speed = this.merged
      ? levelCfg.speed * stageSpeedMult * 1.32
      : levelCfg.speed * stageSpeedMult * bossChaseMult;
    this.distance += this.speed * dt * 0.45;
    const distFloor = Math.floor(this.distance);
    if (distFloor > this.saveData.bestDistance) {
      this.saveData.bestDistance = distFloor;
      if (distFloor % 10 === 0) {
        this.checkAndNotifyUnlocks();
      }
    }

    // Smoothly shift realm lighting & track palette as levels climb (or stage changes in 2P Co-op)
    this.updateRealmAtmosphere(dt);

    const phaseAmp = Math.min(0.65, Math.max(0, (this.currentLevel - 3) * 0.04));
    this.slimeAZ = Math.sin(this.elapsed * 1.7) * phaseAmp;
    this.slimeBZ = -Math.sin(this.elapsed * 1.7) * phaseAmp;

    const themeA = getThemeDef(this.saveData.selectedThemeA);
    const themeB = getThemeDef(this.saveData.selectedThemeB);

    // Cooldowns & timers + glossy trails
    if (this.merged) {
      this.mergeTimeLeft -= dt;
      this.mergeTrailAccum += dt;
      if (this.mergeTrailAccum >= 0.03) {
        this.mergeTrailAccum = 0;
        this.particles.spawnMergeTrail(
          this.mergedSlime.root.position,
          themeA.colorHex,
          themeB.colorHex,
          this.speed
        );
      }
      if (this.mergeTimeLeft <= 0) {
        this.merged = false;
        this.mergeTimeLeft = 0;
        this.mergedSlime.root.visible = false;
        this.slimeA.root.visible = true;
        this.slimeB.root.visible = true;
        this.slimeASquash = -0.26;
        this.slimeBSquash = -0.26;
        setSlimeExpression(this.slimeA, this.flipTimeA > 0 ? 'dizzy' : 'happy');
        setSlimeExpression(this.slimeB, this.flipTimeB > 0 ? 'dizzy' : 'happy');
        this.particles.spawnJellyBurst(this.slimeA.root.position, themeA.colorHex, 10);
        this.particles.spawnJellyBurst(this.slimeB.root.position, themeB.colorHex, 10);
      }
    } else {
      if (this.mergeCooldown > 0) {
        this.mergeCooldown = Math.max(0, this.mergeCooldown - dt);
      }
      this.slimeTrailAccum += dt;
      if (this.slimeTrailAccum >= 0.028) {
        this.slimeTrailAccum = 0;
        this.particles.spawnSlimeTrail(
          this.slimeA.root.position,
          themeA.colorHex,
          themeA.rimHex,
          this.slimeAVelX,
          this.speed
        );
        this.particles.spawnSlimeTrail(
          this.slimeB.root.position,
          themeB.colorHex,
          themeB.rimHex,
          this.slimeBVelX,
          this.speed
        );
      }
    }

    if (this.flipTimeA > 0) {
      this.flipTimeA = Math.max(0, this.flipTimeA - dt);
      const flipFrac = Math.max(0, Math.min(1, this.flipTimeA / FLIP_DURATION));
      const urgentPulse = flipFrac < 0.35 ? 1 + Math.sin(this.elapsed * 28) * 0.14 : 1;
      this.slimeA.flipRing.scale.setScalar((0.72 + flipFrac * 0.42) * urgentPulse);
      if (this.flipTimeA <= 0) {
        this.slimeA.flipRing.visible = false;
        this.slimeA.flipRing.scale.setScalar(1);
        this.slimeASquashVel += 3.2;
        this.particles.spawnJellyBurst(this.slimeA.root.position, 0x7ef8ff, 8);
        if (!this.merged) setSlimeExpression(this.slimeA, 'happy');
        this.audio.play('pass', 1.28);
        this.hud.showCallout(this.gameMode === 'coop' ? 'P1 STEERING RESTORED!' : 'MIRROR RESTORED!');
      }
    }

    if (this.flipTimeB > 0) {
      this.flipTimeB = Math.max(0, this.flipTimeB - dt);
      const flipFrac = Math.max(0, Math.min(1, this.flipTimeB / FLIP_DURATION));
      const urgentPulse = flipFrac < 0.35 ? 1 + Math.sin(this.elapsed * 28) * 0.14 : 1;
      this.slimeB.flipRing.scale.setScalar((0.72 + flipFrac * 0.42) * urgentPulse);
      if (this.flipTimeB <= 0) {
        this.slimeB.flipRing.visible = false;
        this.slimeB.flipRing.scale.setScalar(1);
        this.slimeBSquashVel += 3.2;
        this.particles.spawnJellyBurst(this.slimeB.root.position, 0x7ef8ff, 8);
        if (!this.merged) setSlimeExpression(this.slimeB, 'happy');
        this.audio.play('pass', 1.28);
        this.hud.showCallout(this.gameMode === 'coop' ? 'P2 STEERING RESTORED!' : 'MIRROR RESTORED!');
      }
    }

    if (this.gravityMode !== 'none') {
      this.gravityTimeLeft -= dt;
      if (this.gravityTimeLeft <= 0) {
        this.gravityMode = 'none';
        this.gravityTimeLeft = 0;
      }
    }

    if (this.tripletTimeLeft > 0) {
      this.tripletTimeLeft = Math.max(0, this.tripletTimeLeft - dt);
    }
    if (this.invulnTimeLeft > 0) {
      this.invulnTimeLeft = Math.max(0, this.invulnTimeLeft - dt);
    }
    if (this.superShatterSfxCooldown > 0) {
      this.superShatterSfxCooldown = Math.max(0, this.superShatterSfxCooldown - dt);
    }
    if (this.teamSuperActive) {
      this.teamSuperTimeLeft -= dt;
      this.addCameraShake(dt * 1.48, 0.58, 0.08, 0.6);
      if (this.teamSuperTimeLeft <= 0) {
        this.teamSuperActive = false;
        this.teamSuperTimeLeft = 0;
        this.teamSuperBeam.setActive(false);
        this.invulnTimeLeft = Math.max(this.invulnTimeLeft, 1.2);
        if (!this.merged) {
          setSlimeExpression(this.slimeA, this.flipTimeA > 0 ? 'dizzy' : 'happy');
          setSlimeExpression(this.slimeB, this.flipTimeB > 0 ? 'dizzy' : 'happy');
        }
      }
    }

    // Continuous subtle lateral pull/push field force + dynamic pitch-bending audio through Gravity Wells
    let gravityForceA = 0;
    let gravityForceB = 0;
    let nearestWellMode: 'none' | GravityWellMode = 'none';
    let nearestWellProx = 0;
    let nearestWellSigned = 0;
    if (!this.merged) {
      for (const gw of this.course.gravityWells) {
        const dz = Math.abs(gw.z);
        if (dz < 6.4) {
          const audioProx = 1.0 - dz / 6.4;
          if (audioProx > nearestWellProx) {
            nearestWellProx = audioProx;
            nearestWellMode = gw.mode;
            nearestWellSigned = gw.z / 6.4;
          }
        }
        if (dz < 4.8) {
          const proximity = 1.0 - dz / 4.8;
          const dirSign = gw.mode === 'pull' ? 1 : -1;
          // Pull moves Slime A toward +X (center) and Slime B toward -X (center); Push does the opposite
          gravityForceA += dirSign * proximity * 26;
          gravityForceB -= dirSign * proximity * 26;
        }
      }
    }
    this.audio.updateGravityWellPitch(nearestWellMode, nearestWellProx, nearestWellSigned);

    // Smooth critically-damped lateral spring movement for crisp lane switching
    const targetAX = getSubLaneWorldX('A', this.slimeALane);
    const targetBX = getSubLaneWorldX('B', this.slimeBLane);
    const springK = 225;
    const springD = 24;

    const accA = (targetAX - this.slimeAX) * springK - this.slimeAVelX * springD + gravityForceA;
    this.slimeAVelX += accA * dt;
    this.slimeAX += this.slimeAVelX * dt;

    const accB = (targetBX - this.slimeBX) * springK - this.slimeBVelX * springD + gravityForceB;
    this.slimeBVelX += accB * dt;
    this.slimeBX += this.slimeBVelX * dt;

    // Jelly squash-and-stretch spring physics
    const sqK = 145;
    const sqD = 11.5;
    this.slimeASquashVel += (-this.slimeASquash * sqK - this.slimeASquashVel * sqD) * dt;
    this.slimeASquash += this.slimeASquashVel * dt;

    this.slimeBSquashVel += (-this.slimeBSquash * sqK - this.slimeBSquashVel * sqD) * dt;
    this.slimeBSquash += this.slimeBSquashVel * dt;

    this.mergeSquashVel += (-this.mergeSquash * sqK - this.mergeSquashVel * sqD) * dt;
    this.mergeSquash += this.mergeSquashVel * dt;

    // Update Slime visual transforms & shader uniforms
    const hopFreq = 9.5 + Math.min(4.0, (this.currentLevel - 1) * 0.08);
    const runHop = Math.abs(Math.sin(this.elapsed * hopFreq)) * 0.15;
    this.slimeA.root.position.set(this.slimeAX, runHop, this.slimeAZ);
    this.slimeA.glowDisc.position.y = 0.018 - runHop;
    this.slimeA.uniforms.uTime.value = this.elapsed;
    this.slimeA.uniforms.uSquash.value = THREE.MathUtils.clamp(
      this.slimeASquash + Math.sin(this.elapsed * hopFreq) * 0.09,
      -0.38,
      0.45
    );
    this.slimeA.uniforms.uLeanX.value = THREE.MathUtils.clamp(-this.slimeAVelX * 0.085, -0.58, 0.58);
    this.slimeA.coreMesh.rotation.y += dt * 2.4;
    this.slimeA.flipRing.rotation.z += dt * 3.8;

    const runHopB = Math.abs(Math.sin(this.elapsed * hopFreq + 0.6)) * 0.15;
    this.slimeB.root.position.set(this.slimeBX, runHopB, this.slimeBZ);
    this.slimeB.glowDisc.position.y = 0.018 - runHopB;
    this.slimeB.uniforms.uTime.value = this.elapsed + 1.5;
    this.slimeB.uniforms.uSquash.value = THREE.MathUtils.clamp(
      this.slimeBSquash + Math.sin(this.elapsed * hopFreq + 0.6) * 0.09,
      -0.38,
      0.45
    );
    this.slimeB.uniforms.uLeanX.value = THREE.MathUtils.clamp(-this.slimeBVelX * 0.085, -0.58, 0.58);
    this.slimeB.coreMesh.rotation.y -= dt * 2.4;
    this.slimeB.flipRing.rotation.z -= dt * 3.8;

    // Triplet Split mini-slime wingmen formation & center slime scale (tightened for weaving through narrow gaps)
    const tripletActive = !this.merged && this.tripletTimeLeft > 0.01;
    const centerScale = tripletActive ? 0.76 : 1.0;
    this.slimeA.root.scale.setScalar(centerScale);
    this.slimeB.root.scale.setScalar(centerScale);
    const wingOffsets: [number, number] = [-0.44, 0.44];
    const wingScale = 0.76;
    for (let i = 0; i < 2; i++) {
      const sideX = wingOffsets[i];
      const wHopA = Math.abs(Math.sin(this.elapsed * (hopFreq + 1.2) + i * 1.4 + 0.5)) * 0.13;
      const wA = this.wingmenA[i];
      wA.root.visible = tripletActive;
      if (tripletActive) {
        wA.root.scale.setScalar(wingScale);
        wA.root.position.set(this.slimeAX + sideX, wHopA, this.slimeAZ + 0.36);
        wA.coreMesh.rotation.y += dt * 3.6;
      }

      const wHopB = Math.abs(Math.sin(this.elapsed * (hopFreq + 1.2) + i * 1.4 + 1.2)) * 0.13;
      const wB = this.wingmenB[i];
      wB.root.visible = tripletActive;
      if (tripletActive) {
        wB.root.scale.setScalar(wingScale);
        wB.root.position.set(this.slimeBX + sideX, wHopB, this.slimeBZ + 0.36);
        wB.coreMesh.rotation.y -= dt * 3.6;
      }
    }

    // Invulnerability prismatic shield visual + rainbow shimmer
    const invulnActive = !this.merged && this.invulnTimeLeft > 0.01;
    for (const sVis of [this.slimeA, this.slimeB]) {
      if (sVis.shieldMesh && sVis.shieldRing) {
        sVis.shieldMesh.visible = invulnActive;
        sVis.shieldRing.visible = invulnActive;
        if (invulnActive) {
          const blink = this.invulnTimeLeft < 1.2 ? 0.22 + 0.22 * Math.sin(this.elapsed * 26) : 0.42;
          const sMat = sVis.shieldMesh.material as THREE.MeshPhysicalMaterial;
          sMat.emissive.setHSL((this.elapsed * 0.9) % 1, 0.95, 0.62);
          sMat.opacity = blink;
          sVis.shieldMesh.rotation.y += dt * 2.4;
          sVis.shieldMesh.rotation.x += dt * 1.1;

          const rMat = sVis.shieldRing.material as THREE.MeshBasicMaterial;
          rMat.color.setHSL(((this.elapsed * 0.9) + 0.35) % 1, 0.95, 0.68);
          sVis.shieldRing.rotation.z += dt * 4.5;
        }
      }
    }

    if (this.merged) {
      const mHop = Math.abs(Math.sin(this.elapsed * 11.5)) * 0.2;
      this.mergedSlime.root.position.set(0, mHop, -0.2);
      this.mergedSlime.glowDisc.position.y = 0.018 - mHop;
      this.mergedSlime.uniforms.uTime.value = this.elapsed * 1.45;
      this.mergedSlime.uniforms.uSquash.value = THREE.MathUtils.clamp(
        this.mergeSquash + Math.sin(this.elapsed * 11.5) * 0.11,
        -0.32,
        0.5
      );
      this.mergedSlime.coreMesh.rotation.y += dt * 4.4;
      if (this.mergedSlime.auraRing) {
        this.mergedSlime.auraRing.rotation.z += dt * 4.8;
      }
      if (this.mergedSlime.auraRingOuter) {
        this.mergedSlime.auraRingOuter.rotation.z -= dt * 3.6;
        this.mergedSlime.auraRingOuter.rotation.y += dt * 2.2;
      }
      if (this.mergedSlime.orbitShards) {
        this.mergedSlime.orbitShards.rotation.y += dt * 5.6;
      }
      this.slimeGlowLight.color.setHSL((this.elapsed * 0.8) % 1, 0.95, 0.62);
      this.slimeGlowLight.intensity = 3.0;
      this.slimeGlowLight.position.set(0, 2.0, -0.2);
    } else {
      const midX = (this.slimeAX + this.slimeBX) * 0.5;
      this.slimeGlowLight.position.set(midX, 1.7, 0.3);
      if (this.teamSuperActive) {
        this.slimeGlowLight.color.setHSL((this.elapsed * 1.6) % 1, 1.0, 0.65);
        this.slimeGlowLight.intensity = 5.2;
      } else if (invulnActive) {
        this.slimeGlowLight.color.setHSL((this.elapsed * 0.85) % 1, 0.95, 0.66);
        this.slimeGlowLight.intensity = 3.6;
      } else if (this.isAnyBossActive()) {
        this.slimeGlowLight.color.setHex(this.coopBoss.isActive() ? 0xffe45e : 0xff2c64);
        this.slimeGlowLight.intensity = 3.6;
      } else if (this.gravityMode === 'pull') {
        this.slimeGlowLight.color.setHex(0xd92eff);
        this.slimeGlowLight.intensity = 3.8;
      } else if (this.gravityMode === 'push') {
        this.slimeGlowLight.color.setHex(0x00f5d4);
        this.slimeGlowLight.intensity = 3.8;
      } else {
        this.slimeGlowLight.color.setHex(0xff94e8);
        this.slimeGlowLight.intensity = 2.0;
      }
    }

    if (this.teamSuperActive) {
      this.teamSuperBeam.update(
        this.elapsed,
        this.teamSuperTimeLeft,
        TEAM_SUPER_DURATION,
        this.slimeAX,
        this.slimeAZ,
        this.slimeBX,
        this.slimeBZ,
        this.merged
      );
    }

    // Advance course, Boss encounters (Twin-Core Warden alternates with Mechanical Boss in 2P Co-op), & particles
    this.course.update(dt, this.speed, this.elapsed, this.currentLevel, true, this.isAnyBossActive());

    if (this.coopBoss.isActive()) {
      this.coopBoss.update(
        dt,
        this.elapsed,
        this.currentLevel,
        this.merged,
        this.teamSuperActive,
        this.invulnTimeLeft > 0.01 || this.teamSuperActive,
        this.slimeAX,
        this.slimeAZ,
        this.slimeBX,
        this.slimeBZ,
        this.getCoopBossCallbacks()
      );
    } else if (this.boss.isActive()) {
      this.boss.update(
        dt,
        this.elapsed,
        this.currentLevel,
        this.distance,
        this.merged || this.teamSuperActive,
        this.invulnTimeLeft > 0.01 || this.teamSuperActive,
        this.slimeAX,
        this.slimeAZ,
        this.slimeBX,
        this.slimeBZ,
        this.getBossCallbacks()
      );
    } else if (this.gameMode === 'coop') {
      // In 2P Co-op, spawn Twin-Core Prism Warden first, then alternate with Mechanical Prism Titan
      this.coopBossSpawnTimer -= dt;
      if (this.coopBossSpawnTimer <= 0) {
        if (this.coopBossNextTwinCore) {
          this.coopBoss.triggerEncounter(this.getCoopBossCallbacks());
        } else {
          this.boss.triggerEncounter(this.getBossCallbacks(), this.currentLevel, this.distance);
        }
        this.coopBossNextTwinCore = !this.coopBossNextTwinCore;
        this.coopBossSpawnTimer = Math.max(6.2, 10.4 - this.coopBossesSurvived * 0.55);
      }
    } else {
      // Solo mode: standard Mechanical Prism Boss timer
      this.boss.update(
        dt,
        this.elapsed,
        this.currentLevel,
        this.distance,
        this.merged || this.teamSuperActive,
        this.invulnTimeLeft > 0.01 || this.teamSuperActive,
        this.slimeAX,
        this.slimeAZ,
        this.slimeBX,
        this.slimeBZ,
        this.getBossCallbacks()
      );
    }

    this.particles.update(dt, this.speed);

    // Check collisions, pickups, powerups, gravity wells & wave passes
    if (this.screen === 'playing') {
      this.checkCollisions();
    }
    this.updateCamera(dt);
    this.syncWindowState();
    this.hud.update(
      this.getSnapshot(),
      dt,
      MERGE_DURATION,
      MERGE_COOLDOWN,
      FLIP_DURATION,
      GRAVITY_BANNER_DURATION,
      this.getActiveBossLabel()
    );
  }

  private checkCollisions(): void {
    const levelCfg = getLevelConfig(this.currentLevel);
    const invuln = this.invulnTimeLeft > 0.01;
    const triplet = this.tripletTimeLeft > 0.01;

    // 1. Check Crystal Walls
    for (let i = this.course.walls.length - 1; i >= 0; i--) {
      const w = this.course.walls[i];
      if (w.smashed) continue;

      if (this.teamSuperActive) {
        if (w.z > -TEAM_SUPER_RANGE && w.z < 3.5) {
          this.course.removeWall(w);
          if (w.lane === 'A') this.coopP1Stats.smashes++;
          else this.coopP2Stats.smashes++;
          this.particles.spawnWallShatter(w.mesh.position, w.colorHex);
          this.particles.spawnCrystalBurst(w.mesh.position);
          this.particles.spawnJellyBurst(w.mesh.position, 0xffe86e, 10);
          this.addCameraShake(0.28, 0.7, 0.14, 1.2);
          this.bonusScore += 35;
          this.hud.pulseScore();
          if (this.superShatterSfxCooldown <= 0) {
            this.audio.playSmashImpact(false);
            this.superShatterSfxCooldown = 0.065;
          }
        }
        continue;
      }

      if (this.merged) {
        if (Math.abs(w.z - this.mergedSlime.root.position.z) < 1.45) {
          this.course.removeWall(w);
          if (w.lane === 'A') this.coopP1Stats.smashes++;
          else this.coopP2Stats.smashes++;
          this.particles.spawnWallShatter(w.mesh.position, w.colorHex);
          this.addCameraShake(0.38, 0.7, 0.18, 1.5);
          this.mergeSquashVel += 3.6;
          this.bonusScore += 15;
          this.hud.pulseScore();
          this.audio.playSmashImpact(false);
        }
        continue;
      }

      const slimeX = w.lane === 'A' ? this.slimeAX : this.slimeBX;
      const slimeZ = w.lane === 'A' ? this.slimeAZ : this.slimeBZ;
      const wallX = getSubLaneWorldX(w.lane, w.subLane);
      const dx = Math.abs(wallX - slimeX);
      const dz = Math.abs(w.z - slimeZ);

      // Invulnerability prismatic shield smashes/bounces through walls safely!
      if (invuln && dz < 0.85 && dx < 0.92) {
        this.course.removeWall(w);
        if (w.lane === 'A') this.coopP1Stats.smashes++;
        else this.coopP2Stats.smashes++;
        this.particles.spawnWallShatter(w.mesh.position, 0xffe86b);
        this.addCameraShake(0.24, 0.44, 0.08, 0.8);
        if (w.lane === 'A') this.slimeASquashVel += 3.4;
        else this.slimeBSquashVel += 3.4;
        this.bonusScore += 20;
        this.hud.pulseScore();
        this.hud.showCallout('SHIELD SMASH! +20');
        this.audio.playSmashImpact(false);
        continue;
      }

      // Tighter Triplet Split footprint: center weaves cleanly through narrow gaps while wingmen clip grazing barriers
      const centerHitX = triplet ? 0.52 : 0.74;
      if (triplet && dz < 0.74 && dx >= centerHitX && dx < 1.18) {
        this.course.removeWall(w);
        if (w.lane === 'A') this.coopP1Stats.smashes++;
        else this.coopP2Stats.smashes++;
        this.particles.spawnWallShatter(w.mesh.position, w.colorHex);
        this.addCameraShake(0.18, 0.35, 0.06, 0.5);
        this.bonusScore += 10;
        this.hud.pulseScore();
        this.audio.playSmashImpact(false);
        continue;
      }

      if (dz < 0.72 && dx < centerHitX) {
        const hitPos = new THREE.Vector3(slimeX, 0.5, slimeZ);
        const hitCol =
          w.lane === 'A'
            ? getThemeDef(this.saveData.selectedThemeA).colorHex
            : getThemeDef(this.saveData.selectedThemeB).colorHex;
        this.triggerGameOver(hitPos, hitCol);
        return;
      }

      // Track near-miss / clean adjacent-lane dodge once wall passes behind the slime
      if (w.z > slimeZ + 0.65 && !this.nearMissWallIds.has(w.id)) {
        this.nearMissWallIds.add(w.id);
        if (dx < 1.45) {
          if (w.lane === 'A') this.coopP1Stats.dodges++;
          else this.coopP2Stats.dodges++;
        }
      }
    }

    // 1b. Check Dynamic Moving Barriers (Sliding & Rotating Laser-Crystal Obstacles)
    const slidingPadX = triplet ? 0.24 : 0.36;
    const slidingPadZ = triplet ? 0.26 : 0.38;
    const rotHubR = triplet ? 0.48 : 0.6;
    const rotPadX = triplet ? 0.2 : 0.3;
    const rotPadZ = triplet ? 0.24 : 0.34;

    for (let i = this.course.movingBarriers.length - 1; i >= 0; i--) {
      const b = this.course.movingBarriers[i];
      if (b.smashed) continue;

      if (this.teamSuperActive) {
        if (b.z > -TEAM_SUPER_RANGE && b.z < 3.5) {
          this.course.removeMovingBarrier(b);
          if (b.lane === 'A') {
            this.coopP1Stats.smashes++;
          } else if (b.lane === 'B') {
            this.coopP2Stats.smashes++;
          } else {
            this.coopP1Stats.smashes++;
            this.coopP2Stats.smashes++;
          }
          const pos = new THREE.Vector3(b.currentX, 0.65, b.z);
          this.particles.spawnWallShatter(pos, b.colorHex);
          this.particles.spawnCrystalBurst(pos);
          this.particles.spawnJellyBurst(pos, 0xffe86e, 12);
          this.addCameraShake(0.36, 0.78, 0.18, 1.6);
          this.bonusScore += 60;
          this.hud.pulseScore();
          if (this.superShatterSfxCooldown <= 0) {
            this.audio.playSmashImpact(true);
            this.superShatterSfxCooldown = 0.065;
          }
        }
        continue;
      }

      if (this.merged) {
        if (Math.abs(b.z - this.mergedSlime.root.position.z) < 1.65) {
          this.course.removeMovingBarrier(b);
          if (b.lane === 'A') {
            this.coopP1Stats.smashes++;
          } else if (b.lane === 'B') {
            this.coopP2Stats.smashes++;
          } else {
            this.coopP1Stats.smashes++;
            this.coopP2Stats.smashes++;
          }
          this.particles.spawnWallShatter(
            new THREE.Vector3(b.currentX, 0.65, b.z),
            b.colorHex
          );
          this.addCameraShake(0.48, 0.82, 0.28, 2.5);
          this.mergeSquashVel += 4.4;
          this.bonusScore += 35;
          this.hud.pulseScore();
          this.hud.showCallout('BARRIER SMASH! +35');
          this.audio.playSmashImpact(true);
        }
        continue;
      }

      const slimesToCheck: Array<{ lane: 'A' | 'B'; x: number; z: number }> =
        b.lane === 'A'
          ? [{ lane: 'A', x: this.slimeAX, z: this.slimeAZ }]
          : b.lane === 'B'
            ? [{ lane: 'B', x: this.slimeBX, z: this.slimeBZ }]
            : [
                { lane: 'A', x: this.slimeAX, z: this.slimeAZ },
                { lane: 'B', x: this.slimeBX, z: this.slimeBZ },
              ];

      for (const s of slimesToCheck) {
        let hit = false;
        if (b.kind === 'sliding') {
          if (
            Math.abs(b.z - s.z) < b.halfDepth + slidingPadZ &&
            Math.abs(b.currentX - s.x) < b.halfWidth + slidingPadX
          ) {
            hit = true;
          }
        } else {
          const dx = s.x - b.centerX;
          const dz = s.z - b.z;
          const maxR = b.halfWidth + (triplet ? 0.3 : 0.42);
          if (dx * dx + dz * dz < maxR * maxR) {
            if (dx * dx + dz * dz < rotHubR * rotHubR) {
              hit = true;
            } else {
              const cosA = Math.cos(b.angle);
              const sinA = Math.sin(b.angle);
              const localX = dx * cosA - dz * sinA;
              const localZ = dx * sinA + dz * cosA;
              if (
                Math.abs(localX) < b.halfWidth + rotPadX &&
                Math.abs(localZ) < b.halfDepth + rotPadZ
              ) {
                hit = true;
              }
            }
          }
        }

        if (hit) {
          if (invuln) {
            this.course.removeMovingBarrier(b);
            if (s.lane === 'A') this.coopP1Stats.smashes++;
            else this.coopP2Stats.smashes++;
            this.particles.spawnWallShatter(new THREE.Vector3(b.currentX, 0.65, b.z), 0xffe86b);
            this.addCameraShake(0.36, 0.6, 0.16, 1.4);
            this.bonusScore += 40;
            this.hud.pulseScore();
            this.hud.showCallout('SHIELD SMASH! +40');
            this.audio.playSmashImpact(true);
            break;
          }
          const hitPos = new THREE.Vector3(s.x, 0.5, s.z);
          const hitCol =
            s.lane === 'A'
              ? getThemeDef(this.saveData.selectedThemeA).colorHex
              : getThemeDef(this.saveData.selectedThemeB).colorHex;
          this.triggerGameOver(hitPos, hitCol);
          return;
        }
      }

      if (!b.smashed && b.z > 0.85 && !this.nearMissBarrierIds.has(b.id)) {
        this.nearMissBarrierIds.add(b.id);
        if (b.lane === 'A') {
          this.coopP1Stats.dodges++;
        } else if (b.lane === 'B') {
          this.coopP2Stats.dodges++;
        } else {
          this.coopP1Stats.dodges++;
          this.coopP2Stats.dodges++;
        }
      }
    }

    // 2. Check Glowing Score Crystals (widened collection reach during Triplet Split!)
    const crystalReachX = triplet ? 1.52 : 0.92;
    for (let i = this.course.crystals.length - 1; i >= 0; i--) {
      const c = this.course.crystals[i];
      if (c.collected) continue;

      let collected = false;
      if (this.merged) {
        if (Math.abs(c.z - this.mergedSlime.root.position.z) < 1.6) {
          collected = true;
        }
      } else {
        const slimeX = c.lane === 'A' ? this.slimeAX : this.slimeBX;
        const slimeZ = c.lane === 'A' ? this.slimeAZ : this.slimeBZ;
        const crysX = getSubLaneWorldX(c.lane, c.subLane);
        if (Math.abs(c.z - slimeZ) < 1.0 && Math.abs(crysX - slimeX) < crystalReachX) {
          collected = true;
        }
      }

      if (collected) {
        this.course.removeCrystal(c);
        const pts = (this.merged ? levelCfg.crystalBonus * 2 : levelCfg.crystalBonus) + (triplet ? 10 : 0);
        this.crystals++;
        if (c.lane === 'A') this.coopP1Stats.crystals++;
        else this.coopP2Stats.crystals++;
        this.saveData.totalCrystals++;
        this.bonusScore += pts;
        this.particles.spawnCrystalBurst(c.mesh.position);
        this.hud.pulseScore();

        // Charge Shared Team Super Meter & check Sync Bonus when both Slime A and Slime B collect together!
        let triggeredSyncBonus = false;
        if (!this.teamSuperActive) {
          const prevCharge = this.teamSuperCharge;
          let addedCharge = CRYSTAL_SUPER_CHARGE;

          if (c.lane === 'A') {
            if (this.elapsed - this.lastCrystalTimeB <= SYNC_BONUS_WINDOW) {
              triggeredSyncBonus = true;
              this.lastCrystalTimeB = -10;
              this.lastCrystalTimeA = -10;
            } else {
              this.lastCrystalTimeA = this.elapsed;
            }
          } else {
            if (this.elapsed - this.lastCrystalTimeA <= SYNC_BONUS_WINDOW) {
              triggeredSyncBonus = true;
              this.lastCrystalTimeA = -10;
              this.lastCrystalTimeB = -10;
            } else {
              this.lastCrystalTimeB = this.elapsed;
            }
          }

          if (triggeredSyncBonus) {
            addedCharge += SYNC_BONUS_CHARGE;
            this.bonusScore += SYNC_BONUS_POINTS;
            const midPos = new THREE.Vector3(
              (this.slimeAX + this.slimeBX) * 0.5,
              0.9,
              (this.slimeAZ + this.slimeBZ) * 0.5
            );
            this.particles.spawnCrystalBurst(midPos);
            this.audio.playSyncBonusChime();
          }

          this.teamSuperCharge = Math.min(100, this.teamSuperCharge + addedCharge);
          if (prevCharge < 100 && this.teamSuperCharge >= 100) {
            this.audio.play('levelup', 1.22);
            this.hud.showCallout('⚡ TEAM SUPER READY!');
          } else if (triggeredSyncBonus) {
            this.hud.showCallout(`✨ SYNC BONUS! +${pts + SYNC_BONUS_POINTS}`);
          } else {
            this.hud.showCallout(triplet ? `+${pts} TRIPLET!` : `+${pts} CRYSTAL!`);
          }
        } else {
          this.hud.showCallout(triplet ? `+${pts} TRIPLET!` : `+${pts} CRYSTAL!`);
        }

        this.audio.play('crystal', 0.95 + Math.random() * 0.16);
        this.checkAndNotifyUnlocks();
        this.checkAndNotifyCoopAchievements();
        if (c.lane === 'A') this.slimeASquashVel += 2.6;
        else this.slimeBSquashVel += 2.6;
      }
    }

    // 2b. Check Collectible Prism Powerups (Triplet Split & Invulnerability Shield)
    for (let i = this.course.powerups.length - 1; i >= 0; i--) {
      const p = this.course.powerups[i];
      if (p.collected) continue;

      let picked = false;
      if (this.merged) {
        if (Math.abs(p.z - this.mergedSlime.root.position.z) < 1.8) {
          picked = true;
        }
      } else {
        const slimeX = p.lane === 'A' ? this.slimeAX : this.slimeBX;
        const slimeZ = p.lane === 'A' ? this.slimeAZ : this.slimeBZ;
        const pX = getSubLaneWorldX(p.lane, p.subLane);
        if (Math.abs(p.z - slimeZ) < 1.15 && Math.abs(pX - slimeX) < crystalReachX + 0.15) {
          picked = true;
        }
      }

      if (picked) {
        this.course.removePowerup(p);
        this.activatePowerup(p.kind);
      }
    }

    // 3. Check Pulsing Gravity Wells (pulls both slimes toward center OR pushes them apart)
    if (!this.merged) {
      for (const gw of this.course.gravityWells) {
        if (gw.pulsed) continue;
        if (gw.z > -1.7 && gw.z < 1.7) {
          gw.pulsed = true;
          this.gravityMode = gw.mode;
          this.gravityTimeLeft = GRAVITY_BANNER_DURATION;
          this.addCameraShake(0.3, 0.46, 0.1, 0.8);

          const themeA = getThemeDef(this.saveData.selectedThemeA);
          const themeB = getThemeDef(this.saveData.selectedThemeB);

          if (gw.mode === 'pull') {
            // Pull both slimes inward toward the center divider
            this.slimeALane = Math.min(1, this.slimeALane + 1);
            this.slimeBLane = Math.max(-1, this.slimeBLane - 1);
            this.particles.spawnDashBurst(this.slimeA.root.position, themeA.colorHex, themeA.rimHex, 1, this.speed);
            this.particles.spawnDashBurst(this.slimeB.root.position, themeB.colorHex, themeB.rimHex, -1, this.speed);
            this.audio.playGravityWarpBurst('pull');
            this.hud.showCallout('GRAVITY PULL!');
          } else {
            // Push both slimes outward apart
            this.slimeALane = Math.max(-1, this.slimeALane - 1);
            this.slimeBLane = Math.min(1, this.slimeBLane + 1);
            this.particles.spawnDashBurst(this.slimeA.root.position, themeA.colorHex, themeA.rimHex, -1, this.speed);
            this.particles.spawnDashBurst(this.slimeB.root.position, themeB.colorHex, themeB.rimHex, 1, this.speed);
            this.audio.playGravityWarpBurst('push');
            this.hud.showCallout('GRAVITY PUSH!');
          }

          this.slimeASquashVel += 4.8;
          this.slimeBSquashVel += 4.8;
          this.particles.spawnGravityPulse(gw.mesh.position, gw.mode);
        }
      }
    }

    // 4. Check Sticky Flip Tiles (Team Super vaporizes them; otherwise only when not merged/invulnerable)
    if (this.teamSuperActive) {
      for (let i = this.course.stickyTiles.length - 1; i >= 0; i--) {
        const st = this.course.stickyTiles[i];
        if (!st.triggered && st.z > -TEAM_SUPER_RANGE && st.z < 3.5) {
          this.course.removeStickyTile(st);
          this.particles.spawnJellyBurst(st.mesh.position, 0xc6ff24, 10);
        }
      }
    } else if (!this.merged && !invuln) {
      for (const st of this.course.stickyTiles) {
        if (st.triggered) continue;
        const slimeX = st.lane === 'A' ? this.slimeAX : this.slimeBX;
        const slimeZ = st.lane === 'A' ? this.slimeAZ : this.slimeBZ;
        const tileX = getSubLaneWorldX(st.lane, st.subLane);

        if (Math.abs(st.z - slimeZ) < 0.72 && Math.abs(tileX - slimeX) < 0.72) {
          st.triggered = true;
          if (this.gameMode === 'coop') {
            // In 2P Co-op, invert only that specific slime's steering independently!
            if (st.lane === 'A') {
              this.flipTimeA = FLIP_DURATION;
              this.slimeA.flipRing.visible = true;
              setSlimeExpression(this.slimeA, 'dizzy');
            } else {
              this.flipTimeB = FLIP_DURATION;
              this.slimeB.flipRing.visible = true;
              setSlimeExpression(this.slimeB, 'dizzy');
            }
          } else {
            // In Solo (Mirrored), flip only the triggered lane so mirrored steering shifts
            this.flipTimeA = st.lane === 'A' ? FLIP_DURATION : 0;
            this.flipTimeB = st.lane === 'B' ? FLIP_DURATION : 0;
            this.slimeA.flipRing.visible = st.lane === 'A';
            this.slimeB.flipRing.visible = st.lane === 'B';
            setSlimeExpression(this.slimeA, st.lane === 'A' ? 'dizzy' : 'happy');
            setSlimeExpression(this.slimeB, st.lane === 'B' ? 'dizzy' : 'happy');
          }
          this.particles.spawnJellyBurst(new THREE.Vector3(slimeX, 0.2, slimeZ), 0xc6ff24, 14);
          this.audio.play('sticky');
          this.hud.showCallout(
            this.gameMode === 'coop'
              ? st.lane === 'A'
                ? 'P1 INVERTED!'
                : 'P2 INVERTED!'
              : `LANE ${st.lane} FLIPPED!`
          );
        }
      }
    }

    // 5. Dual-Gap Pass callout reward when both slimes clear a tight dual-gap wave!
    for (const wave of this.course.waves) {
      if (!wave.scored && wave.z > 1.0) {
        wave.scored = true;
        if (wave.isDualGapPass && !this.merged) {
          this.coopP1Stats.dodges++;
          this.coopP2Stats.dodges++;
          this.bonusScore += 30;
          this.hud.pulseScore();
          this.audio.play('pass');
          this.hud.showCallout('DUAL GAP PASS! +30');
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    // Smooth quadratic trauma-based multi-axis shake + exponential recoil decay
    this.shakeTime += dt;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.65);
    this.shakePunchZ *= Math.exp(-dt * 12.0);
    this.shakeFovKick *= Math.exp(-dt * 10.0);
    if (this.shakePunchZ < 0.001) this.shakePunchZ = 0;
    if (this.shakeFovKick < 0.01) this.shakeFovKick = 0;

    const amp = this.shakeTrauma * this.shakeTrauma;
    const t = this.shakeTime;
    const sx =
      amp > 0.0001
        ? (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 29.7 + 1.4) * 0.4) * amp * 0.58
        : 0;
    const sy =
      amp > 0.0001
        ? (Math.cos(t * 53.1 + 0.7) * 0.6 + Math.sin(t * 31.9 + 2.6) * 0.4) * amp * 0.46
        : 0;
    const roll =
      amp > 0.0001
        ? (Math.sin(t * 37.5 + 0.4) * 0.65 + Math.cos(t * 23.1) * 0.35) * amp * 0.048
        : 0;

    // Subtle dynamic FOV boost during Team Super, Merge-Smash, boss chase swoops, high-speed levels, or impact kick
    const speedFovBoost = Math.min(5.0, Math.max(0, (this.speed - BASE_SPEED) * 0.18));
    const bossFovBoost = this.getActiveBossPhase() === 'attack' ? (this.boss.isSweepActive() || this.coopBoss.isCoreBreakWindow() ? 3.4 : 2.2) : 0;
    const superFovBoost = this.teamSuperActive ? 8.2 : 0;
    const targetFov =
      (this.camera.aspect < 0.85 ? 68 : this.camera.aspect < 1.15 ? 60 : 50) +
      (this.merged ? 7.0 : speedFovBoost + bossFovBoost) +
      superFovBoost +
      this.shakeFovKick;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8.5);
      this.camera.updateProjectionMatrix();
    }

    const swayX = this.screen === 'title' ? Math.sin(this.elapsed * 0.6) * 0.75 : 0;
    this.camera.position.set(
      this.baseCamPos.x + swayX + sx,
      this.baseCamPos.y + sy,
      this.baseCamPos.z + this.shakePunchZ
    );
    this.camera.lookAt(
      this.camLookAt.x + sx * 0.25,
      this.camLookAt.y + sy * 0.25,
      this.camLookAt.z
    );
    if (roll !== 0) {
      this.camera.rotateZ(roll);
    }
  }

  private getSnapshot(): GameStateSnapshot {
    const totalScore = this.getTotalScore();
    const flipA = this.flipTimeA > 0;
    const flipB = this.flipTimeB > 0;
    const flipLane: 'none' | 'A' | 'B' | 'both' =
      flipA && flipB ? 'both' : flipA ? 'A' : flipB ? 'B' : 'none';
    const flipTimeLeft = Math.max(this.flipTimeA, this.flipTimeB);
    const stageDef = getCoopStageDef(this.coopStage);

    return {
      screen: this.screen,
      gameMode: this.gameMode,
      coopStage: this.coopStage,
      coopStageNumber: stageDef.stageNumber,
      coopStageName: stageDef.name,
      score: totalScore,
      bonusScore: this.bonusScore,
      crystals: this.crystals,
      totalCrystals: this.saveData.totalCrystals,
      distance: Math.floor(this.distance),
      bestScore: Math.floor(Math.max(this.saveData.bestScore, totalScore)),
      bestDistance: Math.floor(Math.max(this.saveData.bestDistance, this.distance)),
      level: this.currentLevel,
      levelName: this.levelName,
      levelProgress: Number(this.levelProgress.toFixed(3)),
      maxLevel: Math.max(this.saveData.maxLevel, this.currentLevel),
      lives: this.screen === 'gameover' ? 0 : 1,
      speed: Number(this.speed.toFixed(2)),
      paused: this.paused,
      customizeOpen: this.customizeOpen,
      coopVictoryOpen: this.coopVictoryOpen,
      coopLeaderboardOpen: this.coopLeaderboardOpen,
      coopTeamName: this.saveData.coopLeaderboard.teamName,
      merged: this.merged,
      mergeTimeLeft: Number(this.mergeTimeLeft.toFixed(2)),
      mergeCooldown: Number(this.mergeCooldown.toFixed(2)),
      teamSuperCharge: Math.round(this.teamSuperCharge),
      teamSuperActive: this.teamSuperActive,
      teamSuperTimeLeft: Number(this.teamSuperTimeLeft.toFixed(2)),
      teamSuperDuration: TEAM_SUPER_DURATION,
      teamSuperRange: TEAM_SUPER_RANGE,
      teamSuperUsedCount: this.teamSuperUsedCount,
      flipLane,
      flipTimeLeft: Number(flipTimeLeft.toFixed(2)),
      flipTimeA: Number(this.flipTimeA.toFixed(2)),
      flipTimeB: Number(this.flipTimeB.toFixed(2)),
      flipDuration: FLIP_DURATION,
      gravityMode: this.gravityMode,
      gravityTimeLeft: Number(this.gravityTimeLeft.toFixed(2)),
      tripletTimeLeft: Number(this.tripletTimeLeft.toFixed(2)),
      tripletDuration: TRIPLET_DURATION,
      invulnTimeLeft: Number(this.invulnTimeLeft.toFixed(2)),
      invulnDuration: INVULN_DURATION,
      bossActive: this.isAnyBossActive(),
      bossType: this.getActiveBossType(),
      bossPhase: this.getActiveBossPhase(),
      bossEncounters: this.boss.getEncounters() + this.coopBoss.getEncounters(),
      bossSweepActive: this.boss.isSweepActive(),
      bossCoreBreakWindow: this.coopBoss.isCoreBreakWindow(),
      coopBossesSurvived: this.coopBossesSurvived,
      coopStats: {
        p1: { ...this.coopP1Stats },
        p2: { ...this.coopP2Stats },
        sharedUnlocks: [...this.runSharedUnlocks],
      },
      unlockedAchievements: [...this.saveData.unlockedAchievements],
      newlyUnlockedAchievements: [...this.runNewAchievements],
      selectedPortrait: this.saveData.selectedPortrait,
      selectedPortraitB: this.saveData.selectedPortraitB,
      selectedThemeA: this.saveData.selectedThemeA,
      selectedThemeB: this.saveData.selectedThemeB,
      unlockedPortraits: [...this.saveData.unlockedPortraits],
      unlockedThemes: [...this.saveData.unlockedThemes],
      graphicsQuality: this.qualityPreset,
      player: {
        slimeALane: this.slimeALane,
        slimeBLane: this.slimeBLane,
        slimeAX: Number(this.slimeAX.toFixed(2)),
        slimeBX: Number(this.slimeBX.toFixed(2)),
        merged: this.merged,
      },
    };
  }

  private syncWindowState(): void {
    if (window.game) {
      window.game.state = this.getSnapshot();
    }
  }

  private registerWindowHandle(): void {
    const handle: GameHandle = {
      state: this.getSnapshot(),
      sim: (seconds: number) => {
        const step = 1 / 60;
        let remaining = Math.max(0, seconds);
        while (remaining > 0.0001) {
          const dt = Math.min(step, remaining);
          this.stepSimulation(dt);
          remaining -= dt;
        }
      },
      pause: () => {
        this.manualPaused = true;
        this.paused = true;
        this.audio.stopGravityWellPitch();
        this.hud.setPausedIcon(true);
        this.syncWindowState();
      },
      resume: () => {
        this.manualPaused = false;
        this.paused = this.systemPaused || this.adInProgress;
        this.customizeOpen = false;
        this.coopLeaderboardOpen = false;
        this.hud.setPausedIcon(this.paused);
        this.syncWindowState();
      },
      startRun: () => this.startRun(),
      returnToTitle: () => this.returnToTitle(),
      continueCoopRun: () => this.continueCoopRun(),
      triggerCoopBossVictory: (smashed = false) => {
        if (this.gameMode !== 'coop') this.setGameMode('coop');
        if (this.screen !== 'playing') this.startRun();
        this.coopBossesSurvived++;
        this.coopP1Stats.bossesSurvived++;
        this.coopP2Stats.bossesSurvived++;
        if (this.bestBossClearTimeSec === null) {
          this.bestBossClearTimeSec = smashed ? 9.6 : 11.4;
        }
        if (this.bossChaseHitCount === 0) {
          this.flawlessBossSurvivals++;
        }
        this.presentCoopBossVictory(smashed, 'twin_core', smashed);
      },
      openCoopLeaderboard: (tab?: CoopLeaderboardTab) => this.openCoopLeaderboard(tab),
      closeCoopLeaderboard: () => this.closeCoopLeaderboard(),
      setCoopTeamName: (name: string) => this.setCoopTeamName(name),
      moveMirrored: (dir: -1 | 1) => this.moveMirrored(dir),
      moveSlime: (slot: 'A' | 'B', dir: -1 | 1) => this.moveSlime(slot, dir),
      setGameMode: (mode: GameMode) => this.setGameMode(mode),
      selectCoopStage: (stageId: CoopStageId) => this.selectCoopStage(stageId),
      triggerMerge: () => this.triggerMerge(),
      triggerTeamSuper: () => this.triggerTeamSuper(),
      fillTeamSuper: () => this.fillTeamSuper(),
      triggerPowerup: (kind: PrismPowerupKind) => this.activatePowerup(kind),
      triggerBoss: (kind?: 'mechanical' | 'twin_core') => this.triggerBossNow(kind),
      triggerCoopBoss: () => this.triggerCoopBossNow(),
      jumpToLevel: (level: number) => this.jumpToLevel(level),
      openCustomize: () => this.openCustomize(),
      closeCustomize: () => this.closeCustomize(),
      selectPortrait: (id: FacePortraitId, slot: 'A' | 'B' = 'A') => this.selectPortrait(id, slot),
      selectTheme: (slot: 'A' | 'B', id: JellyThemeId) => this.selectTheme(slot, id),
      setQuality: (preset: QualityPreset) => this.setQuality(preset),
      getAudioStats: () => ({
        unlocked: this.audio.isUnlocked(),
        muted: this.audio.isMuted(),
        lastAnnouncerClip: this.audio.lastAnnouncerClip,
        announcerPlayCount: this.audio.announcerPlayCount,
        crowdCheerCount: this.audio.crowdCheerCount,
      }),
    };
    window.game = handle;
  }

  private animate = (time?: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    this.timer.update(time);
    if (this.systemPaused || this.adInProgress) {
      return;
    }
    const dt = Math.min(this.timer.getDelta(), 0.05);
    if (this.bootFinished) {
      this.stepSimulation(dt);
    }
    this.composer.render();
    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      ytPlayables.notifyFirstFrameReady();
    }
  };
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    new DualPrismSlimeGame();
  });
} else {
  new DualPrismSlimeGame();
}
