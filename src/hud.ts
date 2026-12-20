import { COOP_ACHIEVEMENTS, getAchievementDef } from './achievements';
import {
  formatBossTime,
  getLeaderboardForTab,
  type CoopLeaderboardData,
  type CoopLeaderboardTab,
} from './coopLeaderboard';
import { getCoopStageDef, type CoopStageId } from './coopStages';
import {
  FACE_PORTRAITS,
  JELLY_THEMES,
  getPortraitDef,
  getThemeDef,
  getUnlockProgress,
  type FacePortraitId,
  type JellyThemeId,
} from './customization';
import { SlimeFaceSticker } from './faceTexture';
import { getUiStrings } from './i18n';
import type { CoopRunSummary, GameMode, GameStateSnapshot, LeaderboardEntry } from './types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onCoopContinue: () => void;
  onMainMenu: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onResume: () => void;
  onMergeClick: () => void;
  onTeamSuperClick: () => void;
  onOpenCustomize: () => void;
  onCloseCustomize: () => void;
  onOpenCoopLeaderboard: (tab?: CoopLeaderboardTab) => void;
  onCloseCoopLeaderboard: () => void;
  onUpdateTeamName: (name: string) => void;
  onSelectPortrait: (slot: 'A' | 'B', id: FacePortraitId) => void;
  onSelectTheme: (slot: 'A' | 'B', id: JellyThemeId) => void;
  onToggleQuality?: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectCoopStage: (stageId: CoopStageId) => void;
  onReviveWithAd: () => void;
  onDoubleScoreWithAd: () => void;
}

type CustomizeTab = 'faceA' | 'faceB' | 'themeA' | 'themeB';

const RING_CIRCUMFERENCE = 2 * Math.PI * 18; // r = 18 -> ~113.1

export class HudController {
  private readonly callbacks: HudCallbacks;

  private readonly hudTop: HTMLElement;
  private readonly hudBottom: HTMLElement;
  private readonly hudModeBadge: HTMLElement;
  private readonly coopTouchDivider: HTMLElement;
  private readonly coopHintP1: HTMLElement;
  private readonly coopHintP2: HTMLElement;
  private readonly coopHintP1Keys: HTMLElement;
  private readonly coopHintP2Keys: HTMLElement;
  private readonly titleTagline: HTMLElement;
  private readonly controlsStrip: HTMLElement;
  private readonly modeButtons: NodeListOf<HTMLButtonElement>;
  private readonly coopStagePicker: HTMLElement;
  private readonly coopStageDesc: HTMLElement;
  private readonly stageButtons: NodeListOf<HTMLButtonElement>;
  private readonly btnPauseMode: HTMLButtonElement | null;

  private readonly scoreBox: HTMLElement;
  private readonly hudScore: HTMLElement;
  private readonly hudBest: HTMLElement;
  private readonly hudCrystals: HTMLElement;
  private readonly hudLevel: HTMLElement;
  private readonly hudRealm: HTMLElement;
  private readonly hudLevelFill: HTMLElement;
  private readonly statusBanner: HTMLElement;
  private readonly statusText: HTMLElement;
  private readonly statusBarWrap: HTMLElement;
  private readonly statusBarFill: HTMLElement;
  private readonly pillTriplet: HTMLElement;
  private readonly pillTripletText: HTMLElement;
  private readonly pillTripletFill: HTMLElement;
  private readonly pillInvuln: HTMLElement;
  private readonly pillInvulnText: HTMLElement;
  private readonly pillInvulnFill: HTMLElement;
  private readonly levelUpToast: HTMLElement;
  private readonly levelUpTitle: HTMLElement;
  private readonly levelUpSub: HTMLElement;
  private readonly superReadyPrompt: HTMLElement;
  private readonly calloutPopup: HTMLElement;
  private readonly bossWarningVignette: HTMLElement;
  private readonly bossWarningBanner: HTMLElement;
  private readonly bossWarningHeadline: HTMLElement;
  private readonly bossWarningSub: HTMLElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;
  private readonly mergeBtn: HTMLButtonElement;
  private readonly mergeRing: SVGCircleElement;
  private readonly mergeIcon: HTMLElement;
  private readonly mergeTitle: HTMLElement;
  private readonly mergeSub: HTMLElement;
  private readonly teamSuperBtn: HTMLButtonElement;
  private readonly superIcon: HTMLElement;
  private readonly superTitle: HTMLElement;
  private readonly superPct: HTMLElement;
  private readonly superBarFill: HTMLElement;
  private readonly superSub: HTMLElement;

  private readonly bootSplash: HTMLElement | null;
  private readonly bootSplashSub: HTMLElement | null;
  private readonly titleOverlay: HTMLElement;
  private readonly pauseOverlay: HTMLElement;
  private readonly pauseHeading: HTMLElement | null;
  private readonly gameoverOverlay: HTMLElement;
  private readonly goHeading: HTMLElement | null;
  private readonly goLabelScore: HTMLElement | null;
  private readonly goLabelLevel: HTMLElement | null;
  private readonly goLabelBest: HTMLElement | null;
  private readonly lbTitle: HTMLElement | null;
  private readonly coopVictoryOverlay: HTMLElement;
  private readonly coopVictoryPanel: HTMLElement;
  private readonly coopLeaderboardOverlay: HTMLElement;
  private readonly customizeOverlay: HTMLElement;
  private readonly btnStart: HTMLButtonElement;
  private readonly btnTitleCustomize: HTMLButtonElement;
  private readonly btnTitleCoopLb: HTMLButtonElement;
  private readonly btnPauseResume: HTMLButtonElement;
  private readonly btnPauseCustomize: HTMLButtonElement;
  private readonly btnPauseQuality: HTMLButtonElement | null;
  private readonly btnPauseRestart: HTMLButtonElement;
  private readonly btnPauseMenu: HTMLButtonElement | null;
  private readonly btnGoReviveAd: HTMLButtonElement | null;
  private readonly btnGoDoubleAd: HTMLButtonElement | null;
  private readonly btnRestart: HTMLButtonElement;
  private readonly btnGoCustomize: HTMLButtonElement;
  private readonly btnGoCoopLb: HTMLButtonElement;
  private readonly btnCvReviveAd: HTMLButtonElement | null;
  private readonly btnCvDoubleAd: HTMLButtonElement | null;
  private readonly btnCvContinue: HTMLButtonElement;
  private readonly btnCvPlayAgain: HTMLButtonElement;
  private readonly btnCvLeaderboard: HTMLButtonElement;
  private readonly btnCvCustomize: HTMLButtonElement;
  private readonly btnCvMenu: HTMLButtonElement;
  private readonly btnCloseCustomize: HTMLButtonElement;
  private readonly btnDoneCustomize: HTMLButtonElement;
  private readonly btnCloseCoopLb: HTMLButtonElement;
  private readonly btnDoneCoopLb: HTMLButtonElement;

  private readonly cvBonusBadge: HTMLElement;
  private readonly cvNewRecord: HTMLElement;
  private readonly cvHeading: HTMLElement;
  private readonly cvSubtitle: HTMLElement;
  private readonly cvRankPill: HTMLElement;
  private readonly cvRankMeta: HTMLElement;
  private readonly cvTeamTagInput: HTMLInputElement;
  private readonly cvDistance: HTMLElement;
  private readonly cvScore: HTMLElement;
  private readonly cvLevel: HTMLElement;
  private readonly cvBosses: HTMLElement;
  private readonly cvP1Orb: HTMLElement;
  private readonly cvP1Face: HTMLImageElement;
  private readonly cvP1Style: HTMLElement;
  private readonly cvP1Crystals: HTMLElement;
  private readonly cvP1Smashes: HTMLElement;
  private readonly cvP1Dodges: HTMLElement;
  private readonly cvP1Bosses: HTMLElement;
  private readonly cvP2Orb: HTMLElement;
  private readonly cvP2Face: HTMLImageElement;
  private readonly cvP2Style: HTMLElement;
  private readonly cvP2Crystals: HTMLElement;
  private readonly cvP2Smashes: HTMLElement;
  private readonly cvP2Dodges: HTMLElement;
  private readonly cvP2Bosses: HTMLElement;
  private readonly cvBadgesCount: HTMLElement;
  private readonly cvBadgesGrid: HTMLElement;
  private readonly cvUnlocksList: HTMLElement;

