import { InputState } from './types';

// ============================================================================
// INPUT MANAGER — Multi-Touch Virtual Joystick + Swipe Look + Desktop Keyboard
// ============================================================================

export class InputManager {
  private keys = new Set<string>();
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Touch / virtual controls fed by React TouchControls overlay or canvas drag
  public joyX = 0;
  public joyY = 0;
  public touchSprint = false;

  private lookAccumX = 0;
  private lookAccumY = 0;
  private actionQueued = false;
  private attackQueued = false;
  private pauseQueued = false;
  private muteQueued = false;
  private cameraToggleQueued = false;

  private boundElement: HTMLElement | null = null;
  private swipePointerId: number | null = null;
  private swipeLastX = 0;
  private swipeLastY = 0;

  private onKeyDown = (e: KeyboardEvent) => {
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
    ) {
      e.preventDefault();
    }
    const wasDown = this.keys.has(e.code);
    this.keys.add(e.code);

    if (!wasDown) {
      if (e.code === 'KeyF' || e.code === 'KeyE') {
        this.actionQueued = true;
      } else if (e.code === 'Space' || e.code === 'KeyH') {
        this.attackQueued = true;
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        this.pauseQueued = true;
      } else if (e.code === 'KeyM') {
        this.muteQueued = true;
      } else if (e.code === 'KeyV') {
        this.cameraToggleQueued = true;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public resetActiveInput(): void {
    this.onBlur();
  }

  private onBlur = () => {
    this.keys.clear();
    this.mouseDragging = false;
    this.joyX = 0;
    this.joyY = 0;
    this.touchSprint = false;
    this.swipePointerId = null;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 0 || e.button === 2) {
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.mouseDragging) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.lookAccumX += dx * 0.0055;
    this.lookAccumY += dy * 0.004;
  };

  private onMouseUp = () => {
    this.mouseDragging = false;
  };

  public attach(el: HTMLElement): void {
    this.boundElement = el;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.boundElement) {
      this.boundElement.removeEventListener('mousedown', this.onMouseDown);
    }
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.boundElement = null;
  }

  // Touch swipe-to-look handlers for right-side camera drag zone
  public handleSwipeStart(pointerId: number, x: number, y: number): void {
    if (this.swipePointerId !== null) return;
    this.swipePointerId = pointerId;
    this.swipeLastX = x;
    this.swipeLastY = y;
  }

  public handleSwipeMove(pointerId: number, x: number, y: number): void {
    if (this.swipePointerId !== pointerId) return;
    const dx = x - this.swipeLastX;
    const dy = y - this.swipeLastY;
    this.swipeLastX = x;
    this.swipeLastY = y;
    this.lookAccumX += dx * 0.0065;
    this.lookAccumY += dy * 0.0045;
  }

  public handleSwipeEnd(pointerId: number): void {
    if (this.swipePointerId === pointerId) {
      this.swipePointerId = null;
    }
  }

  public triggerAction(): void {
    this.actionQueued = true;
  }

  public triggerAttack(): void {
    this.attackQueued = true;
  }

  public triggerPause(): void {
    this.pauseQueued = true;
  }

  public consumeMute(): boolean {
    const val = this.muteQueued;
    this.muteQueued = false;
    return val;
  }

  public consumeCameraToggle(): boolean {
    const val = this.cameraToggleQueued;
    this.cameraToggleQueued = false;
    return val;
  }

  public sample(dt: number): InputState {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;

    // Combine keyboard + virtual joystick
    let moveX = Math.abs(this.joyX) > 0.05 ? this.joyX : kx;
    let moveY = Math.abs(this.joyY) > 0.05 ? this.joyY : ky;

    // Normalize diagonal keyboard input
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    // Q/E keyboard camera orbit
    let keyLookX = 0;
    if (this.keys.has('KeyQ')) keyLookX -= 2.2 * dt;
    if (this.keys.has('KeyC')) keyLookX += 2.2 * dt;

    const state: InputState = {
      moveX,
      moveY,
      lookDeltaX: this.lookAccumX + keyLookX,
      lookDeltaY: this.lookAccumY,
      sprint:
        this.touchSprint ||
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight'),
      actionPressed: this.actionQueued,
      attackPressed: this.attackQueued,
      pausePressed: this.pauseQueued,
    };

    this.lookAccumX = 0;
    this.lookAccumY = 0;
    this.actionQueued = false;
    this.attackQueued = false;
    this.pauseQueued = false;

    return state;
  }
}
