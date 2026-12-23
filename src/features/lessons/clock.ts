/**
 * A pausable countdown for one scene: fires `onDone` once after `ms` of *running* time. Pausing
 * keeps the time left; `start` begins a new countdown (cancelling the old one).
 */
export class SceneClock {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private remaining = 0;
  private startedAt: number | null = null;
  private done: (() => void) | null = null;

  /** Start a new countdown of `ms`, running at once unless `paused`. */
  start(ms: number, onDone: () => void, paused = false): void {
    this.cancel();
    this.remaining = Math.max(0, ms);
    this.done = onDone;
    if (!paused) this.resume();
  }

  /** Time already run of the current countdown is kept; nothing fires while paused. */
  pause(): void {
    if (this.timer === null || this.startedAt === null) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.remaining = Math.max(0, this.remaining - (Date.now() - this.startedAt));
    this.startedAt = null;
  }

  resume(): void {
    if (this.timer !== null || !this.done) return;
    this.startedAt = Date.now();
    const fire = this.done;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.startedAt = null;
      this.done = null;
      this.remaining = 0;
      fire();
    }, this.remaining);
  }

  cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.startedAt = null;
    this.done = null;
    this.remaining = 0;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Milliseconds left (while running: as of now). */
  get left(): number {
    if (this.startedAt === null) return this.remaining;
    return Math.max(0, this.remaining - (Date.now() - this.startedAt));
  }
}
