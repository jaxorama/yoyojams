// Audio engine: schedules drums and guide notes a beat at a time on the audio clock,
// and queues matching events so the screen can follow what is actually being heard.
import { GROOVES, hitsForBeat, swing } from './grooves.js';

const SOUNDS = ['kick', 'snare', 'hat', 'hatopen', 'ride', 'crash', 'tomhi', 'tomlo', 'stick', 'bell'];
const GAIN = { kick: 0.95, snare: 0.75, hat: 0.3, hatopen: 0.3, ride: 0.32, crash: 0.42, tomhi: 0.7, tomlo: 0.8, stick: 0.7, bell: 0.4 };
const PAN = { hat: 0.25, hatopen: 0.25, ride: -0.3, crash: -0.2, tomhi: 0.15, tomlo: -0.25 };
const HALF_FEEL_BPM = 160;

export class Engine {
  bpm = 90;
  playing = false;
  groove = 'rock';
  countIn = true;
  markOne = false;
  autoHalf = true;
  voice = 'guitar'; // or 'bass'

  /**
   * hooks.barStart(bar)  -> { bpm, fill } as each bar is scheduled
   * hooks.beatNotes(beat) -> [{ at, dur, midi or pitches: [midi], ring, level, muted, ...anything the screen needs }]
   * hooks.stopped()       -> playback ended for any reason
   */
  constructor(hooks) { this.hooks = hooks; this.volumes = { drums: 0.8, guide: 0.4 }; }

  load() { return (this.loading ??= this.#load().catch((e) => { this.loading = null; throw e; })); }

  async #load() {
    // Lets iPad and iPhone play even with the silent switch on.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const ctx = this.ctx = this.ctx ?? new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (!this.out) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.12;
      // The compressor adds make-up gain; trim it so the busiest grooves stay below full scale.
      this.out = ctx.createGain(); this.out.gain.value = 0.42;
      comp.connect(this.out).connect(ctx.destination);
      this.buses = { drums: ctx.createGain(), guide: ctx.createGain() };
      const room = ctx.createConvolver(), send = ctx.createGain();
      room.buffer = this.#roomImpulse(); send.gain.value = 0.16;
      this.buses.drums.connect(comp); this.buses.drums.connect(send).connect(room).connect(comp);
      this.buses.guide.connect(comp);
      for (const k of ['drums', 'guide']) this.buses[k].gain.value = this.volumes[k];
      ctx.addEventListener('statechange', () => { if (this.playing && ctx.state !== 'running') this.stop(); });
    }
    this.samples ??= Object.fromEntries(await Promise.all(SOUNDS.map(async (name) => {
      const res = await fetch(`samples/${name}.wav`);
      if (!res.ok) throw new Error(`Could not load the ${name} sample`);
      return [name, await ctx.decodeAudioData(await res.arrayBuffer())];
    })));
  }

