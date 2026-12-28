// Pure music logic: note spelling, scale shapes, picking patterns, power chords. No DOM, no audio.
const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export const MAJOR_KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const MINOR_KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];

// Low string first.
export const TUNINGS = {
  standard: { name: 'Standard', midi: [40, 45, 50, 55, 59, 64], labels: ['E', 'A', 'D', 'G', 'B', 'E'] },
  dropD: { name: 'Drop D', midi: [38, 45, 50, 55, 59, 64], labels: ['D', 'A', 'D', 'G', 'B', 'E'] },
};

export const SCALES = {
  minorPent: { name: 'Minor pentatonic', minor: true, degrees: ['1', '♭3', '4', '5', '♭7'], perString: 2 },
  majorPent: { name: 'Major pentatonic', minor: false, degrees: ['1', '2', '3', '5', '6'], perString: 2 },
  minorBlues: { name: 'Minor blues', minor: true, degrees: ['1', '♭3', '4', '5', '♭7'], perString: 2, blue: ['4', '♭5', '5'] },
  majorBlues: { name: 'Major blues', minor: false, degrees: ['1', '2', '3', '5', '6'], perString: 2, blue: ['2', '♭3', '3'] },
  major: { name: 'Major scale', minor: false, degrees: ['1', '2', '3', '4', '5', '6', '7'], perString: 3 },
  minor: { name: 'Natural minor', minor: true, degrees: ['1', '2', '♭3', '4', '5', '♭6', '♭7'], perString: 3 },
};

export const PATTERNS = {
  updown: 'Up and down',
  threes: 'Groups of 3',
  fours: 'Groups of 4',
  skips: 'Skip a note (thirds)',
  connect: 'Up this shape, down the next',
};

const mod = (n, m) => ((n % m) + m) % m;

export function semitone(degree) {
  const n = parseInt(degree.replace(/\D/g, ''), 10);
  return MAJOR_STEPS[n - 1] + (degree.includes('♯') ? 1 : 0) - (degree.includes('♭') ? 1 : 0);
}

/** Spell a degree in a key: spell('E♭', '♭3') is G♭. Falls back to a simple name over a double accidental. */
export function spell(root, degree) {
  const li = LETTERS.indexOf(root[0]);
  const rootPc = NATURAL[li] + (root.includes('♯') ? 1 : 0) - (root.includes('♭') ? 1 : 0);
  const pc = mod(rootPc + semitone(degree), 12);
  const l = (li + parseInt(degree.replace(/\D/g, ''), 10) - 1) % 7;
  const diff = mod(pc - NATURAL[l] + 6, 12) - 6;
  if (Math.abs(diff) > 1) return FLAT_NAMES[pc];
  return LETTERS[l] + (diff === 1 ? '♯' : diff === -1 ? '♭' : '');
}

export const keyName = (pc, minor) => (minor ? MINOR_KEYS : MAJOR_KEYS)[pc];

function layOut(startMidi, startIdx, scale, root) {
  const open = TUNINGS.standard.midi, notes = [];
  const n = scale.degrees.length;
  const rootMidi = startMidi - semitone(scale.degrees[startIdx]);
  for (let i = 0; i < scale.perString * 6; i++) {
    const at = startIdx + i, degree = scale.degrees[at % n];
    const midi = rootMidi + 12 * Math.floor(at / n) + semitone(degree);
    const string = Math.floor(i / scale.perString);
    notes.push({ string, fret: midi - open[string], midi, degree, name: spell(root, degree) });
  }
  return notes;
}

// Slot the blue note between its neighbours, on whichever string keeps the hand in position.
function addBlue(notes, scale, root) {
  const [lo, blue, hi] = scale.blue;
  const frets = notes.map((n) => n.fret), min = Math.min(...frets), max = Math.max(...frets);
  const outside = (f) => Math.max(0, min - f, f - max);
  const out = [];
  notes.forEach((note, i) => {
    out.push(note);
    const next = notes[i + 1];
    if (note.degree !== lo || next?.degree !== hi) return;
    const a = { string: note.string, fret: note.fret + 1 };
    const b = { string: next.string, fret: next.fret - 1 };
    const spot = b.fret >= 0 && outside(b.fret) < outside(a.fret) ? b : a;
    out.push({ ...spot, midi: note.midi + 1, degree: blue, name: spell(root, blue), blue: true });
  });
  return out;
}

export const shapeCount = (scaleId) => SCALES[scaleId].degrees.length;

/** Notes of one shape, low to high. Shape 1 starts on the root on the low string. */
export function buildShape(scaleId, keyPc, shape) {
  const scale = SCALES[scaleId], n = scale.degrees.length;
  const root = keyName(keyPc, scale.minor);
  const idx = mod(shape - 1, n);
  let start = 40 + mod(keyPc + semitone(scale.degrees[idx]) - 40, 12);
  let notes = layOut(start, idx, scale, root);
  if (notes.some((x) => x.fret < 0)) notes = layOut(start += 12, idx, scale, root);
  return scale.blue ? addBlue(notes, scale, root) : notes;
}

