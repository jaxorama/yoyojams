// Drum patterns as step strings. X = accent, x = normal, o = ghost/soft. div = steps per beat.
export const GROOVES = {
  rock: { name: 'Straight rock', div: 4, tracks: {
    hat: 'X.x.X.x.X.x.X.x.', kick: 'X.......X.x.....', snare: '....X.......X...' } },
  punk: { name: 'Punk', div: 4, tracks: {
    hat: 'X.x.X.x.X.x.X.x.', kick: 'X...X...X...X...', snare: '..X...X...X...X.' } },
  metal: { name: 'Metal double kick', div: 4, tracks: {
    ride: 'X...x...X...x...', kick: 'xxxxxxxxxxxxxxxx', snare: '....X.......X...' } },
  shuffle: { name: 'Blues shuffle', div: 3, swing: true, tracks: {
    ride: 'X.xx.xX.xx.x', kick: 'X.....X....o', snare: '...X.....X..' } },
  funk: { name: 'Funk', div: 4, tracks: {
    hat: 'XoxoXoxoXoxoXoxo', kick: 'X.x.......xX....', snare: '....X..o.o..X..o' } },
  half: { name: 'Half-time', div: 4, tracks: {
    hat: 'X...x...X...x...', kick: 'X.....x....x....', snare: '........X.......' } },
  hats: { name: 'Hi-hat only', div: 4, tracks: { hat: 'X...x...x...x...' } },
};

export const FILLS = {
  4: { snare: 'XoxxX...', tomhi: '....Xx..', tomlo: '......Xx' },
  3: { snare: 'Xxx...', tomhi: '...X..', tomlo: '....xX' },
};

const LEVEL = { X: 1, x: 0.7, o: 0.28 };

/**
 * Drum hits for one beat, as { sound, at (0..1 of the beat), level }.
 * stretch 2 plays the groove at half speed, so the bar takes 8 beats.
 */
export function hitsForBeat(groove, beat, { stretch = 1, fill = false } = {}) {
  const hits = [], { div } = groove;
  const collect = (tracks, from, span) => {
    for (const [sound, steps] of Object.entries(tracks)) {
      for (let i = Math.ceil(from - 1e-9); i < from + span - 1e-9; i++) {
        const level = LEVEL[steps[i]];
        if (level) hits.push({ sound, at: (i - from) / span, level });
      }
    }
  };
  // Fills cover the last two beats of a bar and always run at full speed.
  if (fill && beat % 4 >= 2) {
    collect(FILLS[div], (beat % 4 - 2) * div, div);
    hits.push({ sound: 'kick', at: 0, level: 0.8 });
  } else {
    const span = div / stretch;
    collect(groove.tracks, (beat % (4 * stretch)) * span, span);
  }
  return hits;
}

/** Push off-beats late for a shuffle. Triplet-based rates already sit on the grid. */
export const swing = (at) => (at < 0.5 ? at * 4 / 3 : 2 / 3 + (at - 0.5) * 2 / 3);
