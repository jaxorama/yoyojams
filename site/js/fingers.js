// Finger exercises: generated runs of { string, fret, midi, finger }. No DOM, no audio.
import { TUNINGS, spell } from './theory.js';

const FLAT = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
const flip = (order) => [...order].reverse();

/** All 24 orders of the four fretting fingers, 1234 first. */
export const ORDERS = (() => {
  const out = [];
  const go = (used, rest) => (rest.length ? rest.forEach((f, i) => go([...used, f], rest.filter((_, k) => k !== i))) : out.push(used.join('')));
  go([], [1, 2, 3, 4]);
  return out;
})();

// make(p, o, k): p start fret, o finger order, k = { note, open, S: string numbers }.
// only: 'guitar' or 'bass' limits an exercise to that instrument.
export const EXERCISES = {
  chromatic: { name: 'Chromatic 1-2-3-4', group: 'Chromatic', order: true,
    tip: 'One finger per fret, up all six strings and back. Keep each finger down until the next note needs it moved.',
    make: (p, o, { note, S }) => [...S.flatMap((s) => o.map((f) => note(s, p + f - 1, f))), ...flip(S).flatMap((s) => flip(o).map((f) => note(s, p + f - 1, f)))] },
  scale: { name: 'Chromatic scale', group: 'Chromatic',
    tip: 'Every semitone in order. Slide the little finger up one fret for the fifth note on a string.',
    make: (p, o, { note, open }) => {
      const up = [];
      for (let s = 0; s < open.length; s++) {
        const end = s < open.length - 1 ? open[s + 1] + p : open[s] + p + 4;
        for (let m = open[s] + p; m < end; m++) up.push(note(s, m - open[s], Math.min(4, m - open[s] - p + 1)));
      }
      return [...up, ...flip(up).slice(1, -1)];
    } },
  climb: { name: 'One-string climb', group: 'Chromatic',
    tip: 'Four notes, then shift up a fret. Move the whole hand together and keep the thumb relaxed.',
    make: (p, o, { note, S }) => {
      const on = S.length - 2, at = [0, 1, 2, 3, 4], f = [1, 2, 3, 4];
      return [...at.flatMap((d) => f.map((x) => note(on, p + d + x - 1, x))), ...flip(at).flatMap((d) => flip(f).map((x) => note(on, p + d + x - 1, x)))];
    } },
  trills: { name: 'Finger-pair trills', group: 'Strength',
    tip: 'Pick once, then hammer on and pull off for each pair. Aim for every note to be equally loud.',
    make: (p, o, { note, S }) => [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]].flatMap(([a, b]) => Array.from({ length: 8 }, (_, i) => note(S.length / 2, p + (i % 2 ? b : a) - 1, i % 2 ? b : a))) },
  pinky: { name: 'Little-finger builder', group: 'Strength',
    tip: 'Pairs that all end on the little finger. Keep it curved, and press just behind the fret.',
    make: (p, o, { note, S }) => [...S, ...flip(S).slice(1, -1)].flatMap((s) => [[1, 4], [2, 4], [3, 4], [2, 4]].flatMap(([a, b]) => [note(s, p + a - 1, a), note(s, p + b - 1, b)])) },
  stretch: { name: 'Stretch 1-2-4', group: 'Strength', only: 'guitar',
    tip: 'Whole-tone stretches. Start high up the neck, where frets are closer, and move down over weeks. Stop if it hurts.',
    make: (p, o, { note, S }) => {
      const f = [[0, 1], [2, 2], [4, 4]];
      return [...S.flatMap((s) => f.map(([d, x]) => note(s, p + d, x))), ...flip(S).flatMap((s) => flip(f).map(([d, x]) => note(s, p + d, x)))];
    } },
  spider: { name: 'Spider walk', group: 'Coordination',
    tip: 'Fingers alternate between two neighbouring strings. Go slowly enough that only one finger moves at a time.',
    make: (p, o, { note, S }) => {
      const from = S.slice(0, -1), cell = (s) => [note(s, p, 1), note(s + 1, p + 1, 2), note(s, p + 2, 3), note(s + 1, p + 3, 4)];
      return [...from.flatMap(cell), ...flip(from).flatMap((s) => flip(cell(s)))];
    } },
  skip: { name: 'String skipping', group: 'Coordination', order: true,
    tip: 'Jump over a string each time. Keep the pick close to the strings and mute the one you skip.',
    make: (p, o, { note, S }) => (S.length === 4 ? [0, 2, 1, 3, 1, 2] : [0, 2, 1, 3, 2, 4, 3, 5, 3, 4, 2, 3, 1, 2]).flatMap((s) => o.map((f) => note(s, p + f - 1, f))) },
  diagonal: { name: 'One finger per string', group: 'Coordination', order: true,
    tip: 'Each finger takes its own string. Lift one finger as the next lands so the notes do not ring together.',
    make: (p, o, { note, S }) => {
      // Six strings: move across the neck. Four strings: move up it instead.
      const cell = (d) => o.map((f, i) => (S.length === 4 ? note(i, p + d + f - 1, f) : note(d + i, p + f - 1, f)));
      return [...[0, 1, 2].flatMap(cell), ...[2, 1, 0].flatMap((d) => flip(cell(d)))];
    } },
  alternate: { name: 'Index and middle plucking', group: 'Plucking hand', only: 'bass',
    tip: 'Pluck index, middle, index, middle without ever repeating a finger. Listen for an even volume.',
    make: (p, o, { note, S }) => [...S, ...flip(S).slice(1, -1)].flatMap((s) => [1, 1, 1, 1, 3, 3, 3, 3].map((f) => note(s, p + f - 1, f))) },
  rake: { name: 'Raking across strings', group: 'Plucking hand', only: 'bass',
    tip: 'Alternate fingers going up. Coming down to a lower string, drag the same finger through both.',
    make: (p, o, { note }) => [0, 1].flatMap((s) => {
      const cell = [note(s, p, 1), note(s + 1, p + 2, 3), note(s + 2, p + 2, 4), note(s + 1, p + 2, 3)];
      return [...cell, ...cell];
    }) },
  octaves: { name: 'Octave jumps', group: 'Plucking hand', only: 'bass',
    tip: 'Index finger plucks the low note, middle finger the high one. Mute the string between them.',
    make: (p, o, { note }) => [[0, 0], [1, 0], [1, 2], [0, 2]].flatMap(([s, d]) => Array.from({ length: 4 }, () => [note(s, p + d, 1), note(s + 2, p + d + 2, 4)]).flat()) },
  onetwofour: { name: '1-2-4 low fingering', group: 'Strength', only: 'bass',
    tip: 'Three frets, using index, middle and little finger. The safest way to play low down, where frets are wide.',
    make: (p, o, { note, S }) => {
      const f = [[0, 1], [1, 2], [2, 4]];
      return [...S.flatMap((s) => f.map(([d, x]) => note(s, p + d, x))), ...flip(S).flatMap((s) => flip(f).map(([d, x]) => note(s, p + d, x)))];
    } },
};

export const exercisesFor = (instrument) => Object.entries(EXERCISES).filter(([, e]) => !e.only || e.only === instrument);

export function buildFingerExercise({ ex, fret, order }, tuning = 'standard') {
  const e = EXERCISES[ex], open = TUNINGS[tuning].midi;
  const note = (string, f, finger) => {
    const midi = open[string] + f;
    return { string, fret: f, finger, midi, name: spell('C', FLAT[midi % 12]) };
  };
  return e.make(fret, (e.order ? order : '1234').split('').map(Number), { note, open, S: open.map((_, i) => i) });
}
