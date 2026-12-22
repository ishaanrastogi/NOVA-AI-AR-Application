/* NOVA biomechanics: planted-foot leg IK and phase-based, eased motion curves.
   Everything is time-based (seconds), so it looks the same at 60 Hz and 120 Hz. */

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const easeInOutCubic = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOutCubic = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInCubic = t => Math.pow(clamp(t, 0, 1), 3);
export const easeOutBack = (t, s = 1.4) => { t = clamp(t, 0, 1) - 1; return t * t * ((s + 1) * t + s) + 1; };
/** local progress of u inside [a, b] */
export const seg = (u, a, b) => clamp((u - a) / (b - a), 0, 1);

/* ------------------------------------------------------------------ leg IK
   Two-bone analytic IK on thigh (upperleg01) + shin (lowerleg01) toward an ankle target,
   knee bending toward a forward pole; the foot is then counter-rotated to stay flat (or rolled onto the ball). */
export function makeLegIK(T, root, bones) {
  const V = () => new T.Vector3(), Q = () => new T.Quaternion();
  const legs = {};
  root.updateMatrixWorld(true);
  for (const n of ['L', 'R']) {
    const th = bones('upperleg01.' + n), sh = bones('lowerleg01.' + n), ft = bones('foot.' + n);
    if (!th || !sh || !ft) return null;
    const toes = []; ft.traverse(o => { if (o.isBone && /^toe\d-1\./.test(o.name)) toes.push({b: o, lq: o.quaternion.clone()}); });
    const A = th.getWorldPosition(V()), B = sh.getWorldPosition(V()), C = ft.getWorldPosition(V());
    legs[n] = {th, sh, ft, toes, thLq: th.quaternion.clone(), shLq: sh.quaternion.clone(), ftLq: ft.quaternion.clone(),
      l1: A.distanceTo(B), l2: B.distanceTo(C),
      ankleRest: root.worldToLocal(C.clone()),                                  // root-space planted ankle position
      footRestQ: root.getWorldQuaternion(Q()).invert().multiply(ft.getWorldQuaternion(Q())),   // root-space foot orientation
      toeLen: 0.14};
  }
  const _a = V(), _b = V(), _c = V(), _t = V(), _k = V(), _d = V(), _p = V(), _q = Q(), _q2 = Q(), _pq = Q(), _wq = Q();
  function aimBone(bone, from, to, want) {         // rotate bone in world space so (to - from) points along want
    _d.subVectors(to, from).normalize(); _q.setFromUnitVectors(_d, want.clone().normalize());
    bone.getWorldQuaternion(_wq); bone.parent.getWorldQuaternion(_pq);
    bone.quaternion.copy(_pq.invert().multiply(_q.multiply(_wq))); bone.updateMatrixWorld(true);
  }
  /** opts[n] = {lift (m, root-space up), fwd (m), side (m), heel (0..1 roll onto the ball of the foot)} */
  function solve(opts = {}) {
    root.updateMatrixWorld(true);
    const rq = root.getWorldQuaternion(Q()), fwd = new T.Vector3(0, 0, 1).applyQuaternion(rq), up = new T.Vector3(0, 1, 0).applyQuaternion(rq);
    for (const n of ['L', 'R']) {
      const L = legs[n], o = opts[n] || {}, heel = clamp(o.heel || 0, 0, 1);
      L.th.quaternion.copy(L.thLq); L.sh.quaternion.copy(L.shLq); L.ft.quaternion.copy(L.ftLq); for (const t of L.toes) t.b.quaternion.copy(t.lq);
      L.th.updateMatrixWorld(true);
      // ankle target: planted rest position, raised when the heel rolls up onto the ball of the foot
      _t.copy(L.ankleRest); _t.y += (o.lift || 0) + heel * 0.045; _t.z += (o.fwd || 0) - heel * 0.012; _t.x += (o.side || 0);
      root.localToWorld(_t);
      L.th.getWorldPosition(_a);
      const dist = clamp(_a.distanceTo(_t), Math.abs(L.l1 - L.l2) + 1e-4, (L.l1 + L.l2) * 0.9995);
      _d.subVectors(_t, _a).normalize();
      // pole: knees point forward and very slightly out
      _p.copy(fwd).addScaledVector(_d, -fwd.dot(_d)).normalize();
      const a = (L.l1 * L.l1 - L.l2 * L.l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L.l1 * L.l1 - a * a));
      _k.copy(_a).addScaledVector(_d, a).addScaledVector(_p, h);
      L.sh.getWorldPosition(_b); aimBone(L.th, _a, _b, _k.clone().sub(_a));
      L.sh.getWorldPosition(_b); L.ft.getWorldPosition(_c); aimBone(L.sh, _b, _c, _t.clone().sub(_b));
      // foot: keep the rest orientation relative to the body (flat on the floor), then roll it onto the ball
      L.ft.parent.getWorldQuaternion(_pq);
      _wq.copy(rq).multiply(L.footRestQ);
      if (heel > 0) { const side = new T.Vector3().crossVectors(up, fwd).normalize(); _q2.setFromAxisAngle(side, heel * 0.55); _wq.premultiply(_q2); }
      L.ft.quaternion.copy(_pq.invert().multiply(_wq)); L.ft.updateMatrixWorld(true);
      // toes bend back to stay on the floor while the heel is up
      if (heel > 0) for (const t of L.toes) { t.b.quaternion.multiply(_q.setFromAxisAngle(new T.Vector3(1, 0, 0), -heel * 0.6)); t.b.updateMatrixWorld(true); }
    }
  }
  return {solve, legs};
}