  private readonly coopLbMeta: HTMLElement;
  private readonly coopLbStageNote: HTMLElement;
  private readonly lbTeamTagInput: HTMLInputElement;
  private readonly coopLbTabs: NodeListOf<HTMLButtonElement>;
  private readonly coopLbRows: HTMLElement;

  private readonly custTabs: NodeListOf<HTMLButtonElement>;
  private readonly custGrid: HTMLElement;
  private readonly custProgressMeta: HTMLElement;
  private readonly custPreviewA: HTMLElement;
  private readonly custPreviewB: HTMLElement;
  private readonly custPreviewOrbA: HTMLElement;
  private readonly custPreviewOrbB: HTMLElement;
  private readonly custPreviewFaceA: HTMLImageElement;
  private readonly custPreviewFaceB: HTMLImageElement;
  private readonly custPreviewLabelA: HTMLElement;
  private readonly custPreviewLabelB: HTMLElement;

  private readonly goScore: HTMLElement;
  private readonly goLevel: HTMLElement;
  private readonly goBest: HTMLElement;
  private readonly newRecordBadge: HTMLElement;
  private readonly lbList: HTMLElement;

  private activeTab: CustomizeTab = 'faceA';
  private activeCoopLbTab: CoopLeaderboardTab = 'all';
  private lastCoopLbData: CoopLeaderboardData | null = null;
  private lastCoopRunId: string | null = null;
  private lastCoopRunIsRecord = false;
  private lastSummaryStageId: CoopStageId = 'neon_factory';
  private currentMode: GameMode = 'solo';
  private lastState: GameStateSnapshot | null = null;
  private calloutTimer = 0;
  private levelUpTimer = 0;
  private scorePulseTimer = 0;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.hudTop = document.getElementById('hud-top')!;
    this.hudBottom = document.getElementById('hud-bottom')!;
    this.hudModeBadge = document.getElementById('hud-mode-badge')!;
    this.coopTouchDivider = document.getElementById('coop-touch-divider')!;
    this.coopHintP1 = document.getElementById('coop-hint-p1')!;
    this.coopHintP2 = document.getElementById('coop-hint-p2')!;
    this.coopHintP1Keys = document.getElementById('coop-hint-p1-keys')!;
    this.coopHintP2Keys = document.getElementById('coop-hint-p2-keys')!;
    this.titleTagline = document.getElementById('title-tagline')!;
    this.controlsStrip = document.getElementById('controls-strip')!;
    this.modeButtons = document.querySelectorAll<HTMLButtonElement>('.mode-btn');
    this.coopStagePicker = document.getElementById('coop-stage-picker')!;
    this.coopStageDesc = document.getElementById('coop-stage-desc')!;
    this.stageButtons = document.querySelectorAll<HTMLButtonElement>('.stage-btn');
    this.btnPauseMode = document.getElementById('btn-pause-mode') as HTMLButtonElement | null;

    this.scoreBox = document.getElementById('score-box')!;
    this.hudScore = document.getElementById('hud-score')!;
    this.hudBest = document.getElementById('hud-best')!;
    this.hudCrystals = document.getElementById('hud-crystals')!;
    this.hudLevel = document.getElementById('hud-level')!;
    this.hudRealm = document.getElementById('hud-realm')!;
    this.hudLevelFill = document.getElementById('hud-level-fill')!;
    this.statusBanner = document.getElementById('status-banner')!;
    this.statusText = document.getElementById('status-text')!;
    this.statusBarWrap = document.getElementById('status-bar-wrap')!;
    this.statusBarFill = document.getElementById('status-bar-fill')!;
    this.pillTriplet = document.getElementById('pill-triplet')!;
    this.pillTripletText = document.getElementById('pill-triplet-text')!;
    this.pillTripletFill = document.getElementById('pill-triplet-fill')!;
    this.pillInvuln = document.getElementById('pill-invuln')!;
    this.pillInvulnText = document.getElementById('pill-invuln-text')!;
    this.pillInvulnFill = document.getElementById('pill-invuln-fill')!;
    this.levelUpToast = document.getElementById('levelup-toast')!;
    this.levelUpTitle = document.getElementById('levelup-title')!;
    this.levelUpSub = document.getElementById('levelup-sub')!;
    this.superReadyPrompt = document.getElementById('super-ready-prompt')!;
    this.calloutPopup = document.getElementById('callout-popup')!;
    this.bossWarningVignette = document.getElementById('boss-warning-vignette')!;
    this.bossWarningBanner = document.getElementById('boss-warning-banner')!;
    this.bossWarningHeadline = document.getElementById('boss-warning-headline')!;
    this.bossWarningSub = document.getElementById('boss-warning-sub')!;
    this.btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
    this.btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
    this.mergeBtn = document.getElementById('merge-btn') as HTMLButtonElement;
    this.mergeRing = document.getElementById('merge-ring') as unknown as SVGCircleElement;
    this.mergeIcon = document.getElementById('merge-icon')!;
    this.mergeTitle = document.getElementById('merge-title')!;
    this.mergeSub = document.getElementById('merge-sub')!;
    this.teamSuperBtn = document.getElementById('team-super-btn') as HTMLButtonElement;
    this.superIcon = document.getElementById('super-icon')!;
    this.superTitle = document.getElementById('super-title')!;
    this.superPct = document.getElementById('super-pct')!;
    this.superBarFill = document.getElementById('super-bar-fill')!;
    this.superSub = document.getElementById('super-sub')!;

    this.bootSplash = document.getElementById('boot-splash');
    this.bootSplashSub = document.getElementById('boot-splash-sub');
    this.titleOverlay = document.getElementById('title-overlay')!;
    this.pauseOverlay = document.getElementById('pause-overlay')!;
    this.pauseHeading = document.getElementById('pause-heading');
    this.gameoverOverlay = document.getElementById('gameover-overlay')!;
    this.goHeading = document.getElementById('go-heading');
    this.goLabelScore = document.getElementById('go-label-score');
    this.goLabelLevel = document.getElementById('go-label-level');
    this.goLabelBest = document.getElementById('go-label-best');
    this.lbTitle = document.getElementById('lb-title');
    this.coopVictoryOverlay = document.getElementById('coop-victory-overlay')!;
    this.coopVictoryPanel = document.getElementById('coop-victory-panel')!;
    this.coopLeaderboardOverlay = document.getElementById('coop-leaderboard-overlay')!;
    this.customizeOverlay = document.getElementById('customize-overlay')!;

    this.btnStart = document.getElementById('btn-start') as HTMLButtonElement;
    this.btnTitleCustomize = document.getElementById('btn-title-customize') as HTMLButtonElement;
    this.btnTitleCoopLb = document.getElementById('btn-title-coop-lb') as HTMLButtonElement;
    this.btnPauseResume = document.getElementById('btn-pause-resume') as HTMLButtonElement;
    this.btnPauseCustomize = document.getElementById('btn-pause-customize') as HTMLButtonElement;
    this.btnPauseQuality = document.getElementById('btn-pause-quality') as HTMLButtonElement | null;
    this.btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;
    this.btnPauseMenu = document.getElementById('btn-pause-menu') as HTMLButtonElement | null;
    this.btnGoReviveAd = document.getElementById('btn-go-revive-ad') as HTMLButtonElement | null;
    this.btnGoDoubleAd = document.getElementById('btn-go-double-ad') as HTMLButtonElement | null;
    this.btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
    this.btnGoCustomize = document.getElementById('btn-go-customize') as HTMLButtonElement;
    this.btnGoCoopLb = document.getElementById('btn-go-coop-lb') as HTMLButtonElement;
    this.btnCvReviveAd = document.getElementById('btn-cv-revive-ad') as HTMLButtonElement | null;
    this.btnCvDoubleAd = document.getElementById('btn-cv-double-ad') as HTMLButtonElement | null;
    this.btnCvContinue = document.getElementById('btn-cv-continue') as HTMLButtonElement;
    this.btnCvPlayAgain = document.getElementById('btn-cv-play-again') as HTMLButtonElement;
    this.btnCvLeaderboard = document.getElementById('btn-cv-leaderboard') as HTMLButtonElement;
    this.btnCvCustomize = document.getElementById('btn-cv-customize') as HTMLButtonElement;
    this.btnCvMenu = document.getElementById('btn-cv-menu') as HTMLButtonElement;
    this.btnCloseCustomize = document.getElementById('btn-close-customize') as HTMLButtonElement;
    this.btnDoneCustomize = document.getElementById('btn-done-customize') as HTMLButtonElement;
    this.btnCloseCoopLb = document.getElementById('btn-close-coop-lb') as HTMLButtonElement;
    this.btnDoneCoopLb = document.getElementById('btn-done-coop-lb') as HTMLButtonElement;

