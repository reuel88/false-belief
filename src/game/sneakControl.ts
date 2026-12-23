export type SneakMode = 'toggle' | 'hold';

/** Keyboard intent, independent of simulation ticks so paused feedback stays immediate. */
export class SneakControl {
  mode: SneakMode = 'toggle';
  private held = new Set<string>();
  private toggled = false;
  get active(): boolean { return this.mode === 'toggle' ? this.toggled : this.held.size > 0; }
  down(code: string, repeat = false): void {
    if (repeat || this.held.has(code)) return;
    if (this.mode === 'toggle' && this.held.size === 0) this.toggled = !this.toggled;
    this.held.add(code);
  }
  up(code: string): void { this.held.delete(code); }
  blur(): void { this.held.clear(); }
  reset(): void { this.held.clear(); this.toggled = false; }
  setMode(mode: SneakMode): void { this.reset(); this.mode = mode; }
}
