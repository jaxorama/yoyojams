// Runs the real engine against a stand-in audio device and counts what it schedules.
import test from 'node:test';
import assert from 'node:assert/strict';

const starts = [];
const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {} });
const node = () => ({ gain: param(), pan: param(), playbackRate: param(), threshold: param(), ratio: param(), attack: param(), release: param(),
  connect(n) { return n; }, start(t) { starts.push(t); }, stop() {} });
class FakeContext {
  currentTime = 0; sampleRate = 8000; state = 'running';
  addEventListener() {} async resume() {}
  createBuffer(c, len) { const d = new Float32Array(len); return { getChannelData: () => d }; }
  async decodeAudioData() { return {}; }
}
for (const k of ['Gain', 'DynamicsCompressor', 'Convolver', 'BufferSource', 'StereoPanner']) FakeContext.prototype[`create${k}`] = node;
globalThis.window = { AudioContext: FakeContext };
globalThis.document = { hidden: false };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => null });
const { Engine } = await import('../site/js/engine.js');

async function playBar(beatNotes) {
  starts.length = 0;
  const e = new Engine({ barStart: () => ({ bpm: 120, fill: false }), beatNotes, stopped() {} });
  e.countIn = false; e.groove = 'hats';
  await e.start();
  // Step the clock through one bar (2 seconds), letting the engine's own timer run.
  for (let t = 0; t < 1.9; t += 0.1) { e.ctx.currentTime = t; await new Promise((r) => setTimeout(r, 30)); }
  e.stop();
  return starts.length;
}

test('each beat is scheduled once, for every kind of note event', async () => {
  const drums = await playBar(() => []);
  assert.equal(drums, 5, 'four hats and a crash');
  // Power chords tag events with the index of the chord on screen.
  assert.equal(await playBar(() => [{ at: 0, dur: 1, step: 0, chord: 2, midi: 45 }]), drums + 4);
  assert.equal(await playBar(() => [{ at: 0, dur: 1, idx: 0, pitches: [45, 52, 57] }]), drums + 12);
});
test('a failing screen hook cannot make the drums repeat', async () => {
  await assert.rejects(playBar(() => { throw new Error('boom'); }), /boom/);
  assert.ok(starts.length <= 2, `${starts.length} hits`);
});
