import * as T from './theory.js';
import { GROOVES } from './grooves.js';
import { Engine } from './engine.js';
import { SpeedPlan, clampBpm } from './speed.js';
import { Store, dayKey } from './store.js';
import { EXERCISES, ORDERS, exercisesFor, buildFingerExercise } from './fingers.js';
import { SONGS, TIMINGS, findTab, riffSlots, parseTab } from './songs.js';
import { drawNeck, drawTab, tabShift, drawDays, drawTempoLine } from './draw.js';

const $ = (id) => document.getElementById(id);
const store = new Store();
const DEFAULTS = {
  view: 'fingers', bpm: 90, groove: 'rock', drums: 0.8, guideScales: 0.35, guideChords: 0.5,
  countIn: true, markOne: false, autoHalf: true,
  scales: { key: 9, scale: 'minorPent', shape: 1, pattern: 'updown', rate: 2, labels: 'name' },
  chords: { key: 9, prog: 'metal', rhythm: 'eighths', change: 1, root: 'closest', tuning: 'standard' },
  fingers: { ex: 'chromatic', fret: 5, order: '1234', rate: 2, labels: 'finger' },
  songs: { song: 'sweetchild', part: 'lead', source: 'riff' },
  plan: { mode: 'manual', start: 80, target: 120, inc: 5, back: 3, bars: 4 },
};
const BASS_DEFAULTS = {
  bpm: 60, groove: 'rock', guideScales: 0.5, guideChords: 0.5,
  scales: { key: 9, scale: 'minorPent', shape: 1, pattern: 'updown', rate: 2, labels: 'name' },
  chords: { key: 9, prog: 'rock', rhythm: 'quarters', change: 1, root: 'closest', tuning: 'bass' },
  fingers: { ex: 'alternate', fret: 5, order: '1234', rate: 2, labels: 'finger' },
  songs: { song: 'sweetchild', part: 'bass', source: 'riff' },
  plan: { mode: 'manual', start: 60, target: 90, inc: 3, back: 2, bars: 4 },
};
function withDefaults(defaults, saved = {}) {
  const out = { ...defaults, ...saved };
  for (const k of ['fingers', 'scales', 'chords', 'songs', 'plan']) out[k] = { ...defaults[k], ...saved[k] };
  return out;
}
// S holds shared settings and the guitar's own; S.bass holds the bass's own. P is whichever is in use.
const S = withDefaults({ instrument: 'guitar', ...DEFAULTS }, store.data.settings);
S.bass = withDefaults(BASS_DEFAULTS, S.bass);
const isBass = () => S.instrument === 'bass';
let P = isBass() ? S.bass : S;
const tuning = () => (isBass() ? 'bass' : 'standard');

const plan = new SpeedPlan(P.plan);
const engine = new Engine({ barStart, beatNotes, stopped });
Object.assign(engine, { bpm: P.bpm, groove: P.groove, countIn: S.countIn, markOne: S.markOne, autoHalf: S.autoHalf });

let gen = 0;            // bumped whenever the exercise changes, so stale screen events are ignored
let ex = null;          // current exercise: { id, label, slots + rate | chords, ... }
let noteIdx = 0, chordFrom = 0;
let played = null;      // { id, label } once the current exercise has actually been heard
let lastNote = null, lastLog = null, practiceFrom = 0, selectedEx = null, shownStep = null;

/* ---------- exercise ---------- */

const RATE_NAMES = { 1: 'quarters', 2: 'eighths', 3: 'triplets', 4: 'sixteenths', 6: 'sextuplets' };

function build() {
  gen++; noteIdx = 0; lastNote = null; played = null;
  chordFrom = engine.playing && engine.beat > 0 ? engine.beat - (engine.beat % 4) : 0;
  plan.reset();
  ({ fingers: buildFingers, scales: buildScale, chords: buildChords, songs: buildSong })[S.view]();
  $('title').textContent = ex.title;
  $('note').textContent = ex.note ?? ''; $('note').hidden = !ex.note;
  for (const v of ['fingers', 'scales', 'chords', 'songs']) $(`setup-${v}`).hidden = S.view !== v;
  if (isBass()) { ex.id = `bass|${ex.id}`; ex.label = `Bass: ${ex.label}`; }
  $('tab').hidden = !ex.slots; $('chordlane').hidden = !ex.chords; $('chordlane').classList.toggle('simple', Boolean(ex.slots));
  $('guide-label').textContent = S.view !== 'chords' ? 'Guide notes' : isBass() ? 'Bass line' : 'Root notes';
  $('v-guide').value = guideVolume();
  engine.setVolume('guide', guideVolume());
  showBest(); showVerdict();
}

