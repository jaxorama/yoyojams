import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../site/js/theory.js';
import { SpeedPlan } from '../site/js/speed.js';
import { GROOVES, FILLS, hitsForBeat, swing } from '../site/js/grooves.js';
import { EXERCISES, ORDERS, exercisesFor, buildFingerExercise } from '../site/js/fingers.js';
import { SONGS, riffSlots, parseTab } from '../site/js/songs.js';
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

test('finger exercises are playable from every start fret', () => {
  assert.equal(ORDERS.length, 24);
  assert.equal(new Set(ORDERS).size, 24);
  for (const ex in EXERCISES) for (let fret = 1; fret <= 12; fret++) for (const order of EXERCISES[ex].order ? ORDERS : ['1234']) {
    const run = buildFingerExercise({ ex, fret, order });
    for (const [i, n] of run.entries()) {
      assert.ok(n.string >= 0 && n.string <= 5 && n.fret >= 1 && n.fret <= 20 && n.finger >= 1 && n.finger <= 4, `${ex} ${fret} ${order}`);
      assert.equal(n.midi, T.TUNINGS.standard.midi[n.string] + n.fret);
      if (ex === 'scale') assert.equal(Math.abs(n.midi - run[(i + 1) % run.length].midi), 1, 'chromatic scale moves by semitones');
    }
  }
});
test('song riffs fill whole bars with real notes', () => {
  for (const s of Object.values(SONGS)) for (const part of ['lead', 'rhythm']) {
    const slots = riffSlots(s[part].bars);
    assert.equal(slots.length, s[part].bars.length * 16, s.title + part);
    for (const n of slots.flat()) assert.ok(n.string >= 0 && n.string <= 5 && n.fret >= 0 && n.fret <= 22, s.title + part);
  }
});
const show = (slots) => slots.map((s, i) => (s.length ? `${i}=${s.map((n) => `${6 - n.string}:${n.fret}`).sort().join('+')}` : '')).filter(Boolean).join(' ');
const tab = (...l) => l.join('\n');
test('pasted tab is read correctly', () => {
  const one = tab('e|-----------------|', 'B|-----------------|', 'G|-----------------|', 'D|---------2-------|', 'A|-----2-------2---|', 'E|-0---------------|');
  assert.equal(show(parseTab(one)), '0=6:0 4=5:2 8=4:2 12=5:2');
  assert.equal(parseTab(one).length, 16);
  assert.equal(show(parseTab(one, 'eighths')), '0=6:0 2=5:2 4=4:2 6=5:2');
  const mixed = tab('Intro', 'e|----------------|----------------|', 'B|-10-------------|----------------|', 'G|--9-------------|--------7h9-----|', 'D|----------------|----------------|', 'A|----------------|----------------|', 'E|----------------|-3--------------| x2', '', 'some words here');
  const m = parseTab(mixed);
  assert.equal(m.length, 32);
  assert.match(show(m), /^0=2:10\+3:9 16=6:3 23=3:7 \d+=3:9$/);
  assert.throws(() => parseTab('hello there'), /No tab found/);
  assert.throws(() => parseTab(tab('e|-----|', 'B|--1--|')), /needs six/);
  assert.throws(() => parseTab(Array(6).fill('|--------|').join('\n')), /no fret numbers/);
});
test('saved tabs travel in backups without replacing newer ones', () => {
  const mine = { version: 1, settings: {}, logs: [], practice: {}, tabs: { a: { text: 'mine', timing: 'spacing' } } };
  const { data } = mergeBackup(mine, { version: 1, logs: [], tabs: { a: { text: 'old', timing: 'spacing' }, b: { text: 'new', timing: 'eighths' }, c: 5 } });
  assert.deepEqual(data.tabs, { a: { text: 'mine', timing: 'spacing' }, b: { text: 'new', timing: 'eighths' } });
});

