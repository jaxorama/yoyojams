// Saved data lives in this browser only. Every log has its own id and time, so
// backups merge without duplicates (and a sync service could do the same later).
const KEY = 'speedtrainer.v1';
const empty = () => ({ version: 1, settings: {}, logs: [], practice: {}, tabs: {} }); // practice: seconds per day

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const validLog = (l) => l && typeof l.uid === 'string' && typeof l.ex === 'string' && typeof l.label === 'string' &&
  Number.isFinite(l.bpm) && ['clean', 'fast'].includes(l.result) && !Number.isNaN(Date.parse(l.at));

/** Combine a backup with current data. Throws if it isn't one of ours. */
export function mergeBackup(data, backup) {
  if (!backup || backup.version !== 1 || !Array.isArray(backup.logs)) throw new Error('That file is not a YoYoJams! backup.');
  const seen = new Set(data.logs.map((l) => l.uid));
  const added = backup.logs.filter((l) => validLog(l) && !seen.has(l.uid) && seen.add(l.uid));
  const practice = { ...data.practice };
  for (const [day, secs] of Object.entries(backup.practice ?? {}))
    if (/^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(secs)) practice[day] = Math.max(practice[day] ?? 0, secs);
  const tabs = { ...data.tabs };
  for (const [id, t] of Object.entries(backup.tabs ?? {}))
    if (!(id in tabs) && typeof t?.text === 'string' && t.text.length <= 50000 && typeof t.timing === 'string') tabs[id] = { text: t.text, timing: t.timing };
  return { data: { ...data, practice, tabs, logs: [...data.logs, ...added].sort((a, b) => a.at.localeCompare(b.at)) }, added: added.length };
}

export class Store {
  constructor() {
    this.data = empty();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved?.version === 1) this.data = { ...this.data, ...saved };
    } catch { /* storage blocked or damaged: start fresh */ }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); return true; } catch { return false; }
  }

  saveSettings(s) { this.data.settings = s; return this.save(); }

  log(ex, label, bpm, result) {
    this.data.logs.push({ uid: newId(), ex, label, bpm, result, at: new Date().toISOString() });
    return this.save();
  }

  setTab(id, tab) { if (tab) this.data.tabs[id] = tab; else delete this.data.tabs[id]; return this.save(); }

  remove(uid) { this.data.logs = this.data.logs.filter((l) => l.uid !== uid); return this.save(); }

  addPractice(seconds) {
    const k = dayKey();
    this.data.practice[k] = (this.data.practice[k] ?? 0) + seconds;
    this.save();
  }

  best(ex) { return this.data.logs.reduce((m, l) => (l.ex === ex && l.result === 'clean' ? Math.max(m, l.bpm) : m), 0); }

  /** One entry per exercise that has a clean tempo, most recent first. */
  exercises() {
    const by = new Map();
    for (const l of this.data.logs) {
      if (l.result !== 'clean') continue;
      const e = by.get(l.ex) ?? { ex: l.ex, label: l.label, first: l.bpm, best: 0, logs: [] };
      e.best = Math.max(e.best, l.bpm); e.last = l.at; e.label = l.label; e.logs.push(l);
      by.set(l.ex, e);
    }
    return [...by.values()].sort((a, b) => b.last.localeCompare(a.last));
  }

  exportJson() { return JSON.stringify(this.data, null, 2); }

  importJson(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error('That file is not a YoYoJams! backup.'); }
    const { data, added } = mergeBackup(this.data, parsed);
    this.data = data;
    this.save();
    return added;
  }
}
