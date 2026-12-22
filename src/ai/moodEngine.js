/* Mood engine: weighted evidence from chat text, voice transcripts and face blendshapes,
   smoothed with exponential decay + hysteresis (confidence threshold, margin, minimum hold). */

// what NOVA does in response to what she reads in the user (Auto mode only picks everyday moods)
const CAT_TO_MOOD = {sad: 'empathy', stress: 'sympathy', tired: 'sympathy', loss: 'sympathy', angry: 'empathy', happy: 'happy', laugh: 'happy', surprised: 'happy', playful: 'flirty', affection: 'flirty'};
export const AUTO_MOODS = ['flirty', 'happy', 'empathy', 'sympathy'];
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;

export class MoodEngine {
  constructor(lexicon, {threshold = 0.5, margin = 0.12, holdSec = 9, halfLifeSec = 14, rest = 'flirty'} = {}) {
    this.lex = Object.entries(lexicon).map(([cat, v]) => ({cat, w: v.w, words: v.words.map(w => w.toLowerCase())}));
    this.score = {}; for (const m of AUTO_MOODS) this.score[m] = 0;
    this.cfg = {threshold, margin, holdSec, halfLifeSec, rest};
    this.current = rest; this.since = 0; this.auto = true; this.listeners = [];
    this.face = {ema: {happy: 0, sad: 0, surprised: 0, stressed: 0, playful: 0}, blinkStart: 0, longBlinks: 0, lastEvent: {}};
    this.lastUserCat = null;
  }
  on(fn) { this.listeners.push(fn); }
  _emit(ev) { for (const f of this.listeners) try { f(ev); } catch (e) { console.warn(e); } }
  setAuto(on) { this.auto = !!on; this.since = performance.now() / 1000; }
  force(mood) { this.current = mood; this.since = performance.now() / 1000; }

  /** score a message (chat or voice); returns the strongest user category found */
  scoreText(text, source = 'chat') {
    const t = ' ' + String(text || '').toLowerCase() + ' ';
    const found = {};
    for (const {cat, w, words} of this.lex) {
      let s = 0; for (const word of words) if (t.includes(word)) s += word.length > 4 ? 1 : 0.7;
      if (s) found[cat] = Math.min(1.5, s) * w;
    }
    // negation flips a positive into a mild negative ("not happy", "not great")
    if (/\b(not|n't|nahi|never)\s+(so\s+)?(happy|good|great|okay|ok|fine|mast)/.test(t)) { delete found.happy; found.sad = Math.max(found.sad || 0, 0.9); }
    if (/!{2,}|\b(yay|woo+|lets go|let's go)\b/.test(t)) found.happy = (found.happy || 0) + 0.4;
    const weight = source === 'voice' ? 0.9 : 1.0;
    let top = null, topV = 0;
    for (const [cat, v] of Object.entries(found)) {
      const mood = CAT_TO_MOOD[cat]; if (!mood) continue;
      this.score[mood] = clamp01(this.score[mood] + v * 0.55 * weight);
      if (v > topV) { topV = v; top = cat; }
    }
    if (top) this.lastUserCat = top;
    return top;
  }

  /** score a MediaPipe face-blendshape snapshot (call at ~10–15 Hz) */
  scoreFace(bs, now = performance.now()) {
    const g = k => bs[k] || 0, avg = (a, b) => (g(a) + g(b)) / 2;
    const blink = avg('eyeBlinkLeft', 'eyeBlinkRight');
    if (blink > 0.6) { if (!this.face.blinkStart) this.face.blinkStart = now; }
    else { if (this.face.blinkStart && now - this.face.blinkStart > 450) this.face.longBlinks = Math.min(5, this.face.longBlinks + 1); this.face.blinkStart = 0; this.face.longBlinks *= 0.995; }
    const raw = {
      happy: 0.7 * avg('mouthSmileLeft', 'mouthSmileRight') + 0.3 * avg('cheekSquintLeft', 'cheekSquintRight') * 1.6,
      sad: 0.5 * avg('mouthFrownLeft', 'mouthFrownRight') * 2.2 + 0.3 * g('browInnerUp') + 0.2 * avg('eyeLookDownLeft', 'eyeLookDownRight') * 1.5,
      surprised: 0.4 * avg('eyeWideLeft', 'eyeWideRight') * 2 + 0.3 * avg('browOuterUpLeft', 'browOuterUpRight') * 1.5 + 0.3 * g('jawOpen') * 1.4,
      stressed: 0.5 * avg('browDownLeft', 'browDownRight') * 1.8 + 0.3 * avg('noseSneerLeft', 'noseSneerRight') * 2.5 + 0.2 * Math.min(1, this.face.longBlinks / 3 + avg('eyeSquintLeft', 'eyeSquintRight')),
      playful: (Math.abs(g('eyeBlinkLeft') - g('eyeBlinkRight')) > 0.45 ? 0.6 : 0) + 0.4 * Math.abs(g('mouthSmileLeft') - g('mouthSmileRight')) * 2.5,
    };
    const ema = this.face.ema;
    for (const k in raw) ema[k] = ema[k] * 0.82 + clamp01(raw[k]) * 0.18;
    // face evidence nudges the mood scores continuously (weaker than words)
    const map = {happy: 'happy', sad: 'empathy', stressed: 'sympathy', playful: 'flirty', surprised: 'happy'};
    for (const k in ema) if (ema[k] > 0.35) this.score[map[k]] = clamp01(this.score[map[k]] + (ema[k] - 0.35) * 0.05);
    // one-off reactions, debounced per kind
    for (const k in ema) {
      const hi = {happy: 0.55, sad: 0.42, surprised: 0.5, stressed: 0.45, playful: 0.5}[k];
      if (ema[k] > hi && now - (this.face.lastEvent[k] || -1e9) > 45000) { this.face.lastEvent[k] = now; this._emit({type: 'face', kind: k, score: ema[k]}); }
    }
    return ema;
  }

  /** advance decay + decide; call every frame with dt in seconds */
  update(dt) {
    const k = Math.pow(0.5, dt / this.cfg.halfLifeSec);
    for (const m in this.score) this.score[m] *= k;
    if (!this.auto) return this.current;
    const now = performance.now() / 1000;
    let best = this.cfg.rest, bv = 0;
    for (const [m, v] of Object.entries(this.score)) if (v > bv) { bv = v; best = m; }
    const curV = this.score[this.current] || 0;
    if (best !== this.current && now - this.since > this.cfg.holdSec) {
      if (bv > this.cfg.threshold && bv - curV > this.cfg.margin) this._switch(best, bv);
      else if (bv < 0.12 && this.current !== this.cfg.rest && now - this.since > this.cfg.holdSec * 3) this._switch(this.cfg.rest, 0);   // calm drift back to resting mood
    }
    return this.current;
  }
  _switch(m, conf) { const from = this.current; this.current = m; this.since = performance.now() / 1000; this._emit({type: 'mood', from, to: m, conf, cause: this.lastUserCat}); }
}