/* ---------- bass ---------- */
const BASS = T.TUNINGS.bass.midi;
const bassFrets = (notes) => [0, 1, 2, 3].map((s) => notes.filter((n) => n.string === s).map((n) => n.fret).join('-')).join(' ');
test('bass scale shapes match the standard one-hand patterns', () => {
  assert.equal(bassFrets(T.buildShape('major', G, 1, 'bass')), '3-5 2-3-5 2-4-5 2-4-5');
  assert.equal(bassFrets(T.buildShape('minor', A, 1, 'bass')), '5-7-8 5-7-8 5-7 4-5-7');
  assert.equal(bassFrets(T.buildShape('minorPent', A, 1, 'bass')), '5-8 5-7 5-7 5-7');
});
test('every bass scale exercise is in key, in order and within reach', () => {
  for (const scale in T.SCALES) for (let key = 0; key < 12; key++) for (let shape = 1; shape <= T.shapeCount(scale); shape++) {
    const s = T.SCALES[scale], where = `${scale} ${key} ${shape}`;
    const allowed = new Set([...s.degrees, ...(s.blue ? [s.blue[1]] : [])].map((d) => (key + T.semitone(d)) % 12));
    const box = T.buildShape(scale, key, shape, 'bass'), f = box.map((n) => n.fret).filter(Boolean);
    assert.ok(Math.max(...f) - Math.min(...f) <= 5, `${where} span`);
    box.slice(1).forEach((n, i) => assert.ok(n.midi > box[i].midi && n.string >= box[i].string, `${where} order`));
    for (const pattern in T.PATTERNS) for (const n of T.buildExercise({ scale, key, shape, pattern }, 'bass').seq) {
      assert.ok(n.string >= 0 && n.string <= 3 && n.fret >= 0 && n.fret <= 20, `${where} ${pattern}`);
      assert.equal(n.midi, BASS[n.string] + n.fret); assert.ok(allowed.has(n.midi % 12), where);
    }
  }
});
test('bass finger exercises stay on four strings', () => {
  const list = exercisesFor('bass');
  assert.ok(list.some(([k]) => k === 'alternate') && !list.some(([k]) => k === 'stretch'));
  assert.ok(!exercisesFor('guitar').some(([k]) => k === 'alternate'));
  for (const [ex, e] of list) for (let fret = 1; fret <= 12; fret++) for (const order of e.order ? ORDERS : ['1234'])
    for (const n of buildFingerExercise({ ex, fret, order }, 'bass')) {
      assert.ok(n.string >= 0 && n.string <= 3 && n.fret >= 1 && n.fret <= 20, `${ex} ${fret}`);
      assert.equal(n.midi, BASS[n.string] + n.fret);
    }
});
test('bass lines land on the right notes for every chord', () => {
  for (const prog in T.PROGRESSIONS) for (let key = 0; key < 12; key++) for (const line in T.BASS_LINES) for (const change of [2, 1, 0.5]) for (const rootOn of ['closest', '6', '5']) for (const tuning of ['bass', 'bassDropD']) {
    const { slots, chords } = T.buildBassLine({ prog, key, line, change, rootOn, tuning }), where = [prog, key, line, change, rootOn, tuning].join(' ');
    assert.equal(slots.length, chords.length * 16 * change, where);
    slots.forEach((slot, i) => {
      const root = (key + T.semitone(T.PROGRESSIONS[prog].bars[Math.floor(i / (16 * change))])) % 12;
      if (i % (16 * change) === 0) assert.equal(slot[0].midi % 12, root, `${where}: starts on the root`);
      for (const n of slot) {
        assert.ok(n.string >= 0 && n.string <= 3 && n.fret >= 0 && n.fret <= 17, `${where} fret ${n.fret}`);
        assert.equal(n.midi, T.TUNINGS[tuning].midi[n.string] + n.fret, where);
        const up = { 1: 0, 5: 7, 8: 0, 3: 4, '♭3': 3 }[n.role];
        if (up !== undefined) assert.equal((n.midi - root + 120) % 12, up, `${where} ${n.role}`);
      }
    });
  }
});
test('bass song riffs and pasted bass tab', () => {
  for (const s of Object.values(SONGS)) {
    const slots = riffSlots(s.bass.bars, 'bass');
    assert.equal(slots.length, 64, s.title);
    for (const n of slots.flat()) assert.ok(n.string >= 0 && n.string <= 3 && n.midi === BASS[n.string] + n.fret, s.title);
  }
  const t4 = tab('G|-----------------|', 'D|-------------2---|', 'A|-----2-----------|', 'E|-0---------------|');
  const slots = parseTab(t4, 'spacing', 'bass');
  assert.deepEqual(slots.map((s, i) => (s.length ? [i, s[0].string, s[0].midi] : null)).filter(Boolean), [[0, 0, 28], [4, 1, 35], [12, 2, 40]]);
  assert.throws(() => parseTab(t4), /needs six/);
  assert.throws(() => parseTab(tab(...Array(6).fill('|-----2---|')), 'spacing', 'bass'), /needs four/);
});