/* ------------------------------------------------------------------ motion curves
   Each returns a pose layer: pelvis offsets (root-space metres / radians), spine/chest/head rotations,
   per-foot IK options, arm swing (-1 back .. +1 up), root lift (airborne), root yaw and head-spot yaw. */
export function blankLayer() {
  return {px: 0, py: 0, pz: 0, pyaw: 0, proll: 0, ppitch: 0, sx: 0, sz: 0, cx: 0, cy: 0, cz: 0, hx: 0, hy: 0, hz: 0,
    shrug: 0, arm: 0, armFlare: 0, lift: 0, yaw: 0, feet: {L: {lift: 0, heel: 0}, R: {lift: 0, heel: 0}}, exhale: 0};
}

/** realistic jump: anticipation crouch → hips-knees-ankles drive → apex tuck → toe-first landing → absorb → settle. u: 0..1 over `dur` */
export function jumpLayer(u, height = 0.24) {
  const o = blankLayer();
  const A = [0, 0.30], D = [0.30, 0.40], AIR = [0.40, 0.76], LAND = [0.76, 0.86], REC = [0.86, 1.0];
  if (u < A[1]) {                                   // anticipation: hips drop down and back, torso hinges, arms load back
    const k = easeInOutCubic(seg(u, ...A));
    o.py = -0.15 * k; o.pz = -0.035 * k; o.ppitch = 0.10 * k; o.sx = 0.18 * k; o.cx = 0.10 * k; o.hx = -0.08 * k; o.arm = -1.0 * k;
  } else if (u < D[1]) {                            // drive: explosive unfold hips → knees → ankles, arms swing up, toes push last
    const k = easeOutCubic(seg(u, ...D));
    o.py = lerp(-0.15, 0.01, k); o.pz = lerp(-0.035, 0, k); o.ppitch = lerp(0.10, -0.03, k); o.sx = lerp(0.18, -0.04, k); o.cx = lerp(0.10, -0.05, k);
    o.hx = lerp(-0.08, -0.04, k); o.arm = lerp(-1, 1, easeOutCubic(seg(u, D[0] - 0.02, D[1]))); const toe = smooth(seg(u, D[0] + 0.03, D[1]));
    o.feet.L.heel = o.feet.R.heel = toe;
  } else if (u < AIR[1]) {                          // airborne: ballistic arc, slight knee tuck at the apex, arms level for balance
    const s = seg(u, ...AIR), apex = Math.sin(Math.PI * s);
    o.lift = height * (4 * s * (1 - s)); o.py = 0.01 - 0.02 * apex;
    const tuck = 0.07 * Math.pow(apex, 2); o.feet.L.lift = o.feet.R.lift = tuck; o.feet.L.heel = o.feet.R.heel = lerp(1, 0.55, s);
    o.arm = lerp(1, 0.25, easeInOutCubic(s)); o.cx = -0.05 + 0.03 * s; o.hx = -0.04 * (1 - s);
  } else if (u < LAND[1]) {                         // landing: balls of the feet first, heels lower, knees absorb, arms flare
    const k = easeOutCubic(seg(u, ...LAND));
    o.feet.L.heel = o.feet.R.heel = lerp(0.55, 0, smooth(seg(u, LAND[0], LAND[0] + 0.05)));
    o.py = -0.11 * k; o.pz = -0.02 * k; o.ppitch = 0.07 * k; o.sx = 0.12 * k; o.cx = 0.06 * k; o.arm = lerp(0.25, -0.2, k); o.armFlare = 0.6 * k;
  } else {                                          // recovery: knees extend back to standing with an exhale and a small settle
    const s = seg(u, ...REC), k = 1 - easeInOutCubic(s), wob = Math.sin(s * Math.PI * 2) * (1 - s) * 0.008;
    o.py = -0.11 * k + wob; o.pz = -0.02 * k; o.ppitch = 0.07 * k; o.sx = 0.12 * k; o.cx = 0.06 * k; o.arm = -0.2 * k; o.armFlare = 0.6 * k; o.exhale = 1 - s;
  }
  return o;
}