/** Show a run of notes on the neck and as tab. gap is the width of one step on the page. */
function showRun(shown, label, gap, barEvery, tune = tuning()) {
  $('neck').innerHTML = drawNeck(shown, { tuning: tune, compact: narrow.matches, label, describe: `Fretboard showing ${ex.title}` });
  $('tab').innerHTML = drawTab(ex.slots, gap, barEvery, T.TUNINGS[tune].midi.length);
  $('tab').classList.toggle('four', T.TUNINGS[tune].midi.length === 4);
  $('tab').setAttribute('aria-label', `Tab for ${ex.title}`);
  ex.gap = gap; ex.relabel = label === 'finger';
  moveTab(0);
}

function buildFingers() {
  const c = P.fingers, e = EXERCISES[c.ex], seq = buildFingerExercise(c, tuning());
  $('f-order-field').hidden = !e.order;
  const order = e.order ? `, fingers ${c.order.split('').join('-')}` : '';
  ex = {
    id: `finger|${c.ex}|${e.order ? c.order : ''}|${c.rate}`,
    label: `${e.name}${order}, ${RATE_NAMES[c.rate]}`,
    title: `${e.name.replace(' 1-2-3-4', '')}${order}, from fret ${c.fret}`, note: e.tip, slots: seq.map((n) => [n]), rate: c.rate,
  };
  showRun(seq, c.labels, 38);
}

