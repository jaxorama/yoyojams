// Turns notes and history into SVG. Returns strings or fills a container; holds no state.
import { TUNINGS } from './theory.js';

const lead = (gap) => Math.ceil(228 / gap); // slots repeated before the start so the loop looks seamless

export function drawNeck(notes, { tuning = 'standard', label = 'name', describe, compact = false }) {
  const all = notes.map((n) => n.fret);
  let lo = Math.max(0, Math.min(...all) - 1), hi = Math.max(...all) + 1;
  while (hi - lo < (compact ? 5 : 8)) hi++;
  const strings = TUNINGS[tuning].labels, last = strings.length - 1, bass = last === 3;
  const L = 40, W = compact ? 620 : 1200, top = 24, gap = bass ? 50 : 37, mid = top + last / 2 * gap, cols = hi - lo + 1, cw = (W - L) / cols;
  const x = (f) => L + (f - lo + 0.5) * cw, y = (s) => top + (last - s) * gap, bottom = top + last * gap;
  const woodX = lo === 0 ? L + cw : L;
  let s = `<svg viewBox="0 0 ${W} ${bottom + 52}" role="img" aria-label="${describe}"><rect class="wood" x="${woodX}" y="${top - 18}" width="${W - woodX}" height="${last * gap + 36}" rx="4"/>`;
  if (lo === 0) s += `<rect class="open" x="${L}" y="${top - 18}" width="${cw}" height="${last * gap + 36}" rx="4"/>`;
  for (let f = Math.max(lo, 1); f <= hi; f++) {
    if ([3, 5, 7, 9, 15, 17, 19, 21].includes(f)) s += `<circle class="inlay" cx="${x(f)}" cy="${mid}" r="9"/>`;
    if (f % 12 === 0) s += `<circle class="inlay" cx="${x(f)}" cy="${mid - gap}" r="9"/><circle class="inlay" cx="${x(f)}" cy="${mid + gap}" r="9"/>`;
    s += `<line class="fret" x1="${L + (f - lo + 1) * cw}" x2="${L + (f - lo + 1) * cw}" y1="${top - 18}" y2="${bottom + 18}"/>`;
  }
  for (let f = lo; f <= hi; f++) s += `<text class="num" x="${x(f)}" y="${bottom + 38}">${f}</text>`;
  if (lo === 0) s += `<line class="nut" x1="${woodX}" x2="${woodX}" y1="${top - 18}" y2="${bottom + 18}"/>`;
  strings.forEach((t, i) => {
    s += `<line class="string" x1="${L}" x2="${W}" y1="${y(i)}" y2="${y(i)}" stroke-width="${bass ? 7 - i : 4.4 - i * 0.6}"/><text class="tune" x="16" y="${y(i)}">${t}</text>`;
  });
  const seen = new Set();
  for (const n of notes) {
    const id = `${n.string}-${n.fret}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const root = n.degree === '1' ? ' root' : n.blue ? ' blue' : '';
    s += `<g class="dot${root}" data-at="${id}"><circle cx="${x(n.fret)}" cy="${y(n.string)}" r="17"/><text x="${x(n.fret)}" y="${y(n.string) + 1}">${n[label] ?? ''}</text></g>`;
  }
  return s + '</svg>';
}

/** slots: one list of notes per step across the page. */
export function drawTab(slots, gap, barEvery = 0, strings = 6) {
  const height = strings * 18;
  const len = slots.length, from = lead(gap), total = len + from + Math.ceil(2300 / gap);
  let s = `<svg width="${total * gap}" height="${height}">`;
  for (let i = 0; i < total; i++) {
    const at = (((i - from) % len) + len) % len, x = (i + 0.5) * gap;
    if (barEvery && at % barEvery === 0) s += `<line x1="${x - gap / 2}" x2="${x - gap / 2}" y1="9" y2="${height - 9}"/>`;
    for (const n of slots[at]) {
      const y = 9 + (strings - 1 - n.string) * 18;
      s += `<rect x="${x - 12}" y="${y - 8}" width="24" height="16"/><text x="${x}" y="${y + 1}"${n.degree === '1' ? ' class="root"' : ''}>${n.fret}</text>`;
    }
  }
  return s + '</svg>';
}
/** Horizontal shift that puts slot `pos` (may be fractional) under the marker. */
export const tabShift = (pos, markerX, gap) => markerX - (pos + lead(gap) + 0.5) * gap;

const shortDate = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const niceStep = (range, steps) => steps.find((s) => range / s <= 4) ?? steps.at(-1);

function tooltip(box, lookup) {
  const tip = document.getElementById('tip');
  const hide = () => { tip.hidden = true; lookup(null); };
  box.onpointermove = box.onpointerdown = (e) => {
    const text = lookup(e.clientX - box.getBoundingClientRect().left);
    tip.hidden = !text;
    if (!text) return;
    tip.textContent = text;
    tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12)) + 'px';
    tip.style.top = e.clientY - 44 + 'px';
  };
  box.onpointerleave = box.onpointercancel = hide;
}

export function drawDays(box, days) {
  if (!days.some((d) => d.secs > 0)) {
    box.onpointermove = null;
    box.innerHTML = '<p class="empty">Press Play on any exercise and your practice time appears here.</p>';
    return;
  }
  const W = box.clientWidth, H = 210, l = 34, b = 26, t = 10, ph = H - b - t;
  const mins = days.map((d) => d.secs / 60), max = Math.max(...mins, 4);
  const step = niceStep(max, [1, 2, 5, 10, 15, 30, 60, 120, 240]), topv = Math.ceil(max / step) * step;
  const y = (v) => t + ph * (1 - v / topv), cw = (W - l) / days.length, bw = Math.min(24, cw - 4);
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Minutes practised per day: ${days.map((d, i) => `${shortDate(d.date)} ${Math.round(mins[i])}`).join(', ')}">`;
  for (let v = 0; v <= topv; v += step) s += `<line class="grid" x1="${l}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  days.forEach((d, i) => {
    const x = l + cw * i + (cw - bw) / 2, h = ph + t - y(mins[i]), r = Math.min(4, h);
    if (h > 0) s += `<path class="bar" d="M${x} ${t + ph}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
    if ((days.length - 1 - i) % 4 === 0) s += `<text x="${Math.min(x + bw / 2, W - 18)}" y="${H - 6}" text-anchor="middle">${shortDate(d.date)}</text>`;
  });
  box.innerHTML = s + '</svg>';
  tooltip(box, (px) => {
    const i = px === null ? -1 : Math.floor((px - l) / cw), d = days[i];
    return d && `${shortDate(d.date)}: ${d.secs && mins[i] < 1 ? 'under 1' : Math.round(mins[i])} min`;
  });
}