  #roomImpulse() {
    const { ctx } = this, len = Math.round(ctx.sampleRate * 0.45), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.17));
    }
    return buf;
  }

  // Plucked string (Karplus-Strong), rendered once per pitch.
  #plucks = new Map();
  #pluck(midi) {
    const bass = this.voice === 'bass', id = `${this.voice} ${midi}`;
    if (!this.#plucks.has(id)) {
      const sr = this.ctx.sampleRate, period = sr / (440 * 2 ** ((midi - 69) / 12)), n = Math.floor(period - 0.5);
      const frac = period - 0.5 - n, len = Math.round(sr * (bass ? 2.4 : 1.6));
      const buf = this.ctx.createBuffer(1, len, sr), out = buf.getChannelData(0), line = new Float32Array(n + 1);
      let lp = 0;
      for (let i = 0; i <= n; i++) { lp += 0.45 * (Math.random() * 2 - 1 - lp); line[i] = lp; }
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const p = i % (n + 1), a = line[p], b = line[(p + 1) % (n + 1)];
        const cur = b * (1 - frac) + a * frac;
        out[i] = a;
        line[p] = (cur + prev) * 0.4985;
        prev = cur;
      }
      // Laptop and tablet speakers barely reproduce a low E, so add overtones they can.
      if (bass) for (let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * 5);
      const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0.01);
      for (let i = 0; i < len; i++) out[i] *= 0.8 / peak * Math.min(1, (len - i) / 2000);
      this.#plucks.set(id, buf);
    }
    return this.#plucks.get(id);
  }

  setVolume(bus, v) {
    this.volumes[bus] = v;
    this.buses?.[bus].gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
  }

  #live = new Set();
  #play(buffer, bus, time, level, { pan = 0, rate = 1, dur } = {}) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buffer; src.playbackRate.value = rate; g.gain.value = level;
    src.connect(g);
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner(); p.pan.value = pan;
      g.connect(p).connect(this.buses[bus]);
    } else g.connect(this.buses[bus]);
    if (dur) { g.gain.setValueAtTime(level, time + dur * 0.9); g.gain.setTargetAtTime(0, time + dur * 0.9, 0.012); }
    this.#live.add(src);
    src.onended = () => this.#live.delete(src);
    src.start(time);
    if (dur) src.stop(time + dur + 0.08);
  }

  #drum(sound, time, level) {
    // Small differences between hits stop fast patterns sounding like a machine gun.
    const human = 0.92 + Math.random() * 0.08;
    this.#play(this.samples[sound], 'drums', time, GAIN[sound] * level * human, { pan: PAN[sound], rate: 0.99 + Math.random() * 0.02 });
  }

  async start() {
    if (this.playing || this.starting) return;
    this.starting = true;
    try {
      const ready = this.load();
      this.ctx.resume(); // must happen inside the tap for iPad
      await ready;
      await this.ctx.resume();
      this.beat = this.countIn ? -4 : 0;
      this.stretch = 1; this.stretchFrom = 0;
      this.fill = false; this.crash = true;
      this.nextTime = this.ctx.currentTime + 0.12;
      this.queue = [];
      this.playing = true;
      this.timer = setInterval(() => this.#pump(), 25);
      this.#pump();
    } finally { this.starting = false; }
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    for (const s of this.#live) { try { s.stop(); } catch { /* already ended */ } }
    this.#live.clear();
    this.queue = [];
    this.hooks.stopped();
  }

  #pump() {
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.05) this.nextTime = now + 0.05; // the device slept: pick up cleanly
    // Background tabs only get a timer about once a second, so look further ahead there.
    const ahead = document.hidden ? 1.6 : 0.15;
    try {
      while (this.playing && this.nextTime < now + ahead) this.#scheduleBeat();
    } catch (err) {
      this.stop(); // silence beats noise if something goes wrong
      throw err;
    }
  }

  #scheduleBeat() {
    const { beat, nextTime: t } = this;
    if (beat < 0) {
      this.#drum('stick', t, 1);
      this.queue.push({ time: t, type: 'count', n: beat + 5 });
      this.nextTime += 60 / this.bpm;
      this.beat++;
      return;
    }
    const inBar = beat % 4, bar = Math.floor(beat / 4);
    if (inBar === 0) {
      const before = this.bpm, plan = this.hooks.barStart(bar);
      this.bpm = plan.bpm; this.fill = plan.fill;
      this.crash = bar === 0 || plan.bpm !== before;
      const stretch = this.autoHalf && this.groove !== 'half' && this.bpm >= HALF_FEEL_BPM ? 2 : 1;
      if (stretch !== this.stretch) { this.stretch = stretch; this.stretchFrom = beat; }
    }
    const len = 60 / this.bpm, groove = GROOVES[this.groove];
    for (const h of hitsForBeat(groove, beat - this.stretchFrom, { stretch: this.stretch, fill: this.fill }))
      this.#drum(h.sound, t + h.at * len, h.level);
    if (inBar === 0 && this.crash) this.#drum('crash', t, 1);
    if (inBar === 0 && this.markOne) this.#drum('bell', t, 1);
    this.queue.push({ time: t, type: 'beat', beat: inBar, bar, length: len });

    // Move on before asking for notes, so an error there can never replay this beat.
    this.nextTime += len;
    this.beat++;
    const swung = groove.swing && this.stretch === 1;
    for (const n of this.hooks.beatNotes(beat)) {
      const at = swung && !n.straight ? swing(n.at) : n.at;
      const time = t + at * len;
      const pitches = n.pitches ?? (n.midi == null ? [] : [n.midi]);
      for (const midi of pitches) this.#play(this.#pluck(midi), 'guide', time, (n.level ?? 1) / Math.sqrt(pitches.length), { dur: n.muted ? 0.07 : Math.max(0.08, (n.ring ?? n.dur) * len) });
      this.queue.push({ ...n, time, type: 'note', length: n.dur * len });
    }
  }

  /** Audible position on the audio clock, allowing for speaker or headphone delay. */
  heardTime() { return this.ctx.currentTime - (this.ctx.outputLatency || 0); }

  /** Events that have become audible since the last call. */
  due() {
    const now = this.heardTime(), out = [];
    this.queue.sort((a, b) => a.time - b.time);
    while (this.queue.length && this.queue[0].time <= now) out.push(this.queue.shift());
    return out;
  }
}