const tabId = () => `${P.songs.song}|${P.songs.part}`;
function buildSong() {
  const c = P.songs, song = SONGS[c.song], part = song[c.part], mine = store.data.tabs[tabId()];
  let slots;
  if (c.source === 'mine') try { slots = parseTab(mine.text, mine.timing, tuning()); } catch { c.source = 'riff'; }
  slots ??= riffSlots(part.bars, tuning());
  const own = c.source === 'mine', partName = c.part, info = (isBass() && song.bassInfo) || song.info;
  ex = {
    id: `song|${c.song}|${c.part}|${c.source}`,
    label: `${song.title}, ${partName}, ${own ? 'my tab' : 'practice riff'}`,
    title: `${song.title}: ${partName} ${own ? 'tab' : 'practice riff'}`,
    note: `${song.artist}, about ${song.bpm} BPM. ${info} ${own ? 'Playing the tab you saved.' : `This riff is an original exercise for ${part.skill}, not the song itself.`}`,
    slots, rate: 4,
  };
  document.querySelectorAll('#g-part button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.part === c.part));
  document.querySelectorAll('#g-source button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.source === c.source));
  $('g-edit').textContent = mine ? 'Edit my tab' : 'Add my tab';
  $('g-climb').textContent = `Climb to ${song.bpm} BPM`;
  $('g-find').href = findTab(song);
  showRun(slots.flat(), '', 26, 16);
}

function buildScale() {
  const c = P.scales, scale = T.SCALES[c.scale], key = T.keyName(c.key, scale.minor);
  c.shape = Math.min(c.shape, T.shapeCount(c.scale));
  $('s-key').innerHTML = options((scale.minor ? T.MINOR_KEYS : T.MAJOR_KEYS).map((n, i) => [i, n]), c.key);
  $('s-shape').innerHTML = Array.from({ length: T.shapeCount(c.scale) }, (_, i) =>
    `<button data-shape="${i + 1}" aria-pressed="${i + 1 === c.shape}" aria-label="Shape ${i + 1}">${i + 1}</button>`).join('');
  const { seq, shown } = T.buildExercise(c, tuning());
  const name = scale.name.toLowerCase();
  const pattern = T.PATTERNS[c.pattern].toLowerCase();
  ex = {
    id: `scale|${c.scale}|${c.shape}|${c.pattern}|${c.rate}`,
    label: `${scale.name}, shape ${c.shape}, ${pattern}, ${RATE_NAMES[c.rate]}`,
    title: `${key} ${name}, shape ${c.shape}`, slots: seq.map((n) => [n]), rate: c.rate,
  };
  showRun(shown, c.labels, 38);
}

function buildChords() {
  const c = P.chords, prog = T.PROGRESSIONS[c.prog], key = T.keyName(c.key, prog.minor);
  $('c-key').innerHTML = options((prog.minor ? T.MINOR_KEYS : T.MAJOR_KEYS).map((n, i) => [i, n]), c.key);
  if (isBass()) return buildBassLine(c, prog, key);
  const chords = T.buildProgression({ prog: c.prog, key: c.key, rootOn: c.root, tuning: c.tuning });
  const rhythm = T.RHYTHMS[c.rhythm], every = { 2: '2 bars', 1: 'bar', 0.5: 'half bar' }[c.change];
  ex = {
    id: `chord|${c.prog}|${c.rhythm}|${c.change}|${c.root}|${c.tuning}`,
    label: `${prog.name}, ${rhythm.name.toLowerCase()}, change every ${every}${{ closest: '', 6: ', 6th-string roots', 5: ', 5th-string roots' }[c.root]}${c.tuning === 'dropD' ? ', drop D' : ''}`,
    title: `${key} ${prog.minor ? 'minor' : 'major'}: ${prog.name}`, chords, steps: rhythm.steps,
  };
  $('neck').innerHTML = drawNeck(chords.flatMap((ch) => ch.notes.map((n) => ({ ...n, finger: n.role }))),
    { compact: narrow.matches, tuning: c.tuning, label: 'finger', describe: `Fretboard showing power chords for ${ex.title}` });
  $('bars').innerHTML = chords.map((ch) => `<li>${ch.name}<small>${ch.degree}</small></li>`).join('');
  $('bars').classList.toggle('long', chords.length > 4);
  $('rhythm').innerHTML = [...rhythm.steps].map((s, i) => s === '.' ? '<i></i>'
    : `<i class="hit">${i % 2 ? '↑' : '↓'}<small>${s === 'm' ? 'mute' : 'open'}</small></i>`).join('');
  $('rhythm').setAttribute('aria-label', `One bar of ${rhythm.name.toLowerCase()}`);
  showChord(0);
}

function buildBassLine(c, prog, key) {
  const line = T.BASS_LINES[c.rhythm], every = { 2: '2 bars', 1: 'bar', 0.5: 'half bar' }[c.change];
  const { slots, chords } = T.buildBassLine({ prog: c.prog, key: c.key, line: c.rhythm, change: c.change, rootOn: c.root, tuning: c.tuning });
  ex = {
    id: `line|${c.prog}|${c.rhythm}|${c.change}|${c.root}|${c.tuning}`,
    label: `${prog.name}, ${line.name.toLowerCase()}, change every ${every}${{ closest: '', 6: ', E-string roots', 5: ', A-string roots' }[c.root]}${c.tuning === 'bassDropD' ? ', drop D' : ''}`,
    title: `${key} ${prog.minor ? 'minor' : 'major'}: ${prog.name}`, note: line.tip, slots, chords, rate: 4,
  };
  $('bars').innerHTML = chords.map((ch) => `<li>${ch.name}<small>${ch.degree}</small></li>`).join('');
  $('bars').classList.toggle('long', chords.length > 4);
  showRun(slots.flat(), 'role', 26, 16, c.tuning);
  lightBar(0);
}
const lightBar = (i) => [...$('bars').children].forEach((li, k) => li.classList.toggle('on', k === i));

/* ---------- engine hooks (run slightly ahead of what is heard) ---------- */

function barStart(bar) {
  const bpm = bar > 0 ? plan.barEnded(engine.bpm) : engine.bpm;
  return { bpm, fill: plan.auto && plan.lastBarBeforeChange(bpm) };
}

function beatNotes(beat) {
  if (ex.slots) {
    const { slots, rate } = ex, len = slots.length;
    return Array.from({ length: rate }, (_, i) => {
      const idx = noteIdx++ % len;
      let ring = 1;
      while (ring < 16 && !slots[(idx + ring) % len].length) ring++;
      return { gen, at: i / rate, dur: 1 / rate, ring: ring / rate, idx, pitches: slots[idx].map((n) => n.midi), straight: rate % 3 === 0 };
    });
  }
  const chord = Math.floor((beat - chordFrom) / (4 * P.chords.change)) % ex.chords.length;
  return [0, 1, 2, 3].map((i) => {
    const step = (beat % 4) * 4 + i, mark = ex.steps[step];
    if (mark === '.') return { gen, at: i / 4, dur: 0.25, step, chord };
    let end = step + 1;
    while (end < 16 && ex.steps[end] === '.') end++;
    return { gen, at: i / 4, dur: (end - step) / 4, step, chord, midi: ex.chords[chord].midi, muted: mark === 'm', level: mark === 'm' ? 0.7 : 1 };
  });
}

function stopped() {
  commitPractice();
  releaseWake();
  P.bpm = engine.bpm; persist();
  setLights(-1); showPlay(); showTempo();
  document.querySelectorAll('.on').forEach((n) => n.classList.remove('on'));
  if (ex.slots) { lastNote = null; moveTab(0); if (ex.chords) lightBar(0); } else showChord(0);
  showVerdict(); showPlanStatus();
}

/* ---------- screen that follows the music ---------- */

function frame() {
  if (!engine.playing) return;
  for (const e of engine.due()) {
    if (e.type === 'count') { setLights(e.n - 1, true); say('Get ready…'); }
    else if (e.type === 'beat') {
      setLights(e.beat);
      if (e.beat === 0) { showTempo(); showPlanStatus(); if (performance.now() - practiceFrom > 15000) commitPractice(); }
    } else if (e.gen === gen) {
      if (!played) { played = { id: ex.id, label: ex.label }; showVerdict(); }
      if (e.idx != null) { lastNote = e; if (ex.slots[e.idx].length) lightNotes(ex.slots[e.idx]); if (ex.chords) lightBar(Math.floor(e.idx / (16 * P.chords.change))); }
      else { if (e.chord !== shownStep?.chord) showChord(e.chord); lightStep(e.step); shownStep = e; }
    }
  }
  if (lastNote) {
    const smooth = !reduceMotion.matches ? Math.min(1, (engine.heardTime() - lastNote.time) / lastNote.length) : 0;
    moveTab(lastNote.idx + smooth);
  }
  requestAnimationFrame(frame);
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 560px)');

function moveTab(pos) {
  const svg = $('tab').firstElementChild;
  if (svg) svg.style.transform = `translate3d(${tabShift(pos, narrow.matches ? 80 : 160, ex.gap)}px,0,0)`;
}
narrow.addEventListener('change', () => { if (S.view !== 'progress') build(); });
let litDots = [];
function lightNotes(notes) {
  for (const d of litDots) d.classList.remove('on');
  litDots = notes.map((n) => {
    const dot = $('neck').querySelector(`[data-at="${n.string}-${n.fret}"]`);
    dot.classList.add('on');
    if (ex.relabel) dot.querySelector('text').textContent = n.finger; // shifting exercises reuse a fret with another finger
    return dot;
  });
}
function lightStep(step) {
  $('rhythm').querySelector('.on')?.classList.remove('on');
  $('rhythm').children[step].classList.add('on');
}
function showChord(i) {
  const { chords } = ex, now = chords[i], next = chords[(i + 1) % chords.length];
  shownStep = { chord: i };
  $('now').textContent = now.name;
  $('next').textContent = `Next: ${next.name}`;
  lightBar(i);
  const at = (c) => new Set(c.notes.map((n) => `${n.string}-${n.fret}`)), a = at(now), b = at(next);
  $('neck').querySelectorAll('.dot').forEach((d) => {
    const on = a.has(d.dataset.at), soon = !on && b.has(d.dataset.at);
    d.style.display = on || soon ? '' : 'none';
    d.classList.toggle('upcoming', soon);
    d.classList.toggle('root', on && now.notes.some((n) => n.role === '1' && `${n.string}-${n.fret}` === d.dataset.at));
  });
}
function setLights(n, count = false) {
  [...$('lights').children].forEach((l, i) => { l.classList.toggle('on', i === n); l.classList.toggle('count', count && i === n); });
}

/* ---------- controls ---------- */

const options = (pairs, current) => pairs.map(([v, n]) => `<option value="${v}"${String(v) === String(current) ? ' selected' : ''}>${n}</option>`).join('');
const named = (obj) => Object.entries(obj).map(([k, v]) => [k, v.name ?? v]);
const guideVolume = () => (S.view === 'chords' ? P.guideChords : P.guideScales);
const say = (text) => { if ($('status').textContent !== text) $('status').textContent = text; $('undo').hidden = true; noticeUntil = 0; };
let noticeUntil = 0;
function notice(text, undo = false) { say(text); $('undo').hidden = !undo; noticeUntil = performance.now() + 6000; }
function persist() { if (!store.saveSettings(S)) notice('This browser is blocking storage, so nothing will be remembered.'); }

function showPlay() { $('play').textContent = engine.playing ? 'Stop' : 'Play'; $('play').setAttribute('aria-pressed', engine.playing); }
function showTempo() { $('bpm').value = engine.bpm; $('bpm-slider').value = engine.bpm; }
function showVerdict() { $('nailed').disabled = $('toofast').disabled = !played; }

function showBest() {
  const best = store.best(ex.id);
  $('best').textContent = best ? `Best clean tempo: ${best} BPM` : 'No clean tempo saved yet';
  const from = clampBpm(best * 0.9);
  $('resume').hidden = !best || from === engine.bpm;
  $('resume').textContent = `Start at ${from}`;
}

function showPlan() {
  const { mode } = P.plan;
  $('mode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('plan-manual').hidden = mode !== 'manual'; $('plan-auto').hidden = mode === 'manual';
  $('back-field').hidden = mode !== 'stepback';
  for (const k of ['start', 'target', 'inc', 'back', 'bars']) $(`p-${k}`).value = P.plan[k];
  showPlanStatus();
}

function showPlanStatus() {
  if (performance.now() < noticeUntil) return;
  if (!plan.auto) return say('');
  if (P.plan.start >= P.plan.target) return say('Set the target above the start tempo.');
  if (!engine.playing) return say(`Goes from ${P.plan.start} to ${P.plan.target} BPM.`);
  const next = plan.next(engine.bpm), left = plan.barsLeft();
  say(next === engine.bpm ? `Target reached. Holding at ${engine.bpm} BPM.` : `${next} BPM in ${left} ${left === 1 ? 'bar' : 'bars'}`);
}

function setBpm(n) {
  engine.bpm = P.bpm = clampBpm(n);
  plan.reset();
  if (plan.auto && !engine.playing) { P.plan.start = engine.bpm; showPlan(); }
  showTempo(); showBest(); showPlanStatus(); persist();
}

async function toggle() {
  if (engine.playing) return engine.stop();
  plan.reset();
  if (plan.auto) engine.bpm = P.plan.start;
  showTempo();
  noteIdx = 0; chordFrom = 0; lastNote = null; noticeUntil = 0;
  $('play').textContent = 'Loading';
  try {
    await engine.start();
  } catch {
    showPlay();
    return notice('The drums could not load. Check the connection and press Play again.');
  }
  showPlay();
  if (!engine.playing) return;
  practiceFrom = performance.now();
  keepAwake(); showPlanStatus();
  requestAnimationFrame(frame);
}

function commitPractice() {
  if (!practiceFrom) return;
  const now = performance.now();
  store.addPractice((now - practiceFrom) / 1000);
  practiceFrom = engine.playing ? now : 0;
}

function verdict(result) {
  if (!played) return;
  const bpm = engine.bpm, before = store.best(played.id);
  const ok = store.log(played.id, played.label, bpm, result);
  lastLog = store.data.logs.at(-1).uid;
  if (result === 'fast') {
    engine.bpm = P.bpm = clampBpm(bpm - 5);
    plan.reset(); showTempo();
  }
  showBest();
  if (!ok) return notice('This browser is blocking storage, so that was not saved.');
  notice(result === 'fast' ? `Dropped to ${engine.bpm} BPM.` : bpm > before ? `Saved ${bpm} BPM. That’s your best on this one.` : `Saved ${bpm} BPM.`, true);
}

const taps = [];
function tap() {
  const now = performance.now();
  if (taps.length && now - taps.at(-1) > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 5) taps.shift();
  if (taps.length > 1) setBpm(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1)));
}

let wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); if (!engine.playing) releaseWake(); } catch { /* not allowed right now */ } }
function releaseWake() { wake?.release(); wake = null; }

