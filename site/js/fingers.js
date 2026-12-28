// Finger exercises: generated runs of { string, fret, midi, finger }. No DOM, no audio.
import { TUNINGS, spell } from './theory.js';

const OPEN = TUNINGS.standard.midi;
const FLAT = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
const note = (string, fret, finger) => {
  const midi = OPEN[string] + fret;
  return { string, fret, finger, midi, name: spell('C', FLAT[midi % 12]) };
};
const STRINGS = [0, 1, 2, 3, 4, 5];
const flip = (order) => [...order].reverse();

/** All 24 orders of the four fretting fingers, 1234 first. */
export const ORDERS = (() => {
  const out = [];
  const go = (used, rest) => (rest.length ? rest.forEach((f, i) => go([...used, f], rest.filter((_, k) => k !== i))) : out.push(used.join('')));
  go([], [1, 2, 3, 4]);
  return out;
})();

export const EXERCISES = {
  chromatic: { name: 'Chromatic 1-2-3-4', group: 'Chromatic', order: true,
    tip: 'One finger per fret, up all six strings and back. Keep each finger down until the next note needs it moved.',
    make: (p, o) => [...STRINGS.flatMap((s) => o.map((f) => note(s, p + f - 1, f))), ...flip(STRINGS).flatMap((s) => flip(o).map((f) => note(s, p + f - 1, f)))] },
  scale: { name: 'Chromatic scale', group: 'Chromatic',
    tip: 'Every semitone in order. Slide the little finger up one fret for the fifth note on a string.',
    make: (p) => {
      const up = [];
      for (let s = 0; s < 6; s++) {
        const end = s < 5 ? OPEN[s + 1] + p : OPEN[5] + p + 4;
        for (let m = OPEN[s] + p; m < end; m++) up.push(note(s, m - OPEN[s], Math.min(4, m - OPEN[s] - p + 1)));
      }
      return [...up, ...flip(up).slice(1, -1)];
    } },
  climb: { name: 'One-string climb', group: 'Chromatic',
    tip: 'Four notes, then shift up a fret. Move the whole hand together and keep the thumb relaxed.',
    make: (p) => {
      const at = [0, 1, 2, 3, 4], f = [1, 2, 3, 4];
      return [...at.flatMap((d) => f.map((x) => note(4, p + d + x - 1, x))), ...flip(at).flatMap((d) => flip(f).map((x) => note(4, p + d + x - 1, x)))];
    } },
  trills: { name: 'Finger-pair trills', group: 'Strength',
    tip: 'Pick once, then hammer on and pull off for each pair. Aim for every note to be equally loud.',
    make: (p) => [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]].flatMap(([a, b]) => Array.from({ length: 8 }, (_, i) => note(3, p + (i % 2 ? b : a) - 1, i % 2 ? b : a))) },
  pinky: { name: 'Little-finger builder', group: 'Strength',
    tip: 'Pairs that all end on the little finger. Keep it curved, and press just behind the fret.',
    make: (p) => [...STRINGS, 4, 3, 2, 1].flatMap((s) => [[1, 4], [2, 4], [3, 4], [2, 4]].flatMap(([a, b]) => [note(s, p + a - 1, a), note(s, p + b - 1, b)])) },
  stretch: { name: 'Stretch 1-2-4', group: 'Strength',
    tip: 'Whole-tone stretches. Start high up the neck, where frets are closer, and move down over weeks. Stop if it hurts.',
    make: (p) => {
      const f = [[0, 1], [2, 2], [4, 4]];
      return [...STRINGS.flatMap((s) => f.map(([d, x]) => note(s, p + d, x))), ...flip(STRINGS).flatMap((s) => flip(f).map(([d, x]) => note(s, p + d, x)))];
    } },
  spider: { name: 'Spider walk', group: 'Coordination',
    tip: 'Fingers alternate between two neighbouring strings. Go slowly enough that only one finger moves at a time.',
    make: (p) => {
      const cell = (s) => [note(s, p, 1), note(s + 1, p + 1, 2), note(s, p + 2, 3), note(s + 1, p + 3, 4)];
      return [...[0, 1, 2, 3, 4].flatMap(cell), ...[4, 3, 2, 1, 0].flatMap((s) => flip(cell(s)))];
    } },
  skip: { name: 'String skipping', group: 'Coordination', order: true,
    tip: 'Jump over a string each time. Keep the pick close to the strings and mute the one you skip.',
    make: (p, o) => [0, 2, 1, 3, 2, 4, 3, 5, 3, 4, 2, 3, 1, 2].flatMap((s) => o.map((f) => note(s, p + f - 1, f))) },
  diagonal: { name: 'One finger per string', group: 'Coordination', order: true,
    tip: 'Each finger takes its own string. Lift one finger as the next lands so the notes do not ring together.',
    make: (p, o) => {
      const cell = (s) => o.map((f, i) => note(s + i, p + f - 1, f));
      return [...[0, 1, 2].flatMap(cell), ...[2, 1, 0].flatMap((s) => flip(cell(s)))];
    } },
};

export function buildFingerExercise({ ex, fret, order }) {
  const e = EXERCISES[ex];
  return e.make(fret, (e.order ? order : '1234').split('').map(Number));
}
