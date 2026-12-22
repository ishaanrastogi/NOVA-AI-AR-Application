/* NOVA brain: offline intent engine + rolling memory + optional bring-your-own LLM.
   Works with no key on GitHub Pages; with a key/endpoint it upgrades to an OpenAI-compatible chat API. */

const MEM_KEY = 'nova.memory.v1';
const LLM_KEY = 'nova.llm.v1';
const pick = a => a[Math.floor(Math.random() * a.length)];

export class NovaBrain {
  constructor(knowledge) {
    this.k = knowledge;
    this.intents = knowledge.intents.map(it => ({...it, re: it.p.map(s => new RegExp(s, 'i'))}));
    this.hing = new Set(Object.keys(knowledge.hinglish));
    this.mem = this._load();
    this.llm = this._loadLLM();
  }

  /* ---------------------------------------------------------------- memory */
  _blank() { return {name: '', turns: [], topics: [], moods: [], seen: [], waves: 0, lastTopic: '', style: 'default', updated: 0}; }
  _load() { try { return Object.assign(this._blank(), JSON.parse(localStorage.getItem(MEM_KEY) || '{}')); } catch (e) { return this._blank(); } }
  save() { this.mem.updated = Date.now(); try { localStorage.setItem(MEM_KEY, JSON.stringify(this.mem)); } catch (e) {} }
  clearMemory() { this.mem = this._blank(); try { localStorage.removeItem(MEM_KEY); } catch (e) {} }
  remember(role, text) {
    this.mem.turns.push({role, text: String(text).slice(0, 400), t: Date.now()});
    if (this.mem.turns.length > 40) this.mem.turns.splice(0, this.mem.turns.length - 40);
    this.save();
  }
  noteTopic(topic) {
    if (!topic) return; this.mem.lastTopic = topic;
    this.mem.topics = [topic, ...this.mem.topics.filter(t => t !== topic)].slice(0, 8); this.save();
  }
  noteMood(userMood) { this.mem.moods.push({m: userMood, t: Date.now()}); if (this.mem.moods.length > 20) this.mem.moods.shift(); this.save(); }
  noteSeen(what) { if (!what) return; this.mem.seen = [what, ...this.mem.seen.filter(s => s !== what)].slice(0, 8); this.save(); }
  noteWave() { this.mem.waves++; this.save(); }
  summary() {
    const m = this.mem, parts = [];
    if (m.name) parts.push(`The user's name is ${m.name}.`);
    if (m.topics.length) parts.push(`Topics they brought up recently: ${m.topics.join(', ')}.`);
    const lm = m.moods.slice(-3).map(x => x.m); if (lm.length) parts.push(`Their recent detected mood: ${lm.join(' → ')}.`);
    if (m.seen.length) parts.push(`Things NOVA saw on their camera: ${m.seen.slice(0, 5).join(', ')}.`);
    if (m.waves) parts.push(`They have waved at NOVA ${m.waves} time(s).`);
    if (m.style === 'in') parts.push('They often mix Hinglish into English; a light, natural touch of Hinglish is welcome.');
    return parts.join(' ');
  }