/** Point every control at the current instrument's settings. */
function syncControls() {
  const bass = isBass(), lines = bass ? T.BASS_LINES : T.RHYTHMS;
  document.querySelectorAll('[data-instrument]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.instrument === S.instrument));
  document.querySelector('[data-view=chords]').textContent = bass ? 'Bass lines' : 'Power chords';
  $('s-scale').innerHTML = options(named(T.SCALES), P.scales.scale);
  $('s-pattern').innerHTML = options(named(T.PATTERNS), P.scales.pattern);
  $('s-rate').value = P.scales.rate; $('s-labels').value = P.scales.labels;
  $('c-prog').innerHTML = options(named(T.PROGRESSIONS), P.chords.prog);
  $('c-rhythm').innerHTML = options(named(lines), P.chords.rhythm);
  $('c-rhythm-label').textContent = bass ? 'Line' : 'Rhythm';
  $('c-tuning').innerHTML = options(named(T.TUNINGS).filter(([k]) => k.startsWith('bass') === bass), P.chords.tuning);
  $('c-root').innerHTML = options([['closest', 'Closest string'], ['6', bass ? 'E string' : '6th string'], ['5', bass ? 'A string' : '5th string']], P.chords.root);
  $('c-change').value = P.chords.change;
  const list = exercisesFor(S.instrument);
  $('f-ex').innerHTML = [...new Set(list.map(([, e]) => e.group))].map((g) =>
    `<optgroup label="${g}">${options(list.filter(([, e]) => e.group === g).map(([k, e]) => [k, e.name]), P.fingers.ex)}</optgroup>`).join('');
  $('f-fret').value = P.fingers.fret; $('f-order').value = P.fingers.order;
  $('f-rate').value = P.fingers.rate; $('f-labels').value = P.fingers.labels;
  $('g-song').value = P.songs.song; $('g-part-field').hidden = bass;
  $('groove').value = P.groove;
}

function setInstrument(name) {
  if (name === S.instrument) return;
  if (engine.playing) engine.stop();
  S.instrument = name;
  P = isBass() ? S.bass : S;
  plan.settings = P.plan; plan.reset();
  Object.assign(engine, { bpm: P.bpm, groove: P.groove, voice: name });
  noticeUntil = 0;
  syncControls(); showTempo(); showPlan(); showView(S.view);
}

function showView(view) {
  if (view !== S.view && engine.playing) engine.stop();
  S.view = view; persist();
  document.querySelectorAll('[data-view]').forEach((b) => b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const nav = document.querySelector('.tabs'), here = nav.querySelector('[aria-current]');
  nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2; // on phones the row scrolls
  const progress = view === 'progress';
  $('instrument').hidden = progress; // progress covers both
  const blue = isBass() && !progress;
  document.documentElement.classList.toggle('bass', blue);
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { // the browser's own bar
    m.content = m.media.includes('dark') ? (blue ? '#0e1a2b' : '#0f1f19') : (blue ? '#a9c8e6' : '#b4d6c3');
  });
  $('progress').hidden = !progress; $('practice').hidden = $('deck').hidden = progress;
  if (progress) showProgress(); else build();
}

/* ---------- progress page ---------- */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function duration(secs) {
  const m = Math.round(secs / 60);
  return secs > 0 && m === 0 ? 'Under 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function showProgress() {
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() - 13 + i);
    return { date, secs: store.data.practice[dayKey(date)] ?? 0 };
  });
  const list = store.exercises();
  const week = days.slice(-7).reduce((s, d) => s + d.secs, 0);
  $('tiles').innerHTML = [[duration(days[13].secs), 'Practised today'], [duration(week), 'Last 7 days'], [list.length, 'Exercises with a clean tempo']]
    .map(([v, n]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('');
  drawDays($('chart-days'), days);

  const chosen = list.find((e) => e.ex === selectedEx) ?? list[0];
  $('line-title').textContent = chosen ? `Clean tempo (BPM): ${chosen.label}` : 'Clean tempo';
  drawTempoLine($('chart-line'), chosen?.logs ?? []);
  $('line-details').hidden = !chosen;
  $('line-table').innerHTML = chosen ? `<table><tr><th>Date</th><th class="n">Clean BPM</th></tr>${[...chosen.logs].reverse()
    .map((l) => `<tr><td>${when(l.at)}</td><td class="n">${l.bpm}</td></tr>`).join('')}</table>` : '';
  $('ex-table').innerHTML = list.length ? `<table><tr><th>Exercise</th><th class="n">First</th><th class="n">Best</th><th>Last saved</th></tr>${list
    .map((e) => `<tr><td><button class="link" data-ex="${esc(e.ex)}" aria-pressed="${e === chosen}">${esc(e.label)}</button></td><td class="n">${e.first}</td><td class="n">${e.best}</td><td>${when(e.last)}</td></tr>`).join('')}</table>`
    : '<p class="empty">Exercises you’ve nailed will be listed here.</p>';
}

/* ---------- wiring ---------- */

$('groove').innerHTML = options(named(GROOVES));
$('f-fret').innerHTML = options(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1]));
$('f-order').innerHTML = options(ORDERS.map((o) => [o, o.split('').join('-')]));
$('g-song').innerHTML = options(Object.entries(SONGS).map(([k, s]) => [k, s.title]));
$('tab-timing').innerHTML = options(Object.entries(TIMINGS));
engine.voice = S.instrument;
syncControls();
document.querySelectorAll('[data-instrument]').forEach((b) => b.addEventListener('click', () => setInstrument(b.dataset.instrument)));
$('v-drums').value = S.drums; engine.setVolume('drums', S.drums);
$('countin').checked = S.countIn; $('markone').checked = S.markOne; $('autohalf').checked = S.autoHalf;