export function drawTempoLine(box, logs) {
  if (!logs.length) {
    box.onpointermove = null;
    box.innerHTML = '<p class="empty">Tap “Nailed it” when you play an exercise cleanly, and its tempo is charted here.</p>';
    return;
  }
  const W = box.clientWidth, H = 210, l = 38, b = 26, t = 18, r = 44, ph = H - b - t;
  const v = logs.map((g) => g.bpm), step = niceStep(Math.max(...v) - Math.min(...v) + 10, [5, 10, 20, 50, 100]);
  const lo = Math.floor((Math.min(...v) - 1) / step) * step, hi = Math.ceil((Math.max(...v) + 1) / step) * step;
  const x = (i) => logs.length === 1 ? l + (W - l - r) / 2 : l + 10 + (W - l - r - 10) * i / (logs.length - 1);
  const y = (n) => t + ph * (1 - (n - lo) / (hi - lo));
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Clean tempo from ${v[0]} to ${v.at(-1)} BPM over ${v.length} saved results">`;
  for (let g = lo; g <= hi; g += step) s += `<line class="grid" x1="${l}" x2="${W}" y1="${y(g)}" y2="${y(g)}"/><text x="${l - 6}" y="${y(g) + 4}" text-anchor="end">${g}</text>`;
  s += `<line class="cross" y1="${t}" y2="${t + ph}" visibility="hidden"/><polyline class="line" points="${v.map((n, i) => `${x(i)},${y(n)}`).join(' ')}"/>`;
  v.forEach((n, i) => { if (v.length <= 30 || i === v.length - 1) s += `<circle class="pt" cx="${x(i)}" cy="${y(n)}" r="5"/>`; });
  const last = v.length - 1;
  s += `<text class="end" x="${x(last) + 10}" y="${y(v[last]) + 5}">${v[last]}</text><text x="${x(0)}" y="${H - 6}" text-anchor="${last ? 'start' : 'middle'}">${shortDate(new Date(logs[0].at))}</text>`;
  if (last) s += `<text x="${x(last)}" y="${H - 6}" text-anchor="end">${shortDate(new Date(logs[last].at))}</text>`;
  box.innerHTML = s + '</svg>';
  const cross = box.querySelector('.cross');
  tooltip(box, (px) => {
    cross.setAttribute('visibility', px === null ? 'hidden' : 'visible');
    if (px === null) return null;
    const i = logs.reduce((m, _, k) => (Math.abs(x(k) - px) < Math.abs(x(m) - px) ? k : m), 0);
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    return `${v[i]} BPM, ${shortDate(new Date(logs[i].at))}`;
  });
}
