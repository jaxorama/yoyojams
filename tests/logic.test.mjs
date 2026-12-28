import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../site/js/theory.js';
import { SpeedPlan } from '../site/js/speed.js';
import { GROOVES, FILLS, hitsForBeat, swing } from '../site/js/grooves.js';
import { mergeBackup } from '../site/js/store.js';

const frets = (notes) => Array.from({ length: 6 }, (_, s) => notes.filter((n) => n.string === s).map((n) => n.fret).join('-')).join(' ');
const A = 9, G = 7, C = 0;

test('A minor pentatonic boxes match the standard shapes', () => {
  assert.equal(frets(T.buildShape('minorPent', A, 1)), '5-8 5-7 5-7 5-7 5-8 5-8');
  assert.equal(frets(T.buildShape('minorPent', A, 2)), '8-10 7-10 7-10 7-9 8-10 8-10');
  assert.equal(frets(T.buildShape('minorPent', A, 4)), '0-3 0-3 0-2 0-2 1-3 0-3');
});
test('other shapes match', () => {
  assert.equal(frets(T.buildShape('majorPent', A, 1)), '5-7 4-7 4-7 4-6 5-7 5-7');
  assert.equal(frets(T.buildShape('minorBlues', A, 1)), '5-8 5-6-7 5-7 5-7-8 5-8 5-8');
  assert.equal(frets(T.buildShape('major', G, 1)), '3-5-7 3-5-7 4-5-7 4-5-7 5-7-8 5-7-8');
  assert.equal(frets(T.buildShape('minor', A, 1)), '5-7-8 5-7-8 5-7-9 5-7-9 6-8-10 7-8-10');
});
test('every scale, key, shape and pattern is playable and stays in the scale', () => {
  for (const scale in T.SCALES) for (let key = 0; key < 12; key++) for (let shape = 1; shape <= T.shapeCount(scale); shape++) {
    const s = T.SCALES[scale];
    const allowed = new Set([...s.degrees, ...(s.blue ? [s.blue[1]] : [])].map((d) => (key + T.semitone(d)) % 12));
    for (const pattern in T.PATTERNS) {
      const { seq, shown } = T.buildExercise({ scale, key, shape, pattern });
      const where = `${scale} key ${key} shape ${shape} ${pattern}`;
      assert.ok(seq.length > 8, where);
      for (const n of [...seq, ...shown]) {
        assert.ok(n.fret >= 0 && n.fret <= 22, `${where}: fret ${n.fret}`);
        assert.equal(n.midi, T.TUNINGS.standard.midi[n.string] + n.fret, where);
        assert.ok(allowed.has(n.midi % 12), where);
      }
    }
    const span = T.buildShape(scale, key, shape).map((n) => n.fret);
    assert.ok(Math.max(...span) - Math.min(...span) <= 6, `${scale} ${key} ${shape} span`);
    const step = T.buildNextShape(scale, key, shape)[0].midi - T.buildShape(scale, key, shape)[0].midi;
    assert.ok(step >= 1 && step <= 4, `${scale} ${key} ${shape} next shape is ${step} away`);
  }
});
test('spelling', () => {
  assert.equal(T.spell('E♭', '♭3'), 'G♭');
  assert.equal(T.spell('F♯', '7'), 'E♯');
  assert.equal(T.spell('A', '♭5'), 'E♭');
});
test('power chords', () => {
  const base = { prog: 'rock', key: A, rootOn: '6', tuning: 'standard' };
  const names = (o) => T.buildProgression({ ...base, ...o }).map((c) => c.name).join(' ');
  assert.equal(names({}), 'A5 D5 E5 D5');
  assert.equal(names({ prog: 'metal' }), 'A5 G5 F5 G5');
  assert.deepEqual(T.buildProgression(base)[0].notes.map((n) => n.fret), [5, 7, 7]);
  const drop = T.buildProgression({ ...base, tuning: 'dropD' })[0];
  assert.deepEqual(drop.notes.map((n) => n.fret), [7, 7, 7]);
  for (const prog in T.PROGRESSIONS) for (let key = 0; key < 12; key++) for (const rootOn of ['closest', '6', '5']) for (const tuning in T.TUNINGS)
    for (const c of T.buildProgression({ prog, key, rootOn, tuning })) {
      const pcs = c.notes.map((n) => (T.TUNINGS[tuning].midi[n.string] + n.fret) % 12);
      assert.equal((pcs[1] - pcs[0] + 12) % 12, 7);
      assert.equal(pcs[2], pcs[0]);
    }
  for (const r of Object.values(T.RHYTHMS)) assert.equal(r.steps.length, 16);
  assert.equal(C, 0);
});
function run(settings, bars) {
  const p = new SpeedPlan(settings); let bpm = settings.start; const out = [bpm];
  for (let i = 0; i < bars; i++) {
    const warned = p.lastBarBeforeChange(bpm), next = p.barEnded(bpm);
    assert.equal(warned, next !== bpm, 'fill must play exactly before a change');
    bpm = next; out.push(bpm);
  }
  return out;
}
test('tempo plans', () => {
  assert.deepEqual(run({ mode: 'climb', start: 80, target: 92, inc: 5, bars: 2, back: 3 }, 8), [80, 80, 85, 85, 90, 90, 92, 92, 92]);
  assert.deepEqual(run({ mode: 'stepback', start: 80, target: 95, inc: 10, bars: 1, back: 5 }, 6), [80, 90, 85, 95, 95, 95, 95]);
  assert.equal(new SpeedPlan({ mode: 'manual', bars: 1 }).barEnded(100), 100);
  const stuck = run({ mode: 'stepback', start: 80, target: 90, inc: 5, bars: 1, back: 20 }, 40);
  assert.equal(stuck.at(-1), 90, 'a step back bigger than the step up still reaches the target');
});
test('grooves', () => {
  for (const [id, g] of Object.entries(GROOVES)) for (const s of Object.values(g.tracks)) assert.equal(s.length, g.div * 4, id);
  for (const d in FILLS) for (const s of Object.values(FILLS[d])) assert.equal(s.length, d * 2);
  for (const g of Object.values(GROOVES)) {
    const count = (n, stretch) => Array.from({ length: n }, (_, b) => hitsForBeat(g, b, { stretch })).flat();
    assert.equal(count(4, 1).length, count(8, 2).length);
    assert.ok(count(8, 2).every((h) => h.at >= 0 && h.at < 1));
  }
  assert.ok(Math.abs(swing(0.5) - 2 / 3) < 1e-9);
});
test('backups merge without duplicates and reject other files', () => {
  const log = (uid) => ({ uid, ex: 'x', label: 'X', bpm: 100, result: 'clean', at: '2026-01-01T00:00:00Z' });
  const mine = { version: 1, settings: {}, logs: [log('a')], practice: { '2026-01-01': 60 } };
  const r = mergeBackup(mine, { version: 1, logs: [log('a'), log('b'), { junk: 1 }], practice: { '2026-01-01': 30, '2026-01-02': 90 } });
  assert.equal(r.added, 1);
  assert.deepEqual(r.data.practice, { '2026-01-01': 60, '2026-01-02': 90 });
  assert.throws(() => mergeBackup(mine, { hello: 1 }));
});
