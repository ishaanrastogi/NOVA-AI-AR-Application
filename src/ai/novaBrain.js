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
    this.amer = Object.keys(knowledge.american || {});
    this.mem = this._load();
    this.llm = this._loadLLM();
  }

  /* ---------------------------------------------------------------- memory */
  _blank() { return {name: '', city: '', turns: [], topics: [], moods: [], seen: [], waves: 0, lastTopic: '', style: 'default', updated: 0}; }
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
    if (m.style === 'in') parts.push('They are writing in Indian English / Hinglish right now; mirror it lightly and naturally (yaar, scene, chill), never forced or stereotyped.');
    else if (m.style === 'us') parts.push('They are writing in casual American English right now; match it with natural American phrasing and humour.');
    return parts.join(' ');
  }

  /* ---------------------------------------------------------------- offline engine */
  _style(text) {
    const words = text.toLowerCase().match(/[a-z']+/g) || [];
    const hits = words.filter(w => this.hing.has(w) && !['bro', 'chill', 'scene', 'tension'].includes(w)).length;
    const low = text.toLowerCase(), us = this.amer.filter(w => new RegExp('\\b' + w.replace(/'/g, "'") + '\\b').test(low)).length;
    if (hits >= 1 && hits >= us) this.mem.style = 'in';
    else if (us >= 1) this.mem.style = 'us';
    else if (words.length > 6 && this.mem.style !== 'default' && Math.random() < 0.12) this.mem.style = 'default';   // drift back to neutral English
    return this.mem.style;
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
    if (style === 'us' && r.us && Math.random() < 0.7) return pick(r.us);
    return pick(r[fallbackKey] || r.default);
  }
  _cities(low) {
    const C = this.k.cities || {}, out = [];
    for (const name of Object.keys(C)) if (new RegExp('\\b' + name + '\\b').test(low)) { const key = C[name].alias || name; if (!out.includes(key)) out.push(key); }
    return out;
  }
  _titleCase(s) { return s.replace(/\b\w/g, c => c.toUpperCase()); }
  /** questions about the live world: traffic (tips + live map link), weather (live data via the app), news/scores (honest) */
  _live(low) {
    const C = this.k.cities || {}, cities = this._cities(low);
    if (cities.length) { this.mem.city = cities[cities.length - 1]; this.save(); }
    if (/\b(traffic|jam|congestion|commute)\b/.test(low) && /\b(conditions?|update|status|right now|currently|how is|how's|hows|give me|check|live|tell me|what's the|whats the|any)\b|\?\s*$/.test(low)) {
      const cs = cities.length ? cities : (this.mem.city ? [this.mem.city] : []);
      const tips = cs.map(c => C[c] && C[c].tip).filter(Boolean);
      let link = null;
      if (cs.length >= 2) link = {label: `Live traffic: ${this._titleCase(cs[0])} → ${this._titleCase(cs[1])}`, url: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cs[0])}&destination=${encodeURIComponent(cs[1])}&travelmode=driving`};
      else if (cs.length === 1 && C[cs[0]].lat) link = {label: `Live traffic map: ${this._titleCase(cs[0])}`, url: `https://www.google.com/maps/@?api=1&map_action=map&center=${C[cs[0]].lat},${C[cs[0]].lon}&zoom=12&layer=traffic`};
      const head = 'I can’t see live traffic myself, but here’s what usually happens' + (cs.length ? '' : ' — tell me which city and I’ll be more specific') + '. ';
      return {say: head + (tips.join(' ') || 'Peak hours in most cities are about 8:30–11 am and 5:30–9 pm.') + (link ? ' Tap the link for live traffic right now.' : ''), intent: 'traffic', topic: 'commute', link};
    }
    if (/\b(weather|temperature|forecast|how hot|how cold|is it raining|will it rain|humid)\b/.test(low)) return {say: '', intent: 'weather', topic: 'weather', city: cities[0] || this.mem.city || ''};
    if (/\b(latest news|news today|headlines|live score|match score|who won|stock price|share price|bitcoin price|exchange rate|sensex|nifty)\b/.test(low))
      return {say: 'I can’t check live news, scores or prices from here, so I don’t want to guess. Ask me about anything else — or connect my AI brain in Menu and I’ll be sharper.', intent: 'live_unavailable'};
    return null;
  }
  _opinion(low) {
    const m = low.match(/(?:what do (?:you|u) think (?:of|about)|how do (?:you|u) feel about|do (?:you|u) like|thoughts on|your opinion (?:on|of|about)|what about)\s+(?:an?\s+|the\s+|some\s+)?([a-z][a-z \-]{1,32}?)\s*(?:\?|!|\.|$|\s+(?:nova|yaar|bro|though)\b)/);
    if (!m) return null;
    const thing = m[1].trim(), O = this.k.opinions || {};
    const keys = [thing, thing.replace(/(es|s)$/, ''), thing.split(' ').pop(), thing.split(' ').pop().replace(/(es|s)$/, '')];
    for (const k of keys) if (O[k]) return {say: O[k], intent: 'opinion', topic: k};
    const tpl = [`${this._titleCase(thing)}? I don’t know a ton about it, but I’m curious — what do you like about it?`, `Hmm, ${thing}. I haven’t made up my mind yet. Sell me on it?`, `${this._titleCase(thing)}… honestly, tell me your take first and I’ll tell you mine.`];
    this.noteTopic(thing.split(' ').pop());
    return {say: pick(tpl), intent: 'opinion', topic: thing};
  }
  _echo(t, low, mood, style) {
    const STOP = new Set('i me my you your u ur we our is am are was were be been do does did have has had a an the and or but so to of in on at for with about this that it its just really very can could would should will what why how who when where which there here not no yes ok okay hmm nova yaar bro hai ho kya hi hey please pls tell me something today yesterday tomorrow tonight morning evening night week new old bought got get went saw made make feel felt think thought want wanted need like liked love loved know said told went going gonna wanna kinda lot'.split(' '));
    const words = (low.match(/[a-z']+/g) || []).filter(w => w.length > 2 && !STOP.has(w));
    const isQ = /\?\s*$/.test(t) || /^(what|why|how|who|when|where|which|is|are|can|could|should|would|do|does|did)\b/.test(low);
    if (isQ) return {say: pick([
      `Good question${words.length ? ' about ' + words.slice(-2).join(' ') : ''}. My offline brain doesn’t have a solid answer, and I don’t want to make one up. Connect my AI brain in Menu → Interaction & Brain and I’ll answer properly — or tell me what you think?`,
      `I’m not sure${words.length ? ' about ' + words.slice(-2).join(' ') : ''}, and I’d rather be honest than guess. What’s your take?`]), intent: 'unknown_q'};
    if (words.length) { const kw = words[words.length - 1]; this.noteTopic(words[words.length - 1]);
      return {say: pick([`${this._titleCase(kw)}, huh? Tell me more — what's the story there?`, `Wait, ${kw}? I want details.`, style === 'in' ? `Accha, ${kw}? Aur batao, yaar.` : `Okay, ${kw} — how do you feel about it?`]), intent: 'echo'}; }
    return null;
  }
  /** offline reply: returns {say, intent, topic, link?, city?} */
  offline(text, mood = 'flirty') {
    const t = String(text || '').trim(); if (!t) return {say: '', intent: null};
    const style = this._style(t), low = t.toLowerCase();
    if (/\b(twerk|lap ?dance|strip(tease)?|grind on|booty)\b/.test(low)) return {say: pick(this.k.decline_moves), intent: 'decline'};
    const live = this._live(low); if (live) { if (live.topic) this.noteTopic(live.topic); return live; }
    const op = this._opinion(low); if (op) return op;
    let best = null, bestScore = 0;
    for (const it of this.intents) {
      let s = 0, m = null;
      for (const re of it.re) { const mm = t.match(re); if (mm) { s += 1 + mm[0].length / 40; m = m || mm; } }
      if (s > bestScore) { bestScore = s; best = {it, m}; }
    }
    const ctx = {};
    if (!best) {
      const ec = this._echo(t, low, mood, style); if (ec) return ec;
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
