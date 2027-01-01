class TouchInputManager {
  private touchDetected = false;
  public moveX = 0;
  public moveY = 0;
  private dashQueued = false;
  private ultQueued = false;
  private flaskQueued = false;
  private pauseQueued = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const hasTouch =
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
      this.touchDetected = hasTouch;
      window.addEventListener(
        'touchstart',
        () => {
          this.touchDetected = true;
        },
        { passive: true, once: true }
      );
    }
  }

  public get isTouchDevice(): boolean {
    return this.touchDetected;
  }

  public setMoveVector(x: number, y: number): void {
    const lenSq = x * x + y * y;
    if (lenSq > 1) {
      const invLen = 1 / Math.sqrt(lenSq);
      this.moveX = x * invLen;
      this.moveY = y * invLen;
    } else {
      this.moveX = x;
      this.moveY = y;
    }
  }

  public resetMove(): void {
    this.moveX = 0;
    this.moveY = 0;
  }

  public triggerDash(): void {
    this.dashQueued = true;
  }

  public triggerUlt(): void {
    this.ultQueued = true;
  }

  public triggerFlask(): void {
    this.flaskQueued = true;
  }

  public triggerPause(): void {
    this.pauseQueued = true;
  }

  public consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  public consumeUlt(): boolean {
    if (!this.ultQueued) return false;
    this.ultQueued = false;
    return true;
  }

  public consumeFlask(): boolean {
    if (!this.flaskQueued) return false;
    this.flaskQueued = false;
    return true;
  }

  public consumePause(): boolean {
    if (!this.pauseQueued) return false;
    this.pauseQueued = false;
    return true;
  }

  public resetAll(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.dashQueued = false;
    this.ultQueued = false;
    this.flaskQueued = false;
    this.pauseQueued = false;
  }
}

export const touchInput = new TouchInputManager();