const bindSelect = (id, group, key, cast = String) => $(id).addEventListener('change', (e) => { P[group][key] = cast(e.target.value); persist(); build(); });
bindSelect('s-key', 'scales', 'key', Number); bindSelect('s-scale', 'scales', 'scale'); bindSelect('s-pattern', 'scales', 'pattern');
bindSelect('s-rate', 'scales', 'rate', Number); bindSelect('s-labels', 'scales', 'labels');
bindSelect('c-key', 'chords', 'key', Number); bindSelect('c-prog', 'chords', 'prog'); bindSelect('c-rhythm', 'chords', 'rhythm');
bindSelect('c-change', 'chords', 'change', Number); bindSelect('c-root', 'chords', 'root'); bindSelect('c-tuning', 'chords', 'tuning');

bindSelect('f-ex', 'fingers', 'ex'); bindSelect('f-fret', 'fingers', 'fret', Number); bindSelect('f-order', 'fingers', 'order');
bindSelect('f-rate', 'fingers', 'rate', Number); bindSelect('f-labels', 'fingers', 'labels');

bindSelect('g-song', 'songs', 'song');
$('g-part').addEventListener('click', (e) => { if (e.target.dataset.part) { P.songs.part = e.target.dataset.part; persist(); build(); } });
$('g-source').addEventListener('click', (e) => {
  const { source } = e.target.dataset;
  if (!source) return;
  if (source === 'mine' && !store.data.tabs[tabId()]) return editTab();
  P.songs.source = source; persist(); build();
});
$('g-climb').addEventListener('click', () => {
  const { bpm } = SONGS[P.songs.song];
  if (engine.playing) engine.stop();
  Object.assign(P.plan, { mode: 'climb', start: clampBpm(bpm * (isBass() ? 0.5 : 0.6)), target: bpm });
  setBpm(P.plan.start); showPlan();
});
function editTab() {
  if (engine.playing) engine.stop();
  const saved = store.data.tabs[tabId()];
  $('tab-title').textContent = `${SONGS[P.songs.song].title}, ${P.songs.part}`;
  const names = isBass() ? 'GDAE' : 'eBGDAE';
  $('tab-help').textContent = `Paste text tab with ${isBass() ? 'four lines per row, G' : 'six lines per row, high E'} on top. It’s saved in this browser only and never uploaded.`;
  $('tab-text').placeholder = [...names].map((n) => `${n}|----------------|`).join('\n');
  $('tab-text').value = saved?.text ?? ''; $('tab-timing').value = saved?.timing ?? 'spacing';
  $('tab-delete').hidden = !saved; $('tab-error').textContent = '';
  $('tab-dialog').showModal();
}
$('g-edit').addEventListener('click', editTab);
$('tab-dialog').querySelector('form').addEventListener('submit', (e) => {
  const action = e.submitter?.value ?? 'save';
  if (action === 'cancel') return;
  if (action === 'save') {
    const tab = { text: $('tab-text').value, timing: $('tab-timing').value };
    try { parseTab(tab.text, tab.timing, tuning()); } catch (err) { e.preventDefault(); $('tab-error').textContent = err.message; return; }
    if (!store.setTab(tabId(), tab)) notice('This browser is blocking storage, so the tab won’t be remembered.');
    P.songs.source = 'mine';
  } else { store.setTab(tabId(), null); P.songs.source = 'riff'; }
  persist(); build();
});

