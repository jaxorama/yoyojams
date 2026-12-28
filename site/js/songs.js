// Songs: facts about each song, plus original practice riffs that train the same skills.
// The riffs are not transcriptions. Players can paste a tab they own; it stays on their device.
import { TUNINGS } from './theory.js';

const toNote = (string, fret, open) => ({ string, fret, midi: open[string] + fret });

// Riff shorthand: one token per eighth note. "6:0" is 6th string open, "+" joins a chord, "-" lets it ring.
const D = '4:0+3:2+2:3+1:2', A = '5:0+4:2+3:2+2:2', G = '6:3+5:2+4:0+3:0+2:0+1:3';
const five = (root, fret) => `${root}:${fret}+${root - 1}:${fret + 2}+${root - 2}:${fret + 2}`;
const strum = (c) => `${c} - ${c} ${c} - ${c} ${c} -`;
const drive = (c) => Array(8).fill(c).join(' ');
const roll = (a, b, c, d) => [a, b, c, d, c, b, c, b].join(' ');

export const SONGS = {
  sweetchild: { title: 'Sweet Child O’ Mine', artist: 'Guns N’ Roses', bpm: 125, info: 'Tuned down half a step (E♭ A♭ D♭ G♭ B♭ E♭), played with D-major shapes.',
    lead: { skill: 'one-note-per-string picking high on the neck', bars: [roll('4:12', '3:11', '2:10', '1:10'), roll('4:9', '3:7', '2:7', '1:7'), roll('4:5', '3:4', '2:3', '1:3'), roll('4:7', '3:6', '2:5', '1:5')] },
    rhythm: { skill: 'ringing open chords with a steady strum', bars: [strum(D), strum(A), strum(G), strum(A)] },
    bassInfo: 'Tuned down half a step (E♭ A♭ D♭ G♭), played with D-major shapes.',
    bass: { skill: 'steady roots with a fifth at the end of each bar', bars: ['3:5 - 3:5 3:5 - 3:5 2:7 -', '4:5 - 4:5 4:5 - 4:5 3:7 -', '4:3 - 4:3 4:3 - 4:3 3:5 -', '4:5 - 4:5 4:5 - 4:5 3:4 -'] } },
  sweetdreams: { title: 'Sweet Dreams', artist: 'Marilyn Manson version', bpm: 91, info: 'C minor. Published tabs disagree on the tuning, so follow the one you use.',
    lead: { skill: 'even, clean picking through minor arpeggios', bars: ['6:0 5:2 4:2 5:2 3:0 4:2 5:2 4:2', '5:3 4:2 3:0 4:2 2:1 3:0 4:2 3:0', '5:0 4:2 3:2 4:2 2:1 3:2 4:2 3:2', '5:2 4:1 3:2 4:1 2:0 3:2 4:1 3:2'] },
    rhythm: { skill: 'slow, heavy power chords held for full value', bars: [`${five(6, 0)} - - - ${five(6, 0)} - ${five(6, 3)} -`, `${five(5, 3)} - - - ${five(5, 3)} - ${five(5, 2)} -`, `${five(5, 0)} - - - ${five(5, 0)} - ${five(6, 3)} -`, `${five(5, 2)} - - - - - - -`] },
    bass: { skill: 'long, even notes held for full value', bars: ['4:0 - - - 4:0 - 4:3 -', '3:3 - - - 3:3 - 3:2 -', '3:0 - - - 3:0 - 4:3 -', '3:2 - - - 4:2 - - -'] } },
  daytripper: { title: 'Day Tripper', artist: 'The Beatles', bpm: 138, info: 'E major, standard tuning.',
    lead: { skill: 'single-note blues-rock lines across the low strings', bars: ['5:0 4:2 4:4 5:0 3:0 4:4 4:2 -', '5:0 4:2 4:4 3:0 3:2 3:0 4:4 4:2', '4:0 3:2 3:4 4:0 2:1 3:4 3:2 -', '5:0 4:2 4:4 5:0 5:3 5:4 5:0 -'] },
    rhythm: { skill: 'two-string boogie with a moving finger', bars: ['5:0+4:2 5:0+4:2 5:0+4:4 5:0+4:4 5:0+4:2 5:0+4:2 5:0+4:4 5:0+4:4', '4:0+3:2 4:0+3:2 4:0+3:4 4:0+3:4 4:0+3:2 4:0+3:2 4:0+3:4 4:0+3:4', '6:0+5:2 6:0+5:2 6:0+5:4 6:0+5:4 6:0+5:2 6:0+5:2 6:0+5:4 6:0+5:4', '5:0+4:2 5:0+4:2 5:0+4:4 5:0+4:4 5:0+4:2 - 6:0+5:2 -'] },
    bass: { skill: 'a root, fifth and sixth pattern moved between strings', bars: ['3:0 - 2:2 - 2:4 - 2:2 -', '2:0 - 1:2 - 1:4 - 1:2 -', '4:0 - 3:2 - 3:4 - 3:2 -', '3:0 - 2:2 - 3:0 - 4:4 -'] } },
  breaking: { title: 'Breaking the Law', artist: 'Judas Priest', bpm: 164, info: 'A minor, standard tuning.',
    lead: { skill: 'fast minor lines against a pedal note', bars: ['6:0 6:0 5:2 6:0 5:3 6:0 5:2 6:0', '6:0 6:0 6:3 6:0 6:2 6:0 6:3 5:0', '6:0 6:0 5:2 6:0 5:3 6:0 5:5 6:0', '5:5 5:3 5:2 5:3 5:2 5:0 6:3 6:2'] },
    rhythm: { skill: 'driving downstroke power chords', bars: [drive(five(6, 0)), drive(five(6, 3)), drive(five(5, 5)), `${drive(five(5, 3)).split(' ').slice(0, 6).join(' ')} ${five(5, 2)} -`] },
    bass: { skill: 'driving eighth-note roots', bars: [drive('4:0'), drive('4:3'), drive('3:5'), '3:3 3:3 3:3 3:3 3:3 3:3 3:2 -'] } },
};