/** dancer's twirl: prep step + counter-twist → spin on the balls of the feet with head spotting → heel drop + knee cushion */
export function twirlLayer(u) {
  const o = blankLayer();
  if (u < 0.16) {                                   // preparation: small dip and counter-twist of hips/shoulders
    const k = easeInOutCubic(seg(u, 0, 0.16));
    o.py = -0.05 * k; o.pyaw = -0.22 * k; o.cy = -0.14 * k; o.yaw = -0.18 * k; o.feet.L.heel = o.feet.R.heel = 0.3 * k; o.arm = -0.3 * k;
  } else if (u < 0.84) {                            // spin: body accelerates around, head stays on the viewer, then snaps ahead
    const s = seg(u, 0.16, 0.84), e = easeInOutCubic(s), body = -0.18 + (Math.PI * 2 + 0.18) * e;
    o.yaw = body; o.py = -0.02; o.feet.L.heel = o.feet.R.heel = 0.85; o.arm = 0.15; o.armFlare = 0.5;
    const wrapped = ((body % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // spotting: counter-rotate the head up to ~1.1 rad, then whip it around ahead of the torso
    o.hy = wrapped < Math.PI * 0.55 ? -Math.min(1.1, wrapped) : wrapped < Math.PI * 1.25 ? lerp(-1.1, 0.5, smooth((wrapped - Math.PI * 0.55) / (Math.PI * 0.2))) * (1 - smooth((wrapped - Math.PI) / (Math.PI * 0.25))) : -Math.min(0.6, Math.PI * 2 - wrapped) * 0.0;
    o.pyaw = Math.sin(s * Math.PI) * 0.08;
  } else {                                          // finish: grounded heel drop, knee cushion, settle
    const s = seg(u, 0.84, 1), k = Math.sin(Math.PI * Math.min(1, s * 1.4));
    o.yaw = Math.PI * 2; o.feet.L.heel = o.feet.R.heel = lerp(0.85, 0, easeOutCubic(s * 1.6)); o.py = -0.045 * k; o.armFlare = 0.5 * (1 - s); o.exhale = 1 - s;
  }
  return o;
}

/** figure-8 hip rhythm driven by alternating knee flexion and weight transfer foot-to-foot */
export function hipRhythmLayer(t) {
  const o = blankLayer(), b = t * Math.PI * 2 * 0.72, w = Math.sin(b);        // w > 0: weight on her left foot
  o.px = w * 0.05;                                   // pelvis travels over the planted foot
  o.py = -0.022 - Math.abs(Math.cos(b)) * 0.012;     // dips as weight passes between the feet
  o.proll = -w * 0.085; o.pyaw = Math.sin(b * 2) * 0.07;            // free hip drops; yaw at double rate traces the figure-8
  o.feet.L.heel = smooth(-w) * 0.45; o.feet.R.heel = smooth(w) * 0.45;   // the unweighted knee bends forward onto the ball of the foot
  o.sz = w * 0.05; o.cz = w * 0.075; o.cy = -Math.sin(b * 2) * 0.05; o.hz = -w * 0.04;  // ribcage/shoulders counter-tilt
  o.arm = 0.05 * Math.sin(b - 0.5); o.armFlare = 0.15;                        // relaxed, lagging arms
  return o;
}

/** slow close sway: balls ↔ heels with ankle adjustments, breathing in the ribcage, head stabilised toward the viewer */
export function closeSwayLayer(t) {
  const o = blankLayer(), b = t * Math.PI * 2 * 0.2, f = Math.sin(b);
  o.pz = f * 0.03; o.ppitch = -f * 0.025; o.sx = f * 0.05; o.cx = f * 0.035 + Math.sin(t * 1.4) * 0.012;
  o.hx = -f * 0.07;                                  // keeps eyes level on you while the body leans
  o.feet.L.heel = o.feet.R.heel = smooth(f) * 0.25;
  o.px = Math.sin(b * 0.5) * 0.015; o.proll = -Math.sin(b * 0.5) * 0.03; o.hz = Math.sin(b * 0.5) * 0.04;
  return o;
}

/** playful loop (8 s): weight-shift sway, shrug (clavicles first), hair touch, delayed head tilt + wink */
export function playfulLayer(t) {
  const o = blankLayer(), ph = t % 8, b = t * Math.PI * 2 * 0.35, w = Math.sin(b);
  o.px = w * 0.025; o.proll = -w * 0.04; o.feet.L.heel = smooth(-w) * 0.2; o.feet.R.heel = smooth(w) * 0.2; o.cz = w * 0.03;
  const sh = seg(ph, 1.2, 2.4); o.shrug = sh < 0.35 ? easeOutCubic(sh / 0.35) : 1 - easeInOutCubic((sh - 0.35) / 0.65);
  const sh2 = seg(ph - 0.1, 1.2, 2.4); o.hz = 0.12 * (sh2 < 0.35 ? easeOutCubic(sh2 / 0.35) : 1 - easeInOutCubic((sh2 - 0.35) / 0.65));   // tilt lags the shoulders by ~100 ms
  o.hairTouch = ph > 3 && ph < 5.6 ? (ph < 3.6 ? easeOutCubic((ph - 3) / 0.6) : ph > 5.0 ? 1 - easeInCubic((ph - 5.0) / 0.6) : 1) : 0;
  if (ph > 3.1 && ph < 5.6) o.hz += 0.08 * o.hairTouch;
  o.wink = ph > 6.3 && ph < 6.6;
  return o;
}

/** living idle: periodic weight shifts onto one leg with the other knee unlocked, never hyper-extended */
export function idleLayer(t, seed = 0) {
  const o = blankLayer(), cyc = 9.5, ph = (t + seed) % cyc, side = Math.floor((t + seed) / cyc) % 2 ? 1 : -1;
  const k = ph < 1.4 ? easeInOutCubic(ph / 1.4) : ph > cyc - 1.4 ? 1 - easeInOutCubic((ph - (cyc - 1.4)) / 1.4) : 1;
  o.px = side * 0.022 * k; o.proll = -side * 0.035 * k; o.py = -0.008 - 0.004 * k;   // soft knees always
  o.feet[side > 0 ? 'R' : 'L'].heel = 0.12 * k; o.cz = side * 0.02 * k; o.hz = -side * 0.015 * k;
  return o;
}

/** blend two layers (numbers and nested feet) */
export function mixLayers(a, b, w) {
  const o = blankLayer();
  for (const k in o) if (typeof o[k] === 'number') o[k] = lerp(a[k] || 0, b[k] || 0, w);
  for (const n of ['L', 'R']) for (const k of ['lift', 'heel']) o.feet[n][k] = lerp(a.feet[n][k] || 0, b.feet[n][k] || 0, w);
  o.hairTouch = lerp(a.hairTouch || 0, b.hairTouch || 0, w); o.wink = (w > 0.5 ? b.wink : a.wink) || false;
  return o;
}
