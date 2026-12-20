import type { GameMode } from './types';

export interface InputHandlers {
  onMove: (dir: -1 | 1) => void;
  onMoveSlime: (slot: 'A' | 'B', dir: -1 | 1) => void;
  onMerge: () => void;
  onTeamSuper: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onPrimaryAction: () => void; // Space/Enter on title or gameover
}

interface ActivePointer {
  startX: number;
  startY: number;
  lastStepX: number;
  startTime: number;
  swipeConsumed: boolean;
  slot: 'A' | 'B';
}

export class InputController {
  private readonly handlers: InputHandlers;
  private readonly target: HTMLElement;
  private mode: GameMode = 'solo';
  private enabled = true;

  private readonly pointers = new Map<number, ActivePointer>();

  // Gamepad edge-trigger state (supports up to 2 pads or dual-stick on 1 pad in 2P Co-op)
  private gpPrevAxisA = 0;
  private gpPrevAxisB = 0;
  private gpPrevMerge = false;
  private gpPrevSuper = false;
  private gpPrevPause = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;

  constructor(target: HTMLElement, handlers: InputHandlers) {
    this.target = target;
    this.handlers = handlers;

    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.onPointerDownBound = this.onPointerDown.bind(this);
    this.onPointerMoveBound = this.onPointerMove.bind(this);
    this.onPointerUpBound = this.onPointerUp.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    this.target.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.pointers.clear();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearActiveInputs();
    }
  }

  public clearActiveInputs(): void {
    this.pointers.clear();
    this.gpPrevAxisA = 0;
    this.gpPrevAxisB = 0;
    this.gpPrevMerge = false;
    this.gpPrevSuper = false;
    this.gpPrevPause = false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
      if (e.code === 'Escape') {
        (document.activeElement as HTMLElement).blur();
      }
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyA':
        e.preventDefault();
        if (this.mode === 'coop') {
          this.handlers.onMoveSlime('A', -1);
        } else {
          this.handlers.onMove(-1);
        }
        break;
      case 'KeyD':
        e.preventDefault();
        if (this.mode === 'coop') {
          this.handlers.onMoveSlime('A', 1);
        } else {
          this.handlers.onMove(1);
        }
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (this.mode === 'coop') {
          this.handlers.onMoveSlime('B', -1);
        } else {
          this.handlers.onMove(-1);
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (this.mode === 'coop') {
          this.handlers.onMoveSlime('B', 1);
        } else {
          this.handlers.onMove(1);
        }
        break;
      case 'Space':
        e.preventDefault();
        this.handlers.onMerge();
        this.handlers.onPrimaryAction();
        break;
      case 'Enter':
        e.preventDefault();
        this.handlers.onMerge();
        this.handlers.onPrimaryAction();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyE':
        e.preventDefault();
        this.handlers.onTeamSuper();
        break;
      case 'KeyM':
        this.handlers.onToggleMute();
        break;
      case 'KeyP':
      case 'Escape':
        this.handlers.onTogglePause();
        break;
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.enabled) return;
    // Ignore clicks on UI buttons
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    const rect = this.target.getBoundingClientRect();
    const midX = rect.left + rect.width * 0.5;
    const slot: 'A' | 'B' = e.clientX < midX ? 'A' : 'B';

    this.pointers.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      lastStepX: e.clientX,
      startTime: performance.now(),
      swipeConsumed: false,
      slot,
    });
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.enabled) return;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;

    if (this.mode === 'coop') {
      // Multi-touch independent left/right half swipe & drag
      const dx = e.clientX - p.lastStepX;
      const threshold = p.swipeConsumed ? 38 : 26;
      if (Math.abs(dx) >= threshold) {
        p.swipeConsumed = true;
        p.lastStepX = e.clientX;
        this.handlers.onMoveSlime(p.slot, dx > 0 ? 1 : -1);
      }
      return;
    }

    if (p.swipeConsumed) return;
    const dx = e.clientX - p.startX;
    const SWIPE_THRESHOLD = 32;
    if (Math.abs(dx) >= SWIPE_THRESHOLD) {
      p.swipeConsumed = true;
      this.handlers.onMove(dx > 0 ? 1 : -1);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.enabled) {
      this.pointers.delete(e.pointerId);
      return;
    }
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);

    if (this.mode === 'coop') {
      // In 2P Co-op, Merge-Smash is triggered via the center Merge button (or Space/Enter)
      // so accidental taps on left/right zones don't misfire merge.
      return;
    }

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    const elapsed = performance.now() - p.startTime;

    if (!p.swipeConsumed && Math.hypot(dx, dy) < 22 && elapsed < 360) {
      this.handlers.onMerge();
    }
  }

  public pollGamepad(): void {
    if (!this.enabled) return;
    if (!navigator.getGamepads) return;
    const pads = Array.from(navigator.getGamepads()).filter(
      (pad): pad is Gamepad => pad !== null
    );
    if (pads.length === 0) return;

    const pad0 = pads[0];
    let axisA = 0;
    if (pad0.axes[0] < -0.5 || pad0.buttons[14]?.pressed) axisA = -1;
    else if (pad0.axes[0] > 0.5 || pad0.buttons[15]?.pressed) axisA = 1;

    if (this.mode === 'solo') {
      if (axisA !== 0 && axisA !== this.gpPrevAxisA) {
        this.handlers.onMove(axisA as -1 | 1);
      }
      this.gpPrevAxisA = axisA;
    } else {
      if (axisA !== 0 && axisA !== this.gpPrevAxisA) {
        this.handlers.onMoveSlime('A', axisA as -1 | 1);
      }
      this.gpPrevAxisA = axisA;

      let axisB = 0;
      const pad1 = pads[1];
      if (pad1) {
        if (pad1.axes[0] < -0.5 || pad1.buttons[14]?.pressed) axisB = -1;
        else if (pad1.axes[0] > 0.5 || pad1.buttons[15]?.pressed) axisB = 1;
      } else if (pad0.axes.length > 2) {
        // Fallback: right stick controls Slime B when using a single controller
        if (pad0.axes[2] < -0.5) axisB = -1;
        else if (pad0.axes[2] > 0.5) axisB = 1;
      }
      if (axisB !== 0 && axisB !== this.gpPrevAxisB) {
        this.handlers.onMoveSlime('B', axisB as -1 | 1);
      }
      this.gpPrevAxisB = axisB;
    }

    const mergePressed = pads.some((pad) => Boolean(pad.buttons[0]?.pressed || pad.buttons[5]?.pressed));
    if (mergePressed && !this.gpPrevMerge) {
      this.handlers.onMerge();
      this.handlers.onPrimaryAction();
    }
    this.gpPrevMerge = mergePressed;

    const superPressed = pads.some((pad) => Boolean(pad.buttons[3]?.pressed || pad.buttons[4]?.pressed));
    if (superPressed && !this.gpPrevSuper) {
      this.handlers.onTeamSuper();
    }
    this.gpPrevSuper = superPressed;

    const pausePressed = pads.some((pad) => Boolean(pad.buttons[9]?.pressed));
    if (pausePressed && !this.gpPrevPause) {
      this.handlers.onTogglePause();
    }
    this.gpPrevPause = pausePressed;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.target.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.pointers.clear();
  }
}
