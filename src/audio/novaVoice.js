/* NOVA voice: tiered human-sounding TTS with mood prosody, natural pauses, instant interruption
   and audio-reactive lip-sync levels.
   Tier 1: ElevenLabs streaming (user's own key)  ·  Tier 2: OpenAI speech (user's own key)
   Tier 3 (no key): the best natural/neural voice already installed on the device — never the blind OS default. */

const KEY = 'nova.voice.v1';
const DEFAULTS = {engine: 'auto', accent: 'auto', elevenKey: '', elevenVoiceUS: '', elevenVoiceIN: '', elevenModel: 'eleven_flash_v2_5',
  openaiKey: '', openaiVoice: 'nova', openaiModel: 'gpt-4o-mini-tts', browserVoice: ''};

// mood → delivery. rate/pitch for browser voices; stability/style/speed for ElevenLabs; a short direction for OpenAI
const PROSODY = {
  happy:    {rate: 1.07, pitch: 1.10, stab: 0.35, style: 0.45, speed: 1.05, dir: 'Bright, warm and lively, smiling while speaking.'},
  flirty:   {rate: 0.95, pitch: 1.03, stab: 0.48, style: 0.35, speed: 0.96, dir: 'Calm, close and playful, with soft trailing endings.'},
  seduced:  {rate: 0.90, pitch: 0.98, stab: 0.55, style: 0.30, speed: 0.92, dir: 'Slow, low and intimate, unhurried.'},
  lingerie: {rate: 0.93, pitch: 1.00, stab: 0.52, style: 0.32, speed: 0.94, dir: 'Confident, calm and close.'},
  empathy:  {rate: 0.92, pitch: 1.00, stab: 0.62, style: 0.18, speed: 0.92, dir: 'Gentle, attentive and validating, with small pauses.'},
  sympathy: {rate: 0.86, pitch: 0.97, stab: 0.66, style: 0.12, speed: 0.88, dir: 'Soft, slow and comforting, low energy, reassuring.'},
  sad:      {rate: 0.86, pitch: 0.93, stab: 0.62, style: 0.15, speed: 0.88, dir: 'Quiet and a little subdued.'},
};
const FEMALE_HINT = /(aria|jenny|ava|samantha|allison|susan|zira|michelle|emma|sonia|libby|serena|kate|neerja|heera|swara|ananya|kajal|aditi|raveena|google us english|google uk english female|google हिन्दी|female|natasha|olivia|nova|shimmer|joanna|salli|kimberly|ivy|kendra)/i;
const MALE_HINT = /(david|mark|daniel|alex|fred|george|guy|ryan|ravi|prabhat|hemant|madhur|james|thomas|eric|christopher|roger|brian|male)/i;
const QUALITY_HINT = /(natural|neural|online|enhanced|premium|siri|google)/i;