    this.cvBonusBadge = document.getElementById('cv-bonus-badge')!;
    this.cvNewRecord = document.getElementById('cv-new-record')!;
    this.cvHeading = document.getElementById('cv-heading')!;
    this.cvSubtitle = document.getElementById('cv-subtitle')!;
    this.cvRankPill = document.getElementById('cv-rank-pill')!;
    this.cvRankMeta = document.getElementById('cv-rank-meta')!;
    this.cvTeamTagInput = document.getElementById('cv-team-tag-input') as HTMLInputElement;
    this.cvDistance = document.getElementById('cv-distance')!;
    this.cvScore = document.getElementById('cv-score')!;
    this.cvLevel = document.getElementById('cv-level')!;
    this.cvBosses = document.getElementById('cv-bosses')!;
    this.cvP1Orb = document.getElementById('cv-p1-orb')!;
    this.cvP1Face = document.getElementById('cv-p1-face') as HTMLImageElement;
    this.cvP1Style = document.getElementById('cv-p1-style')!;
    this.cvP1Crystals = document.getElementById('cv-p1-crystals')!;
    this.cvP1Smashes = document.getElementById('cv-p1-smashes')!;
    this.cvP1Dodges = document.getElementById('cv-p1-dodges')!;
    this.cvP1Bosses = document.getElementById('cv-p1-bosses')!;
    this.cvP2Orb = document.getElementById('cv-p2-orb')!;
    this.cvP2Face = document.getElementById('cv-p2-face') as HTMLImageElement;
    this.cvP2Style = document.getElementById('cv-p2-style')!;
    this.cvP2Crystals = document.getElementById('cv-p2-crystals')!;
    this.cvP2Smashes = document.getElementById('cv-p2-smashes')!;
    this.cvP2Dodges = document.getElementById('cv-p2-dodges')!;
    this.cvP2Bosses = document.getElementById('cv-p2-bosses')!;
    this.cvBadgesCount = document.getElementById('cv-badges-count')!;
    this.cvBadgesGrid = document.getElementById('cv-badges-grid')!;
    this.cvUnlocksList = document.getElementById('cv-unlocks-list')!;

    this.coopLbMeta = document.getElementById('coop-lb-meta')!;
    this.coopLbStageNote = document.getElementById('coop-lb-stage-note')!;
    this.lbTeamTagInput = document.getElementById('lb-team-tag-input') as HTMLInputElement;
    this.coopLbTabs = document.querySelectorAll<HTMLButtonElement>('.coop-lb-tab');
    this.coopLbRows = document.getElementById('coop-lb-rows')!;

    this.custTabs = document.querySelectorAll<HTMLButtonElement>('.cust-tab');
    this.custGrid = document.getElementById('cust-grid')!;
    this.custProgressMeta = document.getElementById('cust-progress-meta')!;
    this.custPreviewA = document.getElementById('cust-preview-a')!;
    this.custPreviewB = document.getElementById('cust-preview-b')!;
    this.custPreviewOrbA = document.getElementById('cust-preview-orb-a')!;
    this.custPreviewOrbB = document.getElementById('cust-preview-orb-b')!;
    this.custPreviewFaceA = document.getElementById('cust-preview-face-a') as HTMLImageElement;
    this.custPreviewFaceB = document.getElementById('cust-preview-face-b') as HTMLImageElement;
    this.custPreviewLabelA = document.getElementById('cust-preview-label-a')!;
    this.custPreviewLabelB = document.getElementById('cust-preview-label-b')!;

    this.goScore = document.getElementById('go-score')!;
    this.goLevel = document.getElementById('go-level')!;
    this.goBest = document.getElementById('go-best')!;
    this.newRecordBadge = document.getElementById('new-record-badge')!;
    this.lbList = document.getElementById('lb-list')!;

