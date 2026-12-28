// The automatic tempo plan. Called once per bar by the audio engine.
export const MIN_BPM = 30, MAX_BPM = 300;
export const clampBpm = (n) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));

export class SpeedPlan {
  constructor(settings) { this.settings = settings; this.reset(); }

  /** settings: { mode: 'manual'|'climb'|'stepback', start, target, inc, bars, back } */
  reset() { this.barsDone = 0; this.goingUp = true; }

  get auto() { return this.settings.mode !== 'manual'; }

  next(bpm) {
    const { mode, target, inc, back } = this.settings;
    if (mode === 'manual' || bpm >= target) return bpm;
    if (mode === 'stepback' && !this.goingUp) return clampBpm(bpm - Math.min(back, inc - 1));
    return clampBpm(Math.min(bpm + inc, target));
  }

  /** True when the bar now starting is the last one at this tempo. */
  lastBarBeforeChange(bpm) { return this.barsDone + 1 >= this.settings.bars && this.next(bpm) !== bpm; }

  /** Call as each bar ends; returns the tempo for the bar that follows. */
  barEnded(bpm) {
    if (!this.auto || ++this.barsDone < this.settings.bars) return bpm;
    const next = this.next(bpm);
    this.barsDone = 0;
    if (next !== bpm) this.goingUp = !this.goingUp;
    return next;
  }

  barsLeft() { return Math.max(1, this.settings.bars - this.barsDone); }
}