export function prepareText(t) {
  return String(t || '')
    .replace(/https?:\/\/\S+/g, 'the link')
    .replace(/```[\s\S]*?```/g, ' (code in the chat) ')
    .replace(/[*_`#>~|]+/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\be\.g\./gi, 'for example').replace(/\bi\.e\./gi, 'that is').replace(/\betc\./gi, 'et cetera').replace(/\bvs\.?\b/gi, 'versus')
    .replace(/\bapprox\.?\b/gi, 'approximately').replace(/(\d)\s?°C\b/g, '$1 degrees').replace(/(\d)\s?%/g, '$1 percent').replace(/\s&\s/g, ' and ')
    .replace(/(\d)\s?[–-]\s?(\d)/g, '$1 to $2')                       // ranges: "16–30" → "16 to 30"
    .replace(/\s*(—|–)\s*/g, ', ')                                    // dashes become a breath
    .replace(/\.{3,}|…/g, '… ')                                       // ellipses keep a real pause
    .replace(/\b(hmm+|oh|wait|you know|well|okay so|arre|accha)\b,?/gi, (m, w) => w + ',')   // fillers get a micro-pause
    .replace(/\s{2,}/g, ' ').trim();
}

export class NovaVoice {
  constructor(hooks = {}) {
    this.hooks = hooks;                // {onStart, onEnd, onError}
    this.cfg = this._load();
    this.ctx = null; this.analyser = null; this.audio = null; this.abort = null;
    this.speaking = false; this.synthLevel = 0; this.boundaryT = 0; this.wordRound = 0; this.engineUsed = 'none'; this.lastError = '';
    this._bufT = new Uint8Array(512); this._bufF = new Uint8Array(256);
    if ('speechSynthesis' in window) { this._voices(); speechSynthesis.onvoiceschanged = () => this._voices(); }
  }
  _load() { try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return {...DEFAULTS}; } }
  save(o) { Object.assign(this.cfg, o); try { localStorage.setItem(KEY, JSON.stringify(this.cfg)); } catch (e) {} }
  clearKeys() { this.save({elevenKey: '', openaiKey: ''}); }
  _voices() { this.voices = speechSynthesis.getVoices(); return this.voices; }

  /** which engine will actually speak, given the keys on this device */
  engine() {
    const c = this.cfg;
    if (c.engine === 'eleven' || (c.engine === 'auto' && c.elevenKey)) if (c.elevenKey && (c.elevenVoiceUS || c.elevenVoiceIN)) return 'eleven';
    if (c.engine === 'openai' || (c.engine === 'auto' && c.openaiKey)) if (c.openaiKey) return 'openai';
    return 'browser';
  }
  accentFor(style) { const a = this.cfg.accent; return a === 'auto' ? (style === 'in' ? 'in' : 'us') : a; }

  /** pick the most human voice on this device for an accent (us / in / uk) */
  pickBrowserVoice(accent = 'us') {
    const vs = this.voices && this.voices.length ? this.voices : this._voices() || [];
    if (this.cfg.browserVoice) { const v = vs.find(x => x.name === this.cfg.browserVoice); if (v) return v; }
    const lang = {us: 'en-US', in: 'en-IN', uk: 'en-GB'}[accent] || 'en-US';
    let best = null, bs = -1e9;
    for (const v of vs) {
      if (!/^en/i.test(v.lang) && !(accent === 'in' && /^hi/i.test(v.lang))) continue;
      let s = 0;
      if (v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) s += 50; else if (/^en/i.test(v.lang)) s += 10;
      if (QUALITY_HINT.test(v.name)) s += 30;
      if (FEMALE_HINT.test(v.name)) s += 25; if (MALE_HINT.test(v.name)) s -= 40;
      if (/compact|espeak|robot/i.test(v.name)) s -= 60;
      if (!v.localService) s += 5;                                     // cloud "online" voices are usually the most natural
      if (s > bs) { bs = s; best = v; }
    }
    return best;
  }
  listBrowserVoices() { return (this.voices || this._voices() || []).filter(v => /^en|^hi/i.test(v.lang)).map(v => ({name: v.name, lang: v.lang, natural: QUALITY_HINT.test(v.name)})); }

  _ensureAudio() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC();
      this.audio = new Audio(); this.audio.crossOrigin = 'anonymous'; this.audio.preload = 'auto';
      const src = this.ctx.createMediaElementSource(this.audio);
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0.55;
      src.connect(this.analyser); this.analyser.connect(this.ctx.destination);
      this.audio.addEventListener('ended', () => this._done());
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  /** unlock audio on the first user gesture (mobile browsers require it) */
  unlock() { try { this._ensureAudio(); } catch (e) {} }

  /** lip-sync drive: {level 0..1 (loudness), mid 0..1 (vowel energy)} — real audio when streaming, word-boundary pulses for device voices */
  levels() {
    if (!this.speaking) return {level: 0, mid: 0, round: 0};
    if (this.engineUsed !== 'browser' && this.analyser) {
      this.analyser.getByteTimeDomainData(this._bufT); let sum = 0;
      for (let i = 0; i < this._bufT.length; i++) { const v = (this._bufT[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / this._bufT.length);
      this.analyser.getByteFrequencyData(this._bufF); let mid = 0; for (let i = 6; i < 40; i++) mid += this._bufF[i]; mid /= 34 * 255;
      // rounded vowels (oo / oh / w) keep their energy low with weak upper formants: low-band dominance drives the lip funnel
      let lo = 0, hi = 0; for (let i = 2; i < 10; i++) lo += this._bufF[i]; for (let i = 18; i < 60; i++) hi += this._bufF[i]; lo /= 8 * 255; hi /= 42 * 255;
      const round = rms > 0.02 ? Math.max(0, Math.min(1, (lo - hi * 2.2) * 2.4)) : 0;
      return {level: Math.min(1, rms * 4.2), mid: Math.min(1, mid * 1.6), round};
    }
    // device voices expose no audio stream: drive the mouth from word-boundary events with a syllable-rate flutter
    const since = (performance.now() - this.boundaryT) / 1000, env = Math.exp(-since * 5.5);
    const flutter = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 1000 * 13.5));
    return {level: Math.min(1, (0.25 + 0.75 * env) * flutter * 0.75), mid: 0.4 * env, round: this.wordRound * env};
  }

  stop() {
    if (this.abort) { try { this.abort.abort(); } catch (e) {} this.abort = null; }
    if (this.audio) { try { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); } catch (e) {} }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (this.speaking) this._done();
  }
  _start(engine) { this.speaking = true; this.engineUsed = engine; this.hooks.onStart && this.hooks.onStart(engine); }
  _done() { if (!this.speaking) return; this.speaking = false; this.hooks.onEnd && this.hooks.onEnd(); }

  /** speak text; {mood, style ('in' | 'default'), muted} */
  async speak(text, {mood = 'flirty', style = 'default'} = {}) {
    this.stop();
    const clean = prepareText(text); if (!clean) return;
    const pros = PROSODY[mood] || PROSODY.flirty, accent = this.accentFor(style), eng = this.engine();
    try {
      if (eng === 'eleven') return await this._eleven(clean, pros, accent);
      if (eng === 'openai') return await this._openai(clean, pros, accent);
    } catch (e) {
      if (e.name === 'AbortError') return;                             // interrupted on purpose
      this.lastError = e.message || String(e); this.hooks.onError && this.hooks.onError(eng, this.lastError);
    }
    return this._browser(clean, pros, accent);                         // graceful fallback, never silent
  }

  async _playStream(res, engine, mime = 'audio/mpeg') {
    this._ensureAudio();
    const canStream = window.MediaSource && MediaSource.isTypeSupported(mime) && res.body;
    if (canStream) {                                                   // start playing as soon as the first chunk arrives
      const ms = new MediaSource(), url = URL.createObjectURL(ms); this.audio.src = url;
      await new Promise(r => ms.addEventListener('sourceopen', r, {once: true}));
      const sb = ms.addSourceBuffer(mime), rd = res.body.getReader(); let started = false;
      const append = c => new Promise((ok, bad) => { sb.addEventListener('updateend', ok, {once: true}); sb.addEventListener('error', bad, {once: true}); sb.appendBuffer(c); });
      for (;;) {
        const {done, value} = await rd.read(); if (done) break;
        await append(value);
        if (!started) { started = true; this._start(engine); this.audio.play().catch(() => {}); }
      }
      if (ms.readyState === 'open') try { ms.endOfStream(); } catch (e) {}
      if (!started) this._done();
    } else {
      const blob = await res.blob(); this.audio.src = URL.createObjectURL(blob);
      this._start(engine); await this.audio.play();
    }
  }

  async _eleven(text, p, accent) {
    const c = this.cfg, voice = (accent === 'in' ? c.elevenVoiceIN : c.elevenVoiceUS) || c.elevenVoiceUS || c.elevenVoiceIN;
    this.abort = new AbortController();
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=mp3_44100_128&optimize_streaming_latency=3`, {
      method: 'POST', signal: this.abort.signal, headers: {'xi-api-key': c.elevenKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg'},
      body: JSON.stringify({text, model_id: c.elevenModel || 'eleven_flash_v2_5', voice_settings: {stability: p.stab, similarity_boost: 0.8, style: p.style, use_speaker_boost: true, speed: p.speed}})});
    if (!res.ok) { let m = 'ElevenLabs ' + res.status; try { const j = await res.json(); m = (j.detail && (j.detail.message || j.detail.status)) || m; } catch (e) {} throw new Error(m); }
    await this._playStream(res, 'eleven');
  }

  async _openai(text, p, accent) {
    const c = this.cfg; this.abort = new AbortController();
    const accentDir = {in: ' Speak with a natural, warm Indian English accent; pronounce Hinglish words naturally.', us: ' Speak in natural, warm American English.', uk: ' Speak in natural British English.'}[accent] || '';
    const body = {model: c.openaiModel || 'gpt-4o-mini-tts', voice: c.openaiVoice || 'nova', input: text, response_format: 'mp3', speed: p.speed};
    if (/gpt-4o/.test(body.model)) body.instructions = p.dir + accentDir;
    const res = await fetch('https://api.openai.com/v1/audio/speech', {method: 'POST', signal: this.abort.signal,
      headers: {Authorization: 'Bearer ' + c.openaiKey, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    if (!res.ok) { let m = 'OpenAI ' + res.status; try { m = (await res.json()).error?.message || m; } catch (e) {} throw new Error(m); }
    await this._playStream(res, 'openai');
  }

  _browser(text, p, accent) {
    if (!('speechSynthesis' in window)) { this._start('browser'); setTimeout(() => this._done(), Math.min(4000, 55 * text.length)); return; }
    const v = this.pickBrowserVoice(accent);
    // speak sentence by sentence so pauses land where a person would breathe
    const parts = text.match(/[^.!?…]+[.!?…]*\s*/g) || [text];
    this._start('browser'); let i = 0;
    const next = () => {
      if (!this.speaking) return;
      if (i >= parts.length) return this._done();
      const u = new SpeechSynthesisUtterance(parts[i++].trim()); if (v) { u.voice = v; u.lang = v.lang; }
      const q = /\?\s*$/.test(u.text) ? 1.04 : 1;                     // slight lift on questions
      u.rate = p.rate; u.pitch = p.pitch * q; u.volume = 1;
      u.onboundary = e => { this.boundaryT = performance.now(); const w = (u.text || '').slice(e.charIndex || 0).match(/^[\w']+/); this.wordRound = w && /oo|ou|ow|o(?![aeiy])|u|w/i.test(w[0]) ? 0.7 : 0; };
      u.onstart = () => { this.boundaryT = performance.now(); };
      u.onend = () => setTimeout(next, /…\s*$/.test(u.text) ? 260 : 90);
      u.onerror = () => next();
      speechSynthesis.speak(u);
    };
    next();
  }
}