/** The next shape up the neck from `shape`, kept physically adjacent rather than wrapping down. */
export function buildNextShape(scaleId, keyPc, shape) {
  const here = buildShape(scaleId, keyPc, shape);
  let next = buildShape(scaleId, keyPc, shape + 1);
  while (next[0].midi <= here[0].midi) next = next.map((x) => ({ ...x, fret: x.fret + 12, midi: x.midi + 12 }));
  while (next[0].midi - here[0].midi > 12) next = next.map((x) => ({ ...x, fret: x.fret - 12, midi: x.midi - 12 }));
  return next;
}

/** A looping run of notes for an exercise, plus every note to draw on the neck. */
export function buildExercise({ scale, key, shape, pattern }) {
  const notes = buildShape(scale, key, shape);
  const last = notes.length - 1;
  if (pattern === 'connect') {
    const next = buildNextShape(scale, key, shape);
    return { seq: [...notes, ...next.slice(1).reverse()], shown: [...notes, ...next] };
  }
  const idx = [];
  if (pattern === 'updown') {
    for (let i = 0; i <= last; i++) idx.push(i);
    for (let i = last - 1; i > 0; i--) idx.push(i);
  } else {
    const cell = { threes: [0, 1, 2], fours: [0, 1, 2, 3], skips: [0, 2] }[pattern];
    const reach = Math.max(...cell);
    for (let i = 0; i + reach <= last; i++) cell.forEach((c) => idx.push(i + c));
    for (let i = last; i - reach >= 0; i--) cell.forEach((c) => idx.push(i - c));
  }
  return { seq: idx.map((i) => notes[i]), shown: notes };
}

export const PROGRESSIONS = {
  rock: { name: 'I – IV – V – IV', minor: false, bars: ['1', '4', '5', '4'] },
  pop: { name: 'I – V – vi – IV', minor: false, bars: ['1', '5', '6', '4'] },
  fifties: { name: 'I – vi – IV – V', minor: false, bars: ['1', '6', '4', '5'] },
  minorPop: { name: 'i – ♭VI – ♭III – ♭VII', minor: true, bars: ['1', '♭6', '♭3', '♭7'] },
  epic: { name: 'i – ♭VI – ♭VII – i', minor: true, bars: ['1', '♭6', '♭7', '1'] },
  metal: { name: 'i – ♭VII – ♭VI – ♭VII', minor: true, bars: ['1', '♭7', '♭6', '♭7'] },
  andalusian: { name: 'i – ♭VII – ♭VI – V', minor: true, bars: ['1', '♭7', '♭6', '5'] },
  chromatic: { name: 'Chromatic crawl: i – ♭II – i – ♭III', minor: true, bars: ['1', '♭2', '1', '♭3'] },
  blues: { name: '12-bar blues', minor: false, bars: ['1', '1', '1', '1', '4', '4', '1', '1', '5', '4', '1', '5'] },
};

// 16 steps to a bar. X = open strike, m = palm mute.
export const RHYTHMS = {
  whole: { name: 'Whole notes', steps: 'X...............' },
  quarters: { name: 'Quarter notes', steps: 'X...X...X...X...' },
  eighths: { name: 'Driving eighths', steps: 'X.X.X.X.X.X.X.X.' },
  muted: { name: 'Palm-muted eighths', steps: 'X.m.m.m.X.m.m.m.' },
  gallop: { name: 'Palm-muted gallop', steps: 'm.mmm.mmm.mmm.mm' },
  stabs: { name: 'Syncopated stabs', steps: 'X..X..X...X.X...' },
  sixteenths: { name: 'Muted sixteenths', steps: 'XmmmXmmmXmmmXmmm' },
};

function voicing(rootPc, string, tuning) {
  const open = TUNINGS[tuning].midi;
  const fret = mod(rootPc - open[string], 12);
  const flat = tuning === 'dropD' && string === 0;
  const frets = flat ? [fret, fret, fret] : [fret, fret + 2, fret + 2];
  return { string, fret, midi: open[string] + fret, notes: frets.map((f, i) => ({ string: string + i, fret: f, role: ['1', '5', '1'][i] })) };
}

/** Chords for a progression. rootOn: 'closest', '6' or '5'. */
export function buildProgression({ prog, key, rootOn, tuning }) {
  const p = PROGRESSIONS[prog], root = keyName(key, p.minor);
  let prev = null;
  return p.bars.map((degree) => {
    const pc = mod(key + semitone(degree), 12);
    const six = voicing(pc, 0, tuning), five = voicing(pc, 1, tuning);
    let v;
    if (rootOn === '6') v = six;
    else if (rootOn === '5') v = five;
    else if (!prev) v = six.fret <= five.fret ? six : five;
    else {
      const cost = (c) => Math.abs(c.fret - prev.fret) + (c.string === prev.string ? 0 : 0.5);
      v = cost(six) <= cost(five) ? six : five;
    }
    prev = v;
    return { ...v, degree, name: spell(root, degree) + '5' };
  });
}