function setShape(n) {
  if (n > T.shapeCount(P.scales.scale)) return;
  P.scales.shape = n; persist(); build();
}
$('s-shape').addEventListener('click', (e) => {
  const n = Number(e.target.dataset.shape);
  if (n) { setShape(n); $('s-shape').children[n - 1].focus({ preventScroll: true }); }
});
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
$('play').addEventListener('click', toggle);
document.querySelectorAll('[data-nudge]').forEach((b) => b.addEventListener('click', () => setBpm(engine.bpm + Number(b.dataset.nudge))));
$('bpm-slider').addEventListener('input', (e) => setBpm(Number(e.target.value)));
$('tap').addEventListener('click', tap);
$('nailed').addEventListener('click', () => verdict('clean'));
$('toofast').addEventListener('click', () => verdict('fast'));
$('undo').addEventListener('click', () => { store.remove(lastLog); showBest(); notice('Removed that result.'); });
$('resume').addEventListener('click', () => {
  const best = store.best(ex.id), from = clampBpm(best * 0.9);
  if (plan.auto) { P.plan.start = from; P.plan.target = Math.max(P.plan.target, clampBpm(best + 10)); }
  setBpm(from); showPlan();
});
$('mode').addEventListener('click', (e) => {
  if (!e.target.dataset.mode) return;
  P.plan.mode = e.target.dataset.mode; plan.reset(); noticeUntil = 0;
  if (plan.auto && !engine.playing) { engine.bpm = P.bpm = P.plan.start; showTempo(); showBest(); }
  showPlan(); persist();
});
for (const k of ['start', 'target', 'inc', 'back', 'bars']) $(`p-${k}`).addEventListener('change', (e) => {
  const { min, max } = e.target, n = Math.round(Number(e.target.value));
  if (e.target.value !== '' && Number.isFinite(n)) P.plan[k] = Math.min(max, Math.max(min, n));
  plan.reset();
  if (k === 'start' && !engine.playing) { engine.bpm = P.bpm = P.plan.start; showTempo(); showBest(); }
  showPlan(); persist();
});
$('groove').addEventListener('change', (e) => { engine.groove = P.groove = e.target.value; persist(); });
$('v-drums').addEventListener('input', (e) => { S.drums = Number(e.target.value); engine.setVolume('drums', S.drums); persist(); });
$('v-guide').addEventListener('input', (e) => {
  P[S.view === 'chords' ? 'guideChords' : 'guideScales'] = Number(e.target.value);
  engine.setVolume('guide', guideVolume()); persist();
});
for (const [id, k] of [['countin', 'countIn'], ['markone', 'markOne'], ['autohalf', 'autoHalf']])
  $(id).addEventListener('change', (e) => { engine[k] = S[k] = e.target.checked; persist(); });