    this.btnStart.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onStart();
    });
    this.btnTitleCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCustomize();
    });
    this.btnTitleCoopLb.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCoopLeaderboard('all');
    });
    this.btnPauseResume.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onResume();
    });
    this.btnPauseMode?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onSelectMode(this.currentMode === 'solo' ? 'coop' : 'solo');
    });
    this.btnPauseCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCustomize();
    });
    this.btnPauseQuality?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleQuality?.();
    });
    this.btnPauseRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });
    this.btnPauseMenu?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMainMenu();
    });
    this.btnGoReviveAd?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onReviveWithAd();
    });
    this.btnGoDoubleAd?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onDoubleScoreWithAd();
    });
    this.btnRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });
    this.btnGoCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCustomize();
    });
    this.btnGoCoopLb.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCoopLeaderboard('all');
    });
    this.btnCvReviveAd?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onReviveWithAd();
    });
    this.btnCvDoubleAd?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onDoubleScoreWithAd();
    });
    this.btnCvContinue.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCoopContinue();
    });
    this.btnCvPlayAgain.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });
    this.btnCvLeaderboard.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCoopLeaderboard(this.lastSummaryStageId);
    });
    this.btnCvCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCustomize();
    });
    this.btnCvMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMainMenu();
    });
    this.btnCloseCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCloseCustomize();
    });
    this.btnDoneCustomize.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCloseCustomize();
    });
    this.customizeOverlay.addEventListener('click', (e) => {
      if (e.target === this.customizeOverlay) {
        callbacks.onCloseCustomize();
      }
    });
    this.btnCloseCoopLb.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCloseCoopLeaderboard();
    });
    this.btnDoneCoopLb.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCloseCoopLeaderboard();
    });
    this.coopLeaderboardOverlay.addEventListener('click', (e) => {
      if (e.target === this.coopLeaderboardOverlay) {
        callbacks.onCloseCoopLeaderboard();
      }
    });

    const wireTagInput = (input: HTMLInputElement) => {
      input.addEventListener('click', (e) => e.stopPropagation());
      input.addEventListener('change', () => {
        callbacks.onUpdateTeamName(input.value);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          callbacks.onUpdateTeamName(input.value);
          input.blur();
        }
      });
    };
    wireTagInput(this.cvTeamTagInput);
    wireTagInput(this.lbTeamTagInput);

    this.coopLbTabs.forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tab = tabBtn.dataset.lbTab as CoopLeaderboardTab | undefined;
        if (tab) {
          this.activeCoopLbTab = tab;
          this.renderCoopLeaderboard();
        }
      });
    });

    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.dataset.mode as GameMode | undefined;
        if (mode === 'solo' || mode === 'coop') {
          callbacks.onSelectMode(mode);
        }
      });
    });

    this.stageButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const stage = btn.dataset.stage as CoopStageId | undefined;
        if (stage) {
          callbacks.onSelectCoopStage(stage);
        }
      });
    });

    this.custTabs.forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tab = tabBtn.dataset.tab as CustomizeTab | undefined;
        if (tab) {
          this.activeTab = tab;
          this.renderCustomizeGrid();
        }
      });
    });

    this.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleMute();
    });
    this.btnPause.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onTogglePause();
    });
    this.mergeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMergeClick();
    });
    this.teamSuperBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onTeamSuperClick();
    });

    this.setGameMode('solo');
    this.setCoopStage('neon_factory');
  }

  private isTouchDevice(): boolean {
    return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  }

  public setCoopStage(stageId: CoopStageId): void {
    const def = getCoopStageDef(stageId);
    this.stageButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === stageId);
    });
    this.coopStageDesc.textContent = `STAGE ${def.stageNumber} · ${def.subtitle.toUpperCase()}`;
  }

  public showStageBanner(stageNumber: number, stageName: string, subtitle: string): void {
    this.levelUpTitle.textContent = `STAGE ${stageNumber}: ${stageName.toUpperCase()}`;
    this.levelUpSub.textContent = subtitle.toUpperCase();
    this.levelUpToast.classList.add('show');
    this.levelUpTimer = 2.4;
  }

  public setGameMode(mode: GameMode): void {
    this.currentMode = mode;
    const isCoop = mode === 'coop';
    const isTouch = this.isTouchDevice();

    this.modeButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    this.coopStagePicker.classList.toggle('visible', isCoop);
    this.btnTitleCoopLb.classList.toggle('visible', isCoop);

    if (this.btnPauseMode) {
      this.btnPauseMode.textContent = isCoop ? 'MODE: 2P CO-OP' : 'MODE: SOLO (MIRRORED)';
    }

    const t = getUiStrings();
    this.titleTagline.textContent = isCoop ? t.taglineCoop : t.taglineSolo;

    if (isCoop) {
      this.controlsStrip.innerHTML = isTouch
        ? '<span class="ctrl-chip"><span class="key-cap">LEFT HALF</span> P1 Slime A</span>' +
          '<span class="ctrl-chip"><span class="key-cap">RIGHT HALF</span> P2 Slime B</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SUPER BTN</span> Team Super</span>'
        : '<span class="ctrl-chip"><span class="key-cap">P1: A / D</span> Slime A</span>' +
          '<span class="ctrl-chip"><span class="key-cap">P2: ◀ / ▶</span> Slime B</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SPACE</span> Merge</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SHIFT / E</span> Team Super</span>';
      this.coopHintP1Keys.textContent = isTouch ? 'SWIPE LEFT' : 'A / D';
      this.coopHintP2Keys.textContent = isTouch ? 'SWIPE RIGHT' : '◀ / ▶';
    } else {
      this.controlsStrip.innerHTML = isTouch
        ? '<span class="ctrl-chip"><span class="key-cap">SWIPE</span> Mirror Move</span>' +
          '<span class="ctrl-chip"><span class="key-cap">TAP</span> Merge-Smash</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SUPER BTN</span> Team Super</span>'
        : '<span class="ctrl-chip"><span class="key-cap">SWIPE / A D / ◀ ▶</span> Mirror Move</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SPACE</span> Merge-Smash</span>' +
          '<span class="ctrl-chip"><span class="key-cap">SHIFT / E</span> Team Super</span>';
    }
  }

  public hideBootSplash(): void {
    this.bootSplash?.classList.add('hidden');
  }

  public setAdButtonsBusy(busy: boolean): void {
    const t = getUiStrings();
    const reviveBtns = [this.btnGoReviveAd, this.btnCvReviveAd];
    const doubleBtns = [this.btnGoDoubleAd, this.btnCvDoubleAd];
    for (const btn of reviveBtns) {
      if (!btn) continue;
      btn.disabled = busy;
      btn.textContent = busy ? t.adLoading : t.reviveAd;
    }
    for (const btn of doubleBtns) {
      if (!btn) continue;
      btn.disabled = busy;
      btn.textContent = busy ? t.adLoading : t.doubleScoreAd;
    }
  }

  public applyLocalization(): void {
    const t = getUiStrings();
    if (this.bootSplashSub) this.bootSplashSub.textContent = t.loading;
    this.btnStart.textContent = t.play;
    this.btnTitleCustomize.textContent = t.customize;
    this.btnTitleCoopLb.textContent = t.leaderboards;
    this.modeButtons.forEach((btn) => {
      if (btn.dataset.mode === 'solo') btn.textContent = t.modeSolo;
      else if (btn.dataset.mode === 'coop') btn.textContent = t.modeCoop;
    });
    this.titleTagline.textContent = this.currentMode === 'coop' ? t.taglineCoop : t.taglineSolo;

    if (this.pauseHeading) this.pauseHeading.textContent = t.paused;
    this.btnPauseResume.textContent = t.resume;
    this.btnPauseCustomize.textContent = t.customizeSlimes;
    this.btnPauseRestart.textContent = t.restartRun;
    if (this.btnPauseMenu) this.btnPauseMenu.textContent = t.mainMenu;

    if (this.goHeading) this.goHeading.textContent = t.splattered;
    if (this.goLabelScore) this.goLabelScore.textContent = t.score;
    if (this.goLabelLevel) this.goLabelLevel.textContent = t.level;
    if (this.goLabelBest) this.goLabelBest.textContent = t.best;
    if (this.lbTitle) this.lbTitle.textContent = t.topRuns;
    this.newRecordBadge.textContent = t.newRecord;
    this.btnRestart.textContent = t.playAgain;
    this.btnGoCustomize.textContent = t.customize;
    this.btnGoCoopLb.textContent = t.coopBoards;

    this.btnCvPlayAgain.textContent = t.playAgain;
    this.btnCvLeaderboard.textContent = t.leaderboards;
    this.btnCvCustomize.textContent = t.customize;
    this.btnCvMenu.textContent = t.mainMenu;

    if (this.btnGoReviveAd && !this.btnGoReviveAd.disabled) {
      this.btnGoReviveAd.textContent = t.reviveAd;
    }
    if (this.btnGoDoubleAd && !this.btnGoDoubleAd.disabled) {
      this.btnGoDoubleAd.textContent = t.doubleScoreAd;
    }
    if (this.btnCvReviveAd && !this.btnCvReviveAd.disabled) {
      this.btnCvReviveAd.textContent = t.reviveAd;
    }
    if (this.btnCvDoubleAd && !this.btnCvDoubleAd.disabled) {
      this.btnCvDoubleAd.textContent = t.doubleScoreAd;
    }
  }

  public setMutedIcon(muted: boolean): void {
    this.btnMute.textContent = muted ? '🔇' : '🔊';
  }

  public setPausedIcon(paused: boolean): void {
    this.btnPause.textContent = paused ? '▶' : '⏸';
  }

  public setQualityLabel(preset: 'ultra' | 'high'): void {
    if (this.btnPauseQuality) {
      this.btnPauseQuality.textContent =
        preset === 'ultra' ? 'GRAPHICS: ULTRA 8K' : 'GRAPHICS: HIGH';
    }
  }

  public showCallout(text: string): void {
    this.calloutPopup.textContent = text;
    this.calloutPopup.classList.add('show');
    this.calloutTimer = 1.05;
  }

  public pulseScore(): void {
    this.scoreBox.classList.add('pulse');
    this.scorePulseTimer = 0.24;
  }

  public showLevelUp(level: number, realmName: string): void {
    this.levelUpTitle.textContent = level > 50 ? `MASTERY LVL ${level}!` : `LEVEL ${level}!`;
    this.levelUpSub.textContent = realmName.toUpperCase();
    this.levelUpToast.classList.add('show');
    this.levelUpTimer = 1.9;
  }

  public refreshCustomizeModal(state: GameStateSnapshot): void {
    this.lastState = state;
    this.renderCustomizeGrid();
  }

  private renderCustomizeGrid(): void {
    const state = this.lastState;
    if (!state) return;

    const unlockStats = {
      maxLevel: state.maxLevel,
      totalCrystals: state.totalCrystals,
      bestDistance: state.bestDistance,
    };

    this.custProgressMeta.textContent = `MAX LVL ${state.maxLevel} · ◆ ${state.totalCrystals} CRYSTALS · BEST ${state.bestDistance}m`;

    // Update live dual-slime preview strip
    const themeA = getThemeDef(state.selectedThemeA);
    const themeB = getThemeDef(state.selectedThemeB);
    const faceA = getPortraitDef(state.selectedPortrait);
    const faceB = getPortraitDef(state.selectedPortraitB);

    this.custPreviewOrbA.style.background = themeA.swatchCss;
    this.custPreviewFaceA.src = SlimeFaceSticker.renderPreviewDataUrl(faceA.id);
    this.custPreviewFaceA.alt = faceA.name;
    this.custPreviewLabelA.textContent = `${faceA.name} · ${themeA.name}`;

    this.custPreviewOrbB.style.background = themeB.swatchCss;
    this.custPreviewFaceB.src = SlimeFaceSticker.renderPreviewDataUrl(faceB.id);
    this.custPreviewFaceB.alt = faceB.name;
    this.custPreviewLabelB.textContent = `${faceB.name} · ${themeB.name}`;

    const focusingA = this.activeTab === 'faceA' || this.activeTab === 'themeA';
    this.custPreviewA.classList.toggle('active-slot', focusingA);
    this.custPreviewB.classList.toggle('active-slot', !focusingA);

    this.custTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    });

    this.custGrid.innerHTML = '';

    if (this.activeTab === 'faceA' || this.activeTab === 'faceB') {
      const slot: 'A' | 'B' = this.activeTab === 'faceA' ? 'A' : 'B';
      const currentFaceId = slot === 'A' ? state.selectedPortrait : state.selectedPortraitB;

      for (const p of FACE_PORTRAITS) {
        const unlocked = state.unlockedPortraits.includes(p.id);
        const equipped = currentFaceId === p.id;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `cust-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;
        card.disabled = !unlocked;

        const img = document.createElement('img');
        img.className = 'cust-portrait-img';
        img.src = SlimeFaceSticker.renderPreviewDataUrl(p.id);
        img.alt = p.name;
        card.appendChild(img);

        const nameEl = document.createElement('div');
        nameEl.className = 'cust-card-name';
        nameEl.textContent = p.name;
        card.appendChild(nameEl);

        if (unlocked) {
          const badge = document.createElement('div');
          badge.className = `cust-card-badge${equipped ? ' equipped' : ' ready'}`;
          badge.textContent = equipped ? 'EQUIPPED' : 'EQUIP';
          card.appendChild(badge);

          card.addEventListener('click', (e) => {
            e.stopPropagation();
            this.callbacks.onSelectPortrait(slot, p.id);
          });
        } else {
          const prog = getUnlockProgress(p.requirement, unlockStats);
          const badge = document.createElement('div');
          badge.className = 'cust-card-badge locked';
          badge.textContent = `🔒 ${p.requirement.label}`;
          card.appendChild(badge);

          const progWrap = document.createElement('div');
          progWrap.className = 'cust-lock-prog';
          progWrap.innerHTML = `<div class="cust-lock-bar"><div class="cust-lock-fill" style="width:${Math.round(prog.ratio * 100)}%"></div></div><span class="cust-lock-txt">${prog.text}</span>`;
          card.appendChild(progWrap);
        }
        this.custGrid.appendChild(card);
      }
      return;
    }

    const slot: 'A' | 'B' = this.activeTab === 'themeA' ? 'A' : 'B';
    const currentId = slot === 'A' ? state.selectedThemeA : state.selectedThemeB;

    for (const theme of JELLY_THEMES) {
      const unlocked = state.unlockedThemes.includes(theme.id);
      const equipped = currentId === theme.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `cust-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;
      card.disabled = !unlocked;

      const orb = document.createElement('div');
      orb.className = 'cust-jelly-orb';
      orb.style.background = theme.swatchCss;
      card.appendChild(orb);

      const nameEl = document.createElement('div');
      nameEl.className = 'cust-card-name';
      nameEl.textContent = theme.name;
      card.appendChild(nameEl);

      if (unlocked) {
        const badge = document.createElement('div');
        badge.className = `cust-card-badge${equipped ? ' equipped' : ' ready'}`;
        badge.textContent = equipped ? 'EQUIPPED' : 'EQUIP';
        card.appendChild(badge);

        card.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onSelectTheme(slot, theme.id);
        });
      } else {
        const prog = getUnlockProgress(theme.requirement, unlockStats);
        const badge = document.createElement('div');
        badge.className = 'cust-card-badge locked';
        badge.textContent = `🔒 ${theme.requirement.label}`;
        card.appendChild(badge);

        const progWrap = document.createElement('div');
        progWrap.className = 'cust-lock-prog';
        progWrap.innerHTML = `<div class="cust-lock-bar"><div class="cust-lock-fill" style="width:${Math.round(prog.ratio * 100)}%"></div></div><span class="cust-lock-txt">${prog.text}</span>`;
        card.appendChild(progWrap);
      }
      this.custGrid.appendChild(card);
    }
  }

  public syncTeamNameInputs(teamName: string): void {
    if (document.activeElement !== this.cvTeamTagInput) {
      this.cvTeamTagInput.value = teamName;
    }
    if (document.activeElement !== this.lbTeamTagInput) {
      this.lbTeamTagInput.value = teamName;
    }
  }

  public refreshCoopLeaderboardModal(
    data: CoopLeaderboardData,
    tab?: CoopLeaderboardTab,
    latestRunId: string | null = null,
    isLatestNewRecord = false
  ): void {
    this.lastCoopLbData = data;
    if (tab) {
      this.activeCoopLbTab = tab;
    }
    if (latestRunId !== null) {
      this.lastCoopRunId = latestRunId;
      this.lastCoopRunIsRecord = isLatestNewRecord;
    }
    this.syncTeamNameInputs(data.teamName);
    this.renderCoopLeaderboard();
  }

  private renderCoopLeaderboard(): void {
    const data = this.lastCoopLbData;
    if (!data) return;

    this.coopLbTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbTab === this.activeCoopLbTab);
    });

    if (this.activeCoopLbTab === 'all') {
      this.coopLbStageNote.textContent = 'ALL STAGES COMBINED · TOP COOPERATIVE RUNS';
    } else {
      const def = getCoopStageDef(this.activeCoopLbTab);
      this.coopLbStageNote.textContent = `STAGE ${def.stageNumber}: ${def.name.toUpperCase()} · ${def.hazardTag}`;
    }

    const totalSaved = data.entries.length;
    const bestOverall = data.entries.reduce((max, e) => Math.max(max, e.score), 0);
    this.coopLbMeta.textContent =
      totalSaved > 0
        ? `TEAM ${data.teamName} · ${totalSaved} SAVED RUN${totalSaved > 1 ? 'S' : ''} · BEST ${bestOverall.toLocaleString()} PTS`
        : `TEAM ${data.teamName} · BEAT RIVAL TEAMS TO CLAIM #1!`;

    const entries = getLeaderboardForTab(data, this.activeCoopLbTab);
    this.coopLbRows.innerHTML = '';

    entries.forEach((entry, idx) => {
      const rank = idx + 1;
      const isLatest = entry.isPlayer && this.lastCoopRunId !== null && entry.id === this.lastCoopRunId;
      const row = document.createElement('div');
      row.className = `coop-lb-row${entry.isPlayer ? ' is-player' : ''}${isLatest ? ' is-latest' : ''}`;

      const rankEl = document.createElement('div');
      rankEl.className = `coop-lb-rank${rank === 1 ? ' top1' : rank === 2 ? ' top2' : rank === 3 ? ' top3' : ''}`;
      rankEl.textContent = rank === 1 ? '🥇 #1' : rank === 2 ? '🥈 #2' : rank === 3 ? '🥉 #3' : `#${rank}`;
      row.appendChild(rankEl);

      const teamCell = document.createElement('div');
      teamCell.className = 'coop-lb-team-cell';

      const teamLine = document.createElement('div');
      teamLine.className = 'coop-lb-team-line';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'coop-lb-team-name';
      nameSpan.textContent = entry.teamName;
      teamLine.appendChild(nameSpan);

      if (entry.isPlayer) {
        const youPill = document.createElement('span');
        youPill.className = 'coop-lb-you-pill';
        youPill.textContent = 'YOU';
        teamLine.appendChild(youPill);
      }
      if (isLatest && this.lastCoopRunIsRecord) {
        const newPill = document.createElement('span');
        newPill.className = 'coop-lb-new-pill';
        newPill.textContent = 'NEW RECORD!';
        teamLine.appendChild(newPill);
      }
      teamCell.appendChild(teamLine);

      if (this.activeCoopLbTab === 'all') {
        const stageDef = getCoopStageDef(entry.stageId);
        const stageChip = document.createElement('span');
        stageChip.className = 'coop-lb-stage-chip';
        stageChip.style.color = stageDef.accentHex;
        stageChip.textContent = `STG ${stageDef.stageNumber} · ${stageDef.shortName}`;
        teamCell.appendChild(stageChip);
      }
      row.appendChild(teamCell);

      const distEl = document.createElement('div');
      distEl.className = 'coop-lb-num coop-lb-hide-mobile';
      distEl.textContent = `${Math.floor(entry.distance)}m`;
      row.appendChild(distEl);

      const scoreEl = document.createElement('div');
      scoreEl.className = 'coop-lb-num score';
      scoreEl.textContent = Math.floor(entry.score).toLocaleString();
      row.appendChild(scoreEl);

      const bossEl = document.createElement('div');
      bossEl.className = 'coop-lb-num boss coop-lb-hide-mobile';
      bossEl.textContent = formatBossTime(entry.bossClearTimeSec);
      row.appendChild(bossEl);

      const mobileMeta = document.createElement('div');
      mobileMeta.className = 'coop-lb-mobile-meta';
      mobileMeta.textContent = `${Math.floor(entry.distance)}m · Boss ${formatBossTime(entry.bossClearTimeSec)}`;
      row.appendChild(mobileMeta);

      const badgesEl = document.createElement('div');
      badgesEl.className = 'coop-lb-badges';
      if (entry.badges.length > 0) {
        for (const badgeId of entry.badges) {
          const def = getAchievementDef(badgeId);
          const dot = document.createElement('span');
          dot.className = 'coop-lb-badge-dot';
          dot.style.background = def.accentGradient;
          dot.title = `${def.name}: ${def.description}`;
          dot.textContent = def.icon;
          badgesEl.appendChild(dot);
        }
      } else {
        const none = document.createElement('span');
        none.className = 'coop-lb-no-badges';
        none.textContent = '—';
        badgesEl.appendChild(none);
      }
      row.appendChild(badgesEl);

      this.coopLbRows.appendChild(row);
    });
  }

  public update(
    state: GameStateSnapshot,
    dt: number,
    mergeDuration: number,
    mergeCooldownMax: number,
    flipDuration: number,
    gravityDuration: number,
    bossLabel = ''
  ): void {
    this.lastState = state;
    const isPlaying = state.screen === 'playing';
    const showCust = state.customizeOpen;
    const showCoopLb = state.coopLeaderboardOpen && !showCust;
    const showCoopVictory = state.coopVictoryOpen && !showCust && !showCoopLb;
    const isCoop = state.gameMode === 'coop';
    const isTouch = this.isTouchDevice();

    this.hudTop.classList.toggle('visible', isPlaying);
    this.hudBottom.classList.toggle('visible', isPlaying && !state.paused && !showCoopVictory && !showCust && !showCoopLb);
    this.hudBottom.classList.toggle('coop-active', isCoop);
    this.hudModeBadge.classList.toggle('visible', isPlaying && isCoop);
    this.coopHintP1.classList.toggle('visible', isPlaying && isCoop);
    this.coopHintP2.classList.toggle('visible', isPlaying && isCoop);
    this.coopTouchDivider.classList.toggle('visible', isPlaying && !state.paused && !showCoopVictory && !showCust && !showCoopLb && isCoop && isTouch);

    this.titleOverlay.classList.toggle('visible', state.screen === 'title' && !showCust && !showCoopLb);
    this.pauseOverlay.classList.toggle('visible', isPlaying && state.paused && !showCoopVictory && !showCust && !showCoopLb);
    this.gameoverOverlay.classList.toggle('visible', state.screen === 'gameover' && !state.coopVictoryOpen && !showCust && !showCoopLb);
    this.coopVictoryOverlay.classList.toggle('visible', showCoopVictory);
    this.coopLeaderboardOverlay.classList.toggle('visible', showCoopLb);
    this.customizeOverlay.classList.toggle('visible', showCust);

    this.hudScore.textContent = String(Math.floor(state.score));
    this.hudBest.textContent = `BEST ${Math.floor(state.bestScore)}`;
    this.hudCrystals.textContent = `◆ ${state.crystals}`;
    if (isCoop) {
      this.hudLevel.textContent = `STG ${state.coopStageNumber}`;
      this.hudRealm.textContent = state.coopStageName;
      this.hudModeBadge.textContent = `2P CO-OP · LVL ${state.level}`;
    } else {
      this.hudLevel.textContent = `LVL ${state.level}`;
      this.hudRealm.textContent = state.levelName;
      this.hudModeBadge.textContent = '2P CO-OP';
    }
    this.hudLevelFill.style.width = `${Math.round(state.levelProgress * 100)}%`;

    // Intense Boss Warning Banner & Flashing Screen-Edge Vignette (right before boss swoops/fires)
    const showBossWarning = isPlaying && !state.paused && !showCoopVictory && !showCust && state.bossPhase === 'warning';
    this.bossWarningVignette.classList.toggle('active', showBossWarning);
    this.bossWarningBanner.classList.toggle('active', showBossWarning);
    if (showBossWarning) {
      if (state.bossType === 'twin_core') {
        this.bossWarningHeadline.textContent = '⚠ TWIN-CORE PRISM WARDEN ⚠';
        this.bossWarningSub.textContent =
          'CO-OP BOSS · SYNC SAFE ZONES & SHATTER CORE WITH TEAM SUPER!';
      } else {
        this.bossWarningHeadline.textContent = '⚠ WARNING: PRISM BOSS INCOMING ⚠';
        this.bossWarningSub.textContent =
          state.bossEncounters > 1
            ? `ENCOUNTER #${state.bossEncounters} · DODGE SWEEPING LASERS OR MERGE-SMASH!`
            : 'MECHANICAL PRISM TITAN DETECTED · WEAVE LASERS OR MERGE-SMASH!';
      }
    }

    // Status banner priority: Team Super Beam > Merge-Smash > Boss (attack/retreat) > Gravity Well Pulse > Mirror Flip
    if (isPlaying && state.teamSuperActive) {
      this.statusBanner.className = 'status-banner show super';
      this.statusText.textContent = `🌈 TEAM SUPER BEAM! ${state.teamSuperTimeLeft.toFixed(1)}s`;
      this.statusBarWrap.style.display = 'block';
      const pct = Math.max(0, Math.min(1, state.teamSuperTimeLeft / Math.max(0.1, state.teamSuperDuration)));
      this.statusBarFill.style.width = `${pct * 100}%`;
    } else if (isPlaying && state.merged) {
      this.statusBanner.className = 'status-banner show merge';
      this.statusText.textContent = `MERGE-SMASH! ${state.mergeTimeLeft.toFixed(1)}s`;
      this.statusBarWrap.style.display = 'block';
      const pct = Math.max(0, Math.min(1, state.mergeTimeLeft / mergeDuration));
      this.statusBarFill.style.width = `${pct * 100}%`;
    } else if (isPlaying && state.bossActive && state.bossPhase !== 'warning' && bossLabel) {
      this.statusBanner.className = state.bossCoreBreakWindow
        ? 'status-banner show super'
        : 'status-banner show boss';
      this.statusText.textContent = bossLabel;
      this.statusBarWrap.style.display = 'none';
    } else if (isPlaying && state.gravityMode !== 'none') {
      const isPull = state.gravityMode === 'pull';
      this.statusBanner.className = `status-banner show ${isPull ? 'gravity-pull' : 'gravity-push'}`;
      this.statusText.textContent = isPull ? 'GRAVITY PULL!' : 'GRAVITY PUSH!';
      this.statusBarWrap.style.display = 'block';
      const pct = Math.max(0, Math.min(1, state.gravityTimeLeft / gravityDuration));
      this.statusBarFill.style.width = `${pct * 100}%`;
    } else if (isPlaying && state.flipLane !== 'none') {
      const ending = state.flipTimeLeft <= 0.55;
      this.statusBanner.className = `status-banner show flip${ending ? ' ending' : ''}`;
      if (isCoop) {
        if (state.flipLane === 'both') {
          this.statusText.textContent = `P1 & P2 INVERTED · ${state.flipTimeLeft.toFixed(1)}s`;
        } else {
          const pLabel = state.flipLane === 'A' ? 'P1' : 'P2';
          this.statusText.textContent = `${pLabel} STEERING INVERTED · ${state.flipTimeLeft.toFixed(1)}s`;
        }
      } else {
        this.statusText.textContent = `LANE ${state.flipLane} FLIPPED · ${state.flipTimeLeft.toFixed(1)}s`;
      }
      this.statusBarWrap.style.display = 'block';
      const pct = Math.max(0, Math.min(1, state.flipTimeLeft / flipDuration));
      this.statusBarFill.style.width = `${pct * 100}%`;
    } else {
      this.statusBanner.className = 'status-banner';
    }

    // Pulsing "TEAM SUPER READY!" prompt when meter hits 100%
    const superReady = isPlaying && !state.paused && !showCoopVictory && !showCust && !state.teamSuperActive && state.teamSuperCharge >= 100;
    this.superReadyPrompt.classList.toggle('show', superReady);
    if (superReady) {
      if (state.bossCoreBreakWindow) {
        this.superReadyPrompt.textContent = isTouch
          ? '💥 CORE BREAK! TAP SUPER BTN NOW!'
          : '💥 CORE BREAK! PRESS SHIFT / E NOW!';
      } else {
        this.superReadyPrompt.textContent = isTouch
          ? '⚡ TEAM SUPER READY! TAP SUPER BTN'
          : '⚡ TEAM SUPER READY! PRESS SHIFT / E';
      }
    }

    // Active Prism Powerup Timer Pills (can display simultaneously!)
    const showTriplet = isPlaying && state.tripletTimeLeft > 0.01;
    this.pillTriplet.classList.toggle('show', showTriplet);
    if (showTriplet) {
      this.pillTripletText.textContent = `✦ TRIPLET x3 · ${state.tripletTimeLeft.toFixed(1)}s`;
      const pct = Math.max(0, Math.min(1, state.tripletTimeLeft / Math.max(0.1, state.tripletDuration)));
      this.pillTripletFill.style.width = `${pct * 100}%`;
    }

    const showInvuln = isPlaying && state.invulnTimeLeft > 0.01;
    this.pillInvuln.classList.toggle('show', showInvuln);
    if (showInvuln) {
      this.pillInvulnText.textContent = `★ PRISM SHIELD · ${state.invulnTimeLeft.toFixed(1)}s`;
      const pct = Math.max(0, Math.min(1, state.invulnTimeLeft / Math.max(0.1, state.invulnDuration)));
      this.pillInvulnFill.style.width = `${pct * 100}%`;
    }

    // Timers for callouts, level-up toast, and score pulse
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.calloutPopup.classList.remove('show');
      }
    }
    if (this.levelUpTimer > 0) {
      this.levelUpTimer -= dt;
      if (this.levelUpTimer <= 0) {
        this.levelUpToast.classList.remove('show');
      }
    }
    if (this.scorePulseTimer > 0) {
      this.scorePulseTimer -= dt;
      if (this.scorePulseTimer <= 0) {
        this.scoreBox.classList.remove('pulse');
      }
    }

    // Merge-Smash radial cooldown ring (calibrated to 3.0s duration)
    if (state.merged) {
      const frac = Math.max(0, Math.min(1, state.mergeTimeLeft / mergeDuration));
      this.mergeBtn.className = 'active';
      this.mergeRing.style.stroke = '#ffffff';
      this.mergeRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - frac));
      this.mergeIcon.textContent = '★';
      this.mergeTitle.textContent = 'SMASHING!';
      this.mergeSub.textContent = `${state.mergeTimeLeft.toFixed(1)}s / ${mergeDuration.toFixed(0)}s`;
    } else if (state.mergeCooldown <= 0.01) {
      this.mergeBtn.className = 'ready';
      this.mergeRing.style.stroke = '#ffe76e';
      this.mergeRing.style.strokeDashoffset = '0';
      this.mergeIcon.textContent = '⚡';
      this.mergeTitle.textContent = 'MERGE-SMASH';
      this.mergeSub.textContent = isCoop
        ? isTouch
          ? `TAP BUTTON · ${mergeDuration.toFixed(0)}s`
          : `SPACE / ENTER · ${mergeDuration.toFixed(0)}s`
        : isTouch
          ? `TAP ANYWHERE · ${mergeDuration.toFixed(0)}s`
          : `SPACE / TAP · ${mergeDuration.toFixed(0)}s`;
    } else {
      const readyFrac = Math.max(0, Math.min(1, 1 - state.mergeCooldown / mergeCooldownMax));
      this.mergeBtn.className = '';
      this.mergeRing.style.stroke = '#49f5ff';
      this.mergeRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - readyFrac));
      this.mergeIcon.textContent = String(Math.ceil(state.mergeCooldown));
      this.mergeTitle.textContent = 'RECHARGING';
      this.mergeSub.textContent = `${Math.ceil(state.mergeCooldown)}s`;
    }

    // Shared Team Super Meter & Button
    const chargePct = Math.round(Math.max(0, Math.min(100, state.teamSuperCharge)));
    if (state.teamSuperActive) {
      const beamPct = Math.max(0, Math.min(100, (state.teamSuperTimeLeft / Math.max(0.1, state.teamSuperDuration)) * 100));
      this.teamSuperBtn.className = 'active';
      this.superIcon.textContent = '💥';
      this.superTitle.textContent = 'BEAM SMASH!';
      this.superPct.textContent = `${state.teamSuperTimeLeft.toFixed(1)}s`;
      this.superBarFill.style.width = `${beamPct}%`;
      this.superSub.textContent = 'MEGA PRISM BEAM!';
    } else if (chargePct >= 100) {
      this.teamSuperBtn.className = 'ready';
      this.superIcon.textContent = '⚡';
      this.superTitle.textContent = 'TEAM SUPER';
      this.superPct.textContent = '100%';
      this.superBarFill.style.width = '100%';
      this.superSub.textContent = isTouch ? 'TAP TO UNLEASH!' : 'SHIFT / E TO UNLEASH!';
    } else {
      this.teamSuperBtn.className = '';
      this.superIcon.textContent = '🌈';
      this.superTitle.textContent = 'TEAM SUPER';
      this.superPct.textContent = `${chargePct}%`;
      this.superBarFill.style.width = `${chargePct}%`;
      this.superSub.textContent = isCoop ? 'SYNC CRYSTALS TO FILL' : 'COLLECT CRYSTALS';
    }
  }

  public showCoopSummary(
    summary: CoopRunSummary,
    state: GameStateSnapshot,
    canReviveWithAd = false,
    canDoubleScoreWithAd = false
  ): void {
    const t = getUiStrings();
    const isBossVictory = summary.context === 'boss_victory';
    const survivedAnyBoss = summary.bossesSurvived > 0;
    this.lastSummaryStageId = summary.coopStageId;
    this.lastCoopRunId = summary.runEntryId;
    this.lastCoopRunIsRecord = summary.isNewRecord || summary.isNewStageRecord;

    this.coopVictoryPanel.classList.toggle('summary-mode', !isBossVictory && !survivedAnyBoss);

    if (isBossVictory) {
      this.cvHeading.textContent = summary.coreBroken ? 'CORE BREAK VICTORY!' : 'CO-OP VICTORY!';
      if (summary.bossType === 'twin_core') {
        this.cvSubtitle.textContent = summary.coreBroken
          ? 'TWIN-CORE PRISM WARDEN SHATTERED BY TEAM SUPER!'
          : summary.bossSmashed
            ? 'TWIN-CORE PRISM WARDEN SMASHED TOGETHER!'
            : 'TWIN-CORE PRISM WARDEN SURVIVED TOGETHER!';
      } else {
        this.cvSubtitle.textContent = summary.bossSmashed
          ? 'MECHANICAL PRISM BOSS SHATTERED TOGETHER!'
          : 'MECHANICAL PRISM BOSS SURVIVED TOGETHER!';
      }
    } else if (survivedAnyBoss) {
      this.cvHeading.textContent = 'CO-OP VICTORY RUN!';
      this.cvSubtitle.textContent = `${summary.bossesSurvived} BOSS CHASE${summary.bossesSurvived > 1 ? 'S' : ''} SURVIVED · ${(summary.coopStageName ?? summary.levelName).toUpperCase()}`;
    } else {
      this.cvHeading.textContent = 'CO-OP RUN SUMMARY';
      this.cvSubtitle.textContent = `TEAMWORK SCORECARD · ${(summary.coopStageName ?? summary.levelName).toUpperCase()}`;
    }

    const showBonus = summary.coopBonusAwarded > 0;
    this.cvBonusBadge.classList.toggle('show', showBonus);
    if (showBonus) {
      this.cvBonusBadge.textContent = isBossVictory
        ? `★ CO-OP BOSS BONUS +${summary.coopBonusAwarded} ★`
        : `★ BOSS SURVIVAL BONUS +${summary.coopBonusAwarded} ★`;
    }
    this.cvNewRecord.classList.toggle('show', summary.isNewRecord || summary.isNewStageRecord);

    // Stage Leaderboard Rank Placement + Quick Team Tag
    const stageLabel = (summary.coopStageName ?? getCoopStageDef(summary.coopStageId).name).toUpperCase();
    const rankMedal = summary.stageRank === 1 ? '🥇 ' : summary.stageRank === 2 ? '🥈 ' : summary.stageRank === 3 ? '🥉 ' : '';
    this.cvRankPill.textContent = `${rankMedal}RANK #${summary.stageRank}`;
    this.cvRankMeta.textContent = `${stageLabel} · ALL-STAGES #${summary.allRank}`;
    this.syncTeamNameInputs(summary.teamName);

    // Combined Team Metrics
    this.cvDistance.textContent = `${Math.floor(summary.combinedDistance)}m`;
    this.cvScore.textContent = String(Math.floor(summary.totalScore));
    this.cvLevel.textContent = `LVL ${summary.level}`;
    this.cvBosses.textContent =
      summary.bossClearTimeSec !== null
        ? formatBossTime(summary.bossClearTimeSec)
        : summary.bossesSurvived > 0
          ? `${summary.bossesSurvived} CLEAR`
          : '—';

    // Player 1 (Slime A) & Player 2 (Slime B) Visual Orbs & Individual Stats
    const themeA = getThemeDef(state.selectedThemeA);
    const themeB = getThemeDef(state.selectedThemeB);
    const faceA = getPortraitDef(state.selectedPortrait);
    const faceB = getPortraitDef(state.selectedPortraitB);

    this.cvP1Orb.style.background = themeA.swatchCss;
    this.cvP1Face.src = SlimeFaceSticker.renderPreviewDataUrl(faceA.id);
    this.cvP1Style.textContent = `${faceA.name} · ${themeA.name}`;
    this.cvP1Crystals.textContent = String(summary.p1.crystals);
    this.cvP1Smashes.textContent = String(summary.p1.smashes);
    this.cvP1Dodges.textContent = String(summary.p1.dodges);
    this.cvP1Bosses.textContent = String(summary.p1.bossesSurvived);

    this.cvP2Orb.style.background = themeB.swatchCss;
    this.cvP2Face.src = SlimeFaceSticker.renderPreviewDataUrl(faceB.id);
    this.cvP2Style.textContent = `${faceB.name} · ${themeB.name}`;
    this.cvP2Crystals.textContent = String(summary.p2.crystals);
    this.cvP2Smashes.textContent = String(summary.p2.smashes);
    this.cvP2Dodges.textContent = String(summary.p2.dodges);
    this.cvP2Bosses.textContent = String(summary.p2.bossesSurvived);

    // Cooperative Achievements & Badges Showcase
    const earnedSet = new Set(summary.unlockedAchievements);
    const newlySet = new Set(summary.newlyUnlockedAchievements);
    this.cvBadgesCount.textContent = `${earnedSet.size} / ${COOP_ACHIEVEMENTS.length} EARNED`;
    this.cvBadgesGrid.innerHTML = '';
    for (const ach of COOP_ACHIEVEMENTS) {
      const earned = earnedSet.has(ach.id);
      const isNew = newlySet.has(ach.id);
      const card = document.createElement('div');
      card.className = `cv-badge-card${earned ? ' earned' : ' locked'}${isNew ? ' newly-earned' : ''}`;
      if (earned) {
        card.style.borderColor = ach.borderColor;
        card.style.boxShadow = `0 0 14px ${ach.glowColor}`;
      }

      if (isNew) {
        const ribbon = document.createElement('span');
        ribbon.className = 'cv-badge-new';
        ribbon.textContent = 'NEW!';
        card.appendChild(ribbon);
      }

      const iconEl = document.createElement('div');
      iconEl.className = 'cv-badge-icon';
      iconEl.style.background = earned ? ach.accentGradient : 'rgba(255, 255, 255, 0.1)';
      iconEl.textContent = earned ? ach.icon : '🔒';
      card.appendChild(iconEl);

      const nameEl = document.createElement('div');
      nameEl.className = 'cv-badge-name';
      nameEl.textContent = ach.name;
      card.appendChild(nameEl);

      const descEl = document.createElement('div');
      descEl.className = 'cv-badge-desc';
      descEl.textContent = ach.description;
      card.appendChild(descEl);

      this.cvBadgesGrid.appendChild(card);
    }

    // Shared Unlocks Earned During This Run
    this.cvUnlocksList.innerHTML = '';
    if (summary.sharedUnlocks.length > 0) {
      for (const item of summary.sharedUnlocks) {
        const chip = document.createElement('span');
        chip.className = 'cv-unlock-chip';
        chip.textContent = `✦ ${item}`;
        this.cvUnlocksList.appendChild(chip);
      }
    } else {
      const empty = document.createElement('span');
      empty.className = 'cv-unlock-empty';
      empty.textContent = 'Keep running together to unlock new Slime Studio portraits & jelly themes!';
      this.cvUnlocksList.appendChild(empty);
    }

    // Action Buttons: Show "Keep Running" on mid-run boss victory, and "Customize" + Rewarded Ads on end-of-run summary
    this.btnCvContinue.textContent = isBossVictory ? t.nextStage : t.keepRunning;
    this.btnCvContinue.style.display = isBossVictory ? 'inline-flex' : 'none';
    this.btnCvPlayAgain.className = isBossVictory ? 'secondary-cta' : 'primary-cta';
    this.btnCvCustomize.style.display = isBossVictory ? 'none' : 'inline-flex';
    this.btnCvReviveAd?.classList.toggle('hidden', isBossVictory || !canReviveWithAd);
    this.btnCvDoubleAd?.classList.toggle('hidden', isBossVictory || !canDoubleScoreWithAd);
  }

  public showGameOver(
    score: number,
    level: number,
    bestScore: number,
    isNewRecord: boolean,
    leaderboard: LeaderboardEntry[],
    canReviveWithAd = false,
    canDoubleScoreWithAd = false
  ): void {
    const sc = Math.floor(score);
    this.goScore.textContent = String(sc);
    this.goLevel.textContent = `LVL ${level}`;
    this.goBest.textContent = String(Math.floor(bestScore));
    this.newRecordBadge.classList.toggle('show', isNewRecord);
    this.btnGoReviveAd?.classList.toggle('hidden', !canReviveWithAd);
    this.btnGoDoubleAd?.classList.toggle('hidden', !canDoubleScoreWithAd);

    this.lbList.innerHTML = '';
    const entries =
      leaderboard.length > 0
        ? leaderboard
        : [{ score: sc, distance: 0, level, date: Date.now() }];
    let highlighted = false;
    entries.slice(0, 5).forEach((entry, idx) => {
      const li = document.createElement('li');
      const isCurrent = !highlighted && entry.score === sc;
      if (isCurrent) highlighted = true;
      li.className = isCurrent ? 'lb-row current' : 'lb-row';
      li.innerHTML = `<span class="lb-rank">#${idx + 1}</span><span>LVL ${entry.level} · ${isCurrent ? 'THIS RUN' : 'PRISM RUN'}</span><span class="lb-dist">${entry.score}</span>`;
      this.lbList.appendChild(li);
    });
  }
}
