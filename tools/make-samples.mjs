// Renders the drum kit to site/samples/*.wav. Everything is synthesised here, so there is no
// licence to worry about. To use recorded drums, replace any WAV with one of the same name.
import { writeFileSync } from 'node:fs';
const SR = 44100, TAU = Math.PI * 2;

let seed = 1234567;
const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const make = (secs, fn) => Float32Array.from({ length: Math.round(secs * SR) }, (_, i) => fn(i / SR, i));
const env = (t, decay, attack = 0.0008) => Math.min(1, t / attack) * Math.exp(-t / decay);
const mix = (...parts) => {
  const out = new Float32Array(Math.max(...parts.map(([b]) => b.length)));
  for (const [b, g] of parts) b.forEach((v, i) => { out[i] += v * g; });
  return out;
};
function biquad(buf, type, freq, q = 0.707) {
  const w = TAU * freq / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q);
  const [b0, b1, b2] = type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2]
    : type === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
  const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return buf.map((x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  });
}
const drive = (buf, k) => buf.map((v) => Math.tanh(v * k));
function sweep(secs, f0, f1, bend, decay) {
  let ph = 0;
  return make(secs, (t) => { ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / bend)) / SR; return Math.sin(ph) * env(t, decay); });
}
const burst = (secs, decay, attack) => make(secs, (t) => noise() * env(t, decay, attack));
const metal = (secs, freqs, decay) => make(secs, (t) =>
  freqs.reduce((s, f, k) => s + Math.sin(TAU * f * t + k * 1.7) * Math.exp(-t / (decay * (1 - k / (freqs.length * 1.6)))), 0) / freqs.length);
const squares = (secs, freqs, decay) => make(secs, (t) => freqs.reduce((s, f) => s + Math.sign(Math.sin(TAU * f * t)), 0) / freqs.length * env(t, decay));

function save(name, buf, peak = 0.92) {
  const fade = 0.01 * SR, max = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const out = Buffer.alloc(44 + buf.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + buf.length * 2, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(buf.length * 2, 40);
  buf.forEach((v, i) => out.writeInt16LE(Math.round(v / max * peak * Math.min(1, (buf.length - i) / fade) * 32767), 44 + i * 2));
  writeFileSync(new URL(`../site/samples/${name}.wav`, import.meta.url), out);
  console.log(name.padEnd(8), (out.length / 1024).toFixed(0) + ' KB');
}

const HAT = [5423, 6891, 8147, 9210, 10655, 12380];
const CYM = [421, 633, 967, 1371, 1893, 2557, 3301, 4127, 5233, 6521, 7919, 9371];

save('kick', drive(mix(
  [sweep(0.42, 170, 49, 0.028, 0.13), 1],
  [biquad(burst(0.03, 0.005), 'bp', 3200, 0.8), 0.9],
  [biquad(burst(0.12, 0.03), 'lp', 400), 0.35]), 1.8));
save('snare', drive(mix(
  [sweep(0.3, 270, 188, 0.012, 0.07), 0.8],
  [sweep(0.3, 420, 331, 0.01, 0.045), 0.4],
  [biquad(burst(0.34, 0.075), 'hp', 1500), 0.75],
  [biquad(burst(0.34, 0.03), 'bp', 4200, 0.7), 0.7]), 1.6));
save('hat', biquad(mix([squares(0.12, HAT, 0.022), 0.6], [burst(0.12, 0.02), 0.6]), 'hp', 7200));
save('hatopen', biquad(mix([squares(0.6, HAT, 0.17), 0.55], [burst(0.6, 0.16), 0.6]), 'hp', 6500));
save('ride', mix(
  [metal(1.5, [2210, 3127, 4391, 5683, 7219, 8837, 10133], 0.5), 0.8],
  [biquad(burst(1.5, 0.3), 'hp', 6000), 0.09],
  [biquad(burst(0.03, 0.004), 'bp', 5200, 1), 0.6]));
save('crash', biquad(mix(
  [burst(2, 0.5, 0.002), 0.6], [metal(2, CYM, 0.7), 0.7], [burst(0.2, 0.05), 0.4]), 'hp', 900));
save('tomhi', drive(mix([sweep(0.45, 250, 158, 0.04, 0.13), 1], [biquad(burst(0.04, 0.008), 'bp', 2400, 0.8), 0.6]), 1.4));
save('tomlo', drive(mix([sweep(0.6, 165, 92, 0.05, 0.18), 1], [biquad(burst(0.04, 0.008), 'bp', 1900, 0.8), 0.6]), 1.4));
save('stick', mix([metal(0.09, [1810, 2740, 4120], 0.014), 1], [biquad(burst(0.02, 0.003), 'bp', 3500, 1), 0.6]));
save('bell', biquad(squares(0.3, [562, 845], 0.06), 'bp', 1100, 0.8), 0.8);