$('ex-table').addEventListener('click', (e) => { if (e.target.dataset.ex) { selectedEx = e.target.dataset.ex; showProgress(); } });
$('export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' }));
  a.download = `yoyojams-${dayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const n = store.importJson(await file.text());
    showProgress();
    $('backup-msg').textContent = n ? `Imported ${n} ${n === 1 ? 'result' : 'results'}.` : 'Nothing new in that file.';
  } catch (err) { $('backup-msg').textContent = err.message; }
});

// After a mouse or touch press, give the keyboard shortcuts back their keys.
document.addEventListener('click', (e) => { if (e.detail > 0) e.target.closest?.('button')?.blur(); });
document.addEventListener('change', (e) => { if (e.target.matches('select, [type=checkbox], [type=range]')) e.target.blur(); });
document.addEventListener('keydown', (e) => {
  if (S.view === 'progress' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, summary, textarea, a, dialog')) return;
  if (e.key === ' ' && e.target.closest('button')) return;
  const keys = {
    ' ': toggle, ArrowUp: () => setBpm(engine.bpm + (e.shiftKey ? 5 : 1)), ArrowDown: () => setBpm(engine.bpm - (e.shiftKey ? 5 : 1)),
    t: tap, n: () => verdict('clean'), f: () => verdict('fast'),
  };
  const act = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    ?? (S.view === 'scales' && /^[1-7]$/.test(e.key) ? () => setShape(Number(e.key)) : null);
  if (!act || (e.repeat && !e.key.startsWith('Arrow'))) return;
  e.preventDefault();
  act();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && engine.playing) keepAwake(); });
addEventListener('pagehide', commitPractice);
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (S.view === 'progress') showProgress(); else if (!engine.playing && ex.slots) moveTab(0); }, 120); });

$('play').title = 'Space'; $('nailed').title = 'N'; $('toofast').title = 'F'; $('tap').title = 'T';
showTempo(); showPlan(); showView(S.view);
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is optional */ });
