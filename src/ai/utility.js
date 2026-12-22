/* NOVA · utility brain: notes, to-dos, reminders, focus timer / pomodoro and alarms.
   Everything is stored in this browser (localStorage). parse() turns chat or voice into actions. */
const NOTES = 'nova.notes.v1', TIMER = 'nova.timer.v1';
const UNIT = {s: 1e3, sec: 1e3, secs: 1e3, second: 1e3, seconds: 1e3, m: 6e4, min: 6e4, mins: 6e4, minute: 6e4, minutes: 6e4, h: 36e5, hr: 36e5, hrs: 36e5, hour: 36e5, hours: 36e5};
const WORDNUM = {a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60, half: 0.5};
const num = s => (s in WORDNUM ? WORDNUM[s] : parseFloat(s));
export const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0'); };
export const fmtSpoken = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60, p = [];
  if (h) p.push(h + (h === 1 ? ' hour' : ' hours')); if (m) p.push(m + (m === 1 ? ' minute' : ' minutes')); if (!h && r && m < 5) p.push(r + (r === 1 ? ' second' : ' seconds')); return p.join(' ') || 'less than a second'; };
const clockOf = ts => new Date(ts).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});

export class Utility {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.items = []; try { this.items = JSON.parse(localStorage.getItem(NOTES) || '[]'); } catch (e) {}
    this.timer = null; try { this.timer = JSON.parse(localStorage.getItem(TIMER) || 'null'); } catch (e) {}
    if (this.timer && !this.timer.paused && this.timer.end < Date.now()) this.timer.missed = true;
  }
  _save() { try { localStorage.setItem(NOTES, JSON.stringify(this.items)); } catch (e) {} if (this.hooks.onChange) this.hooks.onChange(); }
  _saveT() { try { localStorage.setItem(TIMER, JSON.stringify(this.timer)); } catch (e) {} if (this.hooks.onTimer) this.hooks.onTimer(); }
  /* ---------------- notes & tasks */
  add(kind, text, due) { text = String(text).trim().replace(/[.!]+$/, ''); if (!text) return null; const it = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, text, done: false, ts: Date.now()}; if (due) it.due = due; this.items.push(it); this._save(); return it; }
  toggle(id, v) { const it = this.items.find(i => i.id === id); if (!it) return null; it.done = v === undefined ? !it.done : v; this._save(); return it; }
  remove(id) { const i = this.items.findIndex(x => x.id === id); if (i < 0) return null; const [it] = this.items.splice(i, 1); this._save(); return it; }
  clearDone() { const n = this.items.filter(i => i.done).length; this.items = this.items.filter(i => !i.done); this._save(); return n; }
  tasks() { return this.items.filter(i => i.kind === 'task'); }
  notes() { return this.items.filter(i => i.kind === 'note'); }
  _find(ref, kind) {
    const list = kind ? this.items.filter(i => i.kind === kind) : this.tasks();
    const n = parseInt(ref, 10); if (!isNaN(n) && /^\s*#?\d+\s*$/.test(ref)) return list.filter(i => kind || !i.done)[n - 1] || list[n - 1];
    ref = ref.toLowerCase().replace(/^(the|my)\s+/, '').replace(/\s+(task|note|item)$/, '');
    return list.find(i => i.text.toLowerCase() === ref) || list.find(i => i.text.toLowerCase().includes(ref)) || list.find(i => ref.includes(i.text.toLowerCase()));
  }
  /* ---------------- timer / alarm (one at a time, survives reloads) */
  startTimer(ms, label = 'Focus timer', kind = 'timer') { this.timer = {kind, label, total: ms, end: Date.now() + ms, paused: false, left: ms, started: Date.now()}; this._saveT(); return this.timer; }
  pause() { const t = this.timer; if (!t || t.paused) return false; t.left = Math.max(0, t.end - Date.now()); t.paused = true; this._saveT(); return true; }
  resume() { const t = this.timer; if (!t || !t.paused) return false; t.end = Date.now() + t.left; t.paused = false; this._saveT(); return true; }
  stop() { const had = !!this.timer; this.timer = null; this._saveT(); return had; }
  left() { const t = this.timer; return !t ? 0 : t.paused ? t.left : Math.max(0, t.end - Date.now()); }
  /** call ~4×/s: fires reminders and finishes the timer */
  tick() {
    const now = Date.now();
    for (const it of this.items) if (it.due && !it.fired && !it.done && it.due <= now) { it.fired = true; this._save(); if (this.hooks.onReminder) this.hooks.onReminder(it); }
    const t = this.timer;
    if (t && !t.paused && t.end <= now) {
      const done = t; this.timer = null;
      if (done.kind === 'pomodoro' && done.phase !== 'break') { this.timer = {kind: 'pomodoro', phase: 'break', label: 'Break', total: 5 * 6e4, end: now + 5 * 6e4, paused: false, left: 5 * 6e4, started: now}; }
      this._saveT(); if (this.hooks.onDone) this.hooks.onDone(done, this.timer);
    } else if (t && !t.paused && this.hooks.onTick) this.hooks.onTick(t, this.left());
  }
  /* ---------------- natural language: returns {say} when the line was a utility command, else null */
  parse(raw) {
    const text = String(raw || '').trim(), t = text.toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+$/, '');
    let m;
    const orig = (mm, g) => text.substr(mm.index + mm[0].indexOf(mm[g]), mm[g].length);   // same span in the user's own casing
    const dur = s => { const r = s.match(/(\d+(?:\.\d+)?|an?|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|forty-five|sixty|half)\s*(?:an?\s+)?[- ]?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|hr|h)\b/); return r ? num(r[1]) * UNIT[r[2]] : 0; };
    const atTime = s => { const r = s.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/); if (!r) return 0; let h = +r[1], mi = +(r[2] || 0); const ap = (r[3] || '').replace(/\./g, '');
      if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; if (h > 23 || mi > 59) return 0;
      const d = new Date(); d.setHours(h, mi, 0, 0); if (!ap && h <= 12 && d.getTime() < Date.now()) d.setHours(h + 12); if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1); return d.getTime(); };
    // reminders
    if ((m = t.match(/^(?:please\s+)?remind me(?:\s+(in\s+[^,]+?|at\s+[\d:.apm ]+?))?\s+(?:to|about|that)\s+(.+)$/))) {
      let what = m[2], when = 0; const lead = m[1] || '';
      const tail = what.match(/\s+(in\s+\S+(?:\s+\S+)?|at\s+[\d:]+\s*(?:am|pm|a\.m\.|p\.m\.)?)$/); if (tail) { what = what.slice(0, -tail[0].length); }
      const spec = lead || (tail && tail[1]) || '';
      if (/^in\s/.test(spec)) { const ms = dur(spec); if (ms) when = Date.now() + ms; } else if (/^at\s/.test(spec)) when = atTime(spec);
      const original = text.substr(m.index + m[0].lastIndexOf(m[2]), what.length) || what;
      const it = this.add('task', original, when || undefined);
      return {say: when ? `Got it — I'll remind you to ${it.text} ${spec.startsWith('in') ? 'in ' + fmtSpoken(when - Date.now()) : 'at ' + clockOf(when)}. Keep me open so I can ping you.` : `Added to your to-do list: ${it.text}.`, kind: 'task'};
    }
    // tasks
    if ((m = t.match(/^(?:please\s+)?(?:add|create|make|new)\s+(?:a\s+)?(?:task|to-?do|todo)(?:\s+item)?\s*(?::|to|-|for)?\s*(.+)$/)) || (m = t.match(/^(?:please\s+)?add\s+(.+?)\s+to\s+(?:my\s+)?(?:to-?do|todo|task)s?(?:\s+list)?$/))) {
      const it = this.add('task', orig(m, 1)); return {say: `Added to your to-do list: ${it.text}. That's ${this.tasks().filter(i => !i.done).length} open.`, kind: 'task'};
    }
    // notes
    if ((m = t.match(/^(?:please\s+)?(?:take|add|make|save|write)\s+(?:a\s+|this\s+)?note\s*(?::|-|that|saying)?\s*(.+)$/)) || (m = t.match(/^note\s*(?::|-)\s*(.+)$/)) || (m = t.match(/^(?:please\s+)?(?:note down|jot down|remember this)\s*:?\s*(.+)$/))) {
      const it = this.add('note', orig(m, 1)); return {say: `Noted: ${it.text}.`, kind: 'note'};
    }
    // read lists
    if (/\b(show|list|read|tell me|what are|what's|whats|what is|check)\b.*\b(tasks?|to-?dos?|todo list|to do list|reminders?)\b/.test(t) || /^(my )?(tasks|to-?dos|to do list|reminders)$/.test(t)) {
      const open = this.tasks().filter(i => !i.done);
      if (!open.length) return {say: 'Your to-do list is clear. Nice.', kind: 'list'};
      return {say: `You have ${open.length} open ${open.length === 1 ? 'task' : 'tasks'}: ` + open.slice(0, 6).map((i, k) => `${k + 1}. ${i.text}${i.due && !i.fired ? ' (at ' + clockOf(i.due) + ')' : ''}`).join('; ') + (open.length > 6 ? '; and more in the menu.' : '.'), kind: 'list'};
    }
    if (/\b(show|list|read|what are|what's|whats|check)\b.*\bnotes?\b/.test(t) || /^(my )?notes$/.test(t)) {
      const ns = this.notes(); if (!ns.length) return {say: 'No notes yet. Say “take a note” and tell me what to save.', kind: 'list'};
      return {say: `You have ${ns.length} ${ns.length === 1 ? 'note' : 'notes'}: ` + ns.slice(-5).map(i => i.text).join('; ') + '.', kind: 'list'};
    }
    // complete / delete
    if ((m = t.match(/^(?:mark|tick off|check off|complete|finish|finished|i finished|i've finished|i have finished|done with|i'm done with)\s+(?:task\s+)?(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed))?$/))) {
      const it = this._find(m[1]); if (!it) return {say: `I couldn't find “${m[1]}” on your list.`, kind: 'task'}; this.toggle(it.id, true); return {say: `Done: ${it.text}. ${this.tasks().filter(i => !i.done).length} left.`, kind: 'task'};
    }
    if ((m = t.match(/^(?:delete|remove|erase)\s+(?:the\s+)?(task|note|reminder|to-?do)\s+(.+)$/))) {
      const kind = m[1] === 'note' ? 'note' : 'task', it = this._find(m[2], kind); if (!it) return {say: `I couldn't find that ${kind}.`, kind}; this.remove(it.id); return {say: `Removed: ${it.text}.`, kind};
    }
    if (/^(clear|delete|remove)\s+(all\s+)?(the\s+)?(completed|done|finished)(\s+tasks)?$/.test(t)) { const n = this.clearDone(); return {say: n ? `Cleared ${n} finished ${n === 1 ? 'task' : 'tasks'}.` : 'Nothing finished to clear yet.', kind: 'task'}; }
    // timers
    if (/\b(pause|hold)\b.*\btimer\b|^pause( it)?$/.test(t)) return {say: this.pause() ? `Paused with ${fmtSpoken(this.left())} left.` : 'There’s no running timer to pause.', kind: 'timer'};
    if (/\b(resume|continue|unpause|restart)\b.*\btimer\b|^resume$/.test(t)) return {say: this.resume() ? `Resumed — ${fmtSpoken(this.left())} to go.` : 'There’s no paused timer.', kind: 'timer'};
    if (/\b(stop|cancel|end|kill|reset|clear)\b.*\b(timer|alarm|pomodoro|countdown)\b/.test(t)) return {say: this.stop() ? 'Timer cancelled.' : 'No timer is running.', kind: 'timer'};
    if (/\b(how much|how long|what's|whats)\b.*\b(left|remaining)\b|\btime left\b/.test(t) && this.timer) return {say: `${fmtSpoken(this.left())} left on your ${this.timer.label.toLowerCase()}${this.timer.paused ? ' (paused)' : ''}.`, kind: 'timer'};
    if ((m = t.match(/\b(?:set|start|make)\s+(?:an?\s+)?alarm\s+(?:for\s+)?(at\s+[\d:.apm ]+|[\d:]+\s*(?:am|pm)?)/))) {
      const when = atTime(/^at/.test(m[1]) ? m[1] : 'at ' + m[1]); if (!when) return {say: 'What time should I set the alarm for?', kind: 'timer'};
      this.startTimer(when - Date.now(), 'Alarm', 'alarm'); return {say: `Alarm set for ${clockOf(when)}. Keep me open and I'll chime.`, kind: 'timer'};
    }
    if (/\bpomodoro\b/.test(t) && /\b(start|begin|run|do|let's|lets|set)\b|^pomodoro$/.test(t)) { this.startTimer(25 * 6e4, 'Pomodoro focus', 'pomodoro'); return {say: 'Pomodoro started: 25 minutes of focus, then a 5 minute break. You’ve got this.', kind: 'timer'}; }
    if (/\b(timer|countdown|focus)\b/.test(t) && /\b(start|set|begin|run|put|make|give me)\b/.test(t)) {
      const ms = dur(t); const focus = /\bfocus\b/.test(t);
      if (!ms) { if (focus) { this.startTimer(25 * 6e4, 'Focus timer'); return {say: 'Focus timer started for 25 minutes.', kind: 'timer'}; } return {say: 'How long should the timer run? For example, “start a 25 minute timer”.', kind: 'timer'}; }
      if (ms > 24 * 36e5) return {say: 'That’s longer than a day — try an alarm instead.', kind: 'timer'};
      this.startTimer(ms, focus ? 'Focus timer' : 'Timer'); return {say: `${focus ? 'Focus timer' : 'Timer'} set for ${fmtSpoken(ms)}.`, kind: 'timer'};
    }
    return null;
  }
}