export const findTab = (s) => `https://www.songsterr.com/?pattern=${encodeURIComponent(`${s.title} ${s.artist.replace(' version', '')}`.replace(/’/g, "'"))}`;

/** A riff is a list of sixteenth-note slots, each a list of notes starting there. */
export function riffSlots(bars, tuning = 'standard') {
  const open = TUNINGS[tuning].midi;
  return bars.flatMap((bar) => bar.split(' ').flatMap((tok) =>
    [tok === '-' ? [] : tok.split('+').map((n) => { const [s, f] = n.split(':').map(Number); return toNote(open.length - s, f, open); }), []]));
}

export const TIMINGS = { spacing: 'Follow the spacing in the tab', eighths: 'Even eighth notes', sixteenths: 'Even sixteenth notes' };
const MAX_SLOTS = 16 * 64;

/** Read ordinary text tab (highest string on top, one line per string) into slots. Throws with a plain message if it can't. */
export function parseTab(text, timing = 'spacing', tuning = 'standard') {
  const open = TUNINGS[tuning].midi, n = open.length, count = n === 4 ? 'four' : 'six';
  const lines = String(text).replace(/\r/g, '').split('\n').map((l) => {
    const m = l.match(/^\s*([A-Ga-g][#b♯♭]?)?\s*([|:‖]?[-–—|:\d\sa-zA-Z/\\~^().*<>=]*)$/);
    const dashes = (l.match(/[-–—]/g) ?? []).length;
    return m && dashes >= 3 && dashes >= l.trim().length * 0.3 ? m[2].replace(/[–—]/g, '-').replace(/^[|:‖]+/, '').replace(/[\s|:]*(x\s?\d+)?\s*$/i, '') : null;
  });
  const systems = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i] === null) { i++; continue; }
    let j = i;
    while (j < lines.length && lines[j] !== null) j++;
    if ((j - i) % n) throw new Error(`Found ${j - i} tab lines together near line ${i + 1}. Each row needs ${count}, one per string.`);
    for (let k = i; k < j; k += n) systems.push(lines.slice(k, k + n));
    i = j;
  }
  if (!systems.length) throw new Error(`No tab found. Paste ${count} lines of tab, with the ${n === 4 ? 'G' : 'high E'} string on top.`);

  const slots = [], hits = [];
  for (const sys of systems) {
    const width = Math.max(...sys.map((l) => l.length)), rows = sys.map((l) => l.padEnd(width, '-'));
    const cuts = [-1];
    for (let c = 0; c < width; c++) if (rows.filter((r) => r[c] === '|').length > n / 2) cuts.push(c);
    cuts.push(width);
    const multi = cuts.length > 2 || systems.length > 1 || width <= 24; // otherwise one long unbarred row
    for (let b = 0; b < cuts.length - 1; b++) {
      const seg = rows.map((r) => r.slice(cuts[b] + 1, cuts[b + 1])), w = seg[0].length;
      if (w < 2) continue;
      const cols = [];
      seg.forEach((r, i) => {
        for (const m of r.matchAll(/\d+/g)) {
          const parts = Number(m[0]) <= 24 ? [m[0]] : [...m[0]];
          parts.forEach((d, k) => cols.push({ col: m.index + k, end: m.index + k + d.length, n: toNote(n - 1 - i, Number(d), open) }));
        }
      });
      cols.sort((x, y) => x.col - y.col);
      const groups = [];
      for (const c of cols) {
        const g = groups.at(-1);
        // A chord can mix one- and two-digit frets, so count overlapping numbers as one strike.
        if (g && c.col < g.end && !g.notes.some((x) => x.string === c.n.string)) { g.notes.push(c.n); g.end = Math.max(g.end, c.end); }
        else groups.push({ col: c.col, end: c.end, notes: [c.n] });
      }
      hits.push(...groups.map((g) => g.notes));
      if (timing !== 'spacing') continue;
      const lead = Math.min(1, groups[0]?.col ?? 0);
      const size = multi ? Math.max(16, Math.ceil(groups.length / 16) * 16) : Math.max(16, Math.ceil(w / 16) * 16);
      const bar = Array.from({ length: size }, () => []), scale = multi ? size / (w - lead) : 1;
      let next = 0;
      groups.forEach((g, i) => {
        const at = Math.min(Math.max(next, Math.round((g.col - lead) * scale)), size - (groups.length - i));
        bar[at] = g.notes; next = at + 1;
      });
      slots.push(...bar);
    }
  }
  if (!hits.length) throw new Error('That tab has no fret numbers in it.');
  if (timing !== 'spacing') {
    const gap = timing === 'eighths' ? 2 : 1;
    for (const h of hits) { slots.push(h); if (gap === 2) slots.push([]); }
    while (slots.length % 16) slots.push([]);
  }
  if (slots.length > MAX_SLOTS) throw new Error('That tab is over 64 bars. Paste one section at a time.');
  return slots;
}
