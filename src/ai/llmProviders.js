/* NOVA · multi-provider LLM adapter with streaming.
   Keys stay in this browser (localStorage) and are sent only to the provider you pick.
   The built-in offline brain stays the zero-setup default. */
const STORE = 'nova.llm.v2';

export const PROVIDERS = {
  offline: {label: 'Built-in (offline)', kind: 'none', needsKey: false},
  groq:    {label: 'Groq', kind: 'openai', endpoint: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-20b', needsKey: true, keyHint: 'gsk_…', tokens: 'max_completion_tokens'},
  openai:  {label: 'OpenAI', kind: 'openai', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'chat-latest', needsKey: true, keyHint: 'sk-…', tokens: 'max_completion_tokens', noTemp: true},
  gemini:  {label: 'Google Gemini', kind: 'gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-flash-latest', needsKey: true, keyHint: 'AIza…'},
  claude:  {label: 'Anthropic Claude', kind: 'anthropic', endpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-haiku-5-5', needsKey: true, keyHint: 'sk-ant-…'},
  ollama:  {label: 'Ollama (this computer)', kind: 'openai', endpoint: 'http://localhost:11434/v1/chat/completions', model: 'llama3.2', needsKey: false, tokens: 'max_tokens'},
  custom:  {label: 'Custom (OpenAI-compatible)', kind: 'openai', endpoint: '', model: '', needsKey: false, tokens: 'max_tokens'},
};

export class LLM {
  constructor() { this.cfg = this._load(); }
  _load() {
    let c = {provider: 'offline', keys: {}, models: {}, endpoints: {}};
    try { Object.assign(c, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) {}
    // migrate the older single-provider settings (v1: endpoint/key/model)
    try {
      const v1 = JSON.parse(localStorage.getItem('nova.llm.v1') || 'null');
      if (v1 && !c.migrated) {
        const isGroq = !v1.endpoint || /api\.groq\.com/.test(v1.endpoint);
        const p = isGroq ? 'groq' : /localhost:11434/.test(v1.endpoint) ? 'ollama' : 'custom';
        if (v1.key) c.keys[p] = v1.key;
        if (v1.model) c.models[p] = v1.model;
        if (!isGroq) c.endpoints[p] = v1.endpoint;
        if (v1.key || p !== 'groq') c.provider = p;
        c.migrated = true;
      }
      const old = localStorage.getItem('nova.groqKey');
      if (old && !c.keys.groq) { c.keys.groq = old; if (c.provider === 'offline') c.provider = 'groq'; }
    } catch (e) {}
    return c;
  }
  save() { try { localStorage.setItem(STORE, JSON.stringify(this.cfg)); } catch (e) {} }
  get provider() { return this.cfg.provider; }
  info(p = this.cfg.provider) { return PROVIDERS[p] || PROVIDERS.offline; }
  model(p = this.cfg.provider) { return this.cfg.models[p] || this.info(p).model || ''; }
  endpoint(p = this.cfg.provider) { return this.cfg.endpoints[p] || this.info(p).endpoint || ''; }
  key(p = this.cfg.provider) { return this.cfg.keys[p] || ''; }
  set(p, {key, model, endpoint} = {}) {
    if (!PROVIDERS[p]) return;
    this.cfg.provider = p;
    if (key !== undefined) { if (key) this.cfg.keys[p] = key; else delete this.cfg.keys[p]; }
    if (model !== undefined) { if (model) this.cfg.models[p] = model; else delete this.cfg.models[p]; }
    if (endpoint !== undefined) { if (endpoint) this.cfg.endpoints[p] = endpoint; else delete this.cfg.endpoints[p]; }
    this.save();
  }
  forget(p = this.cfg.provider) { delete this.cfg.keys[p]; this.save(); }
  forgetAll() { this.cfg = {provider: 'offline', keys: {}, models: {}, endpoints: {}, migrated: true}; this.save(); try { localStorage.removeItem('nova.llm.v1'); localStorage.removeItem('nova.groqKey'); } catch (e) {} }
  ready() {
    const p = this.cfg.provider, i = this.info(p);
    if (i.kind === 'none') return false;
    if (i.needsKey) return !!this.key(p);
    return !!this.endpoint(p) && !!this.model(p);
  }

  /** Streams a reply. messages: [{role:'user'|'assistant', content}], system: string.
      onToken(textSoFar, delta) fires as text arrives; resolves with the full text. */
  async chat({system, messages, onToken, maxTokens = 700, signal}) {
    const p = this.cfg.provider, i = this.info(p);
    if (i.kind === 'none') throw new Error('offline');
    const req = i.kind === 'gemini' ? this._gemini(system, messages, maxTokens)
      : i.kind === 'anthropic' ? this._anthropic(system, messages, maxTokens)
      : this._openai(system, messages, maxTokens, i);
    let res;
    try { res = await fetch(req.url, {method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal}); }
    catch (e) { const er = new Error(p === 'ollama' ? 'ollama-unreachable' : 'network'); er.status = 0; throw er; }
    if (!res.ok) {
      let msg = String(res.status);
      try { const j = await res.json(); msg = (j.error && (j.error.message || j.error.type)) || j.message || msg; } catch (e) {}
      const er = new Error(msg); er.status = res.status; throw er;
    }
    let full = '';
    const push = d => { if (!d) return; full += d; if (onToken) onToken(full, d); };
    if (!res.body || !res.body.getReader) { push(req.pick(await res.json())); return full; }
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const {value, done} = await reader.read(); if (done) break;
      buf += dec.decode(value, {stream: true});
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim(); if (!data || data === '[DONE]') continue;
        try { push(req.delta(JSON.parse(data))); } catch (e) {}
      }
    }
    return full;
  }
  _openai(system, messages, maxTokens, i) {
    const headers = {'Content-Type': 'application/json'}, k = this.key();
    if (k) headers.Authorization = 'Bearer ' + k;
    const body = {model: this.model(), stream: true, messages: [{role: 'system', content: system}, ...messages]};
    body[i.tokens || 'max_tokens'] = maxTokens;
    if (!i.noTemp) body.temperature = 0.85;
    if (/gpt-oss/.test(body.model)) body.reasoning_effort = 'low';
    return {url: this.endpoint(), headers, body,
      delta: j => j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content,
      pick: j => j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content};
  }
  _gemini(system, messages, maxTokens) {
    const contents = [];
    for (const m of messages) { const role = m.role === 'assistant' ? 'model' : 'user';   // alternate turns, starting with the user
      if (!contents.length && role === 'model') continue;
      const last = contents[contents.length - 1]; if (last && last.role === role) last.parts[0].text += '\n' + m.content; else contents.push({role, parts: [{text: m.content}]}); }
    const text = j => ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('');
    return {url: `${this.endpoint()}/models/${encodeURIComponent(this.model())}:streamGenerateContent?alt=sse`,
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': this.key()},
      body: {systemInstruction: {parts: [{text: system}]}, contents, generationConfig: {temperature: 0.85, maxOutputTokens: maxTokens}},
      delta: text, pick: j => text(Array.isArray(j) ? j[0] : j)};
  }
  _anthropic(system, messages, maxTokens) {
    const msgs = []; for (const m of messages) {          // Claude wants strictly alternating turns, starting with the user
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (!msgs.length && role === 'assistant') continue;
      if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.content; else msgs.push({role, content: m.content});
    }
    return {url: this.endpoint(),
      headers: {'Content-Type': 'application/json', 'x-api-key': this.key(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'},
      body: {model: this.model(), system, messages: msgs, max_tokens: maxTokens, stream: true},
      delta: j => j.type === 'content_block_delta' && j.delta ? j.delta.text : '',
      pick: j => ((j.content || []).map(c => c.text || '').join(''))};
  }
}