  /* ---------------------------------------------------------------- offline engine */
  _style(text) {
    const words = text.toLowerCase().match(/[a-z']+/g) || [];
    const hits = words.filter(w => this.hing.has(w) && !['bro', 'chill', 'scene', 'tension'].includes(w)).length;
    if (hits >= 1) this.mem.style = 'in'; else if (words.length > 6 && this.mem.style === 'in' && Math.random() < 0.15) this.mem.style = 'default';
    return hits >= 1 ? 'in' : this.mem.style;
  }
  _greet() { const h = new Date().getHours(); return h < 5 ? 'Hey night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  _festival(text) {
    const m = text.match(/diwali|holi|eid|navratri|durga puja|ganesh chaturthi|ganesh|onam|pongal|christmas|thanksgiving|halloween|new year|lohri|raksha bandhan|rakhi|independence day/i);
    return m ? m[0].replace(/\b\w/g, c => c.toUpperCase()) : (this.k.festivals[String(new Date().getMonth() + 1)] || 'the festival');
  }
  _fill(s, ctx) {
    return s.replace(/\{name\}/g, this.mem.name || 'you').replace(/\{greet\}/g, this._greet()).replace(/\{festival\}/g, ctx.festival || 'the festival')
      .replace(/\{topics\}/g, this.mem.topics.slice(0, 3).join(', ') || 'a few things').replace(/\{last_topic\}/g, this.mem.lastTopic || 'that')
      .replace(/\{topic\}/g, ctx.topic || this.mem.lastTopic || 'that');
  }
  _choose(r, mood, style, fallbackKey = 'default') {
    if (r[mood] && (mood === 'empathy' || mood === 'sympathy' || Math.random() < 0.7)) return pick(r[mood]);
    if (style === 'in' && r.in && Math.random() < 0.7) return pick(r.in);
    return pick(r[fallbackKey] || r.default);
  }
  /** offline reply: returns {say, intent, topic} */
  offline(text, mood = 'flirty') {
    const t = String(text || '').trim(); if (!t) return {say: '', intent: null};
    const style = this._style(t);
    let best = null, bestScore = 0;
    for (const it of this.intents) {
      let s = 0, m = null;
      for (const re of it.re) { const mm = t.match(re); if (mm) { s += 1 + mm[0].length / 40; m = m || mm; } }
      if (s > bestScore) { bestScore = s; best = {it, m}; }
    }
    const ctx = {};
    if (!best) {
      const fb = this.k.fallback;
      let line = this.mem.lastTopic && this.mem.turns.length > 6 && Math.random() < 0.25 ? pick(fb.callback) : this._choose(fb, mood, style);
      return {say: this._fill(line, ctx), intent: null};
    }
    const {it, m} = best;
    if (it.slot === 'name' && m && m[1]) { const n = m[1].replace(/[^a-z]/gi, ''); if (n.length > 1 && n.length < 20) { this.mem.name = n[0].toUpperCase() + n.slice(1).toLowerCase(); this.save(); } }
    if (it.topic) { this.noteTopic(it.topic); ctx.topic = it.topic; }
    if (it.id === 'festival') ctx.festival = this._festival(t);
    let r = it.r;
    if ((it.id === 'name_ask' && !this.mem.name) || (it.id === 'memory_ask' && !this.mem.topics.length)) return {say: pick(r.unknown), intent: it.id};
    return {say: this._fill(this._choose(r, mood, style), ctx), intent: it.id, topic: it.topic};
  }
  faceLine(kind) { const a = this.k.face_lines[kind]; return a ? pick(a) : ''; }

  /* ---------------------------------------------------------------- optional LLM adapter (OpenAI-compatible) */
  _loadLLM() { try { return Object.assign({endpoint: 'https://api.groq.com/openai/v1/chat/completions', key: '', model: 'openai/gpt-oss-20b'}, JSON.parse(localStorage.getItem(LLM_KEY) || '{}')); } catch (e) { return {endpoint: 'https://api.groq.com/openai/v1/chat/completions', key: '', model: 'openai/gpt-oss-20b'}; } }
  setLLM(o) { this.llm = Object.assign(this.llm, o); try { localStorage.setItem(LLM_KEY, JSON.stringify(this.llm)); } catch (e) {} }
  clearLLM() { this.llm.key = ''; this.setLLM({}); }
  /** true when a remote/local model is configured (a key, or a non-default local endpoint) */
  llmReady() { const e = this.llm.endpoint || ''; return !!this.llm.key || (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(e)); }
  async llmChat(messages, {json = true, maxTokens = 400} = {}) {
    const body = {model: this.llm.model, messages, temperature: 0.85, max_completion_tokens: maxTokens};
    if (json) body.response_format = {type: 'json_object'};
    if (/gpt-oss/.test(this.llm.model)) body.reasoning_effort = 'low';
    const headers = {'Content-Type': 'application/json'}; if (this.llm.key) headers.Authorization = 'Bearer ' + this.llm.key;
    let res = await fetch(this.llm.endpoint, {method: 'POST', headers, body: JSON.stringify(body)});
    if (res.status === 400 && json) { delete body.response_format; res = await fetch(this.llm.endpoint, {method: 'POST', headers, body: JSON.stringify(body)}); }
    if (!res.ok) { let msg = res.status + ''; try { msg = (await res.json()).error?.message || msg; } catch (e) {} throw new Error(msg); }
    const d = await res.json(); return (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
  }
}
