// Kavach film. Every frame is a pure function of t (seconds): window.seek(t) sets the whole stage.
// Beats are timed from the measured voice (vo/durations.js) and its word times (vo/words.js).
// window.TIMELINE, window.EVENTS (sound cues) and window.DIEGETIC (real app audio) drive the mix.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const out = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const seg = (u, a, b) => ease((u - a) / (b - a));
  const segO = (u, a, b) => out((u - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
  const spr = (x) => (x <= 0 ? 0 : x >= 1.2 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(11 * x));
  const show = (el, p, dy = 18) => css(el, { opacity: p, transform: `translateY(${(1 - p) * dy}px)` });
  const pop = (el, u, a, dur = 0.6, from = 0.72) => { const p = spr((u - a) / dur); css(el, { opacity: clamp((u - a) / 0.15), transform: `scale(${from + (1 - from) * p})` }); };
  const mix = (c1, c2, p) => `rgb(${c1.map((v, i) => Math.round(lerp(v, c2[i], p))).join(",")})`;

  const SHIELD = (size, fill = "currentColor", ink = "var(--mark-ink, #0f1115)") =>
    `<svg class="mark" width="${size}" height="${(size * 1.1).toFixed(1)}" viewBox="0 0 40 44"><path d="M20 2 37 8v13c0 10.5-7.2 18.6-17 21C10.2 39.6 3 31.5 3 21V8z" fill="${fill}"/><path d="M13 22c0-3.9 3.1-7 7-7s7 3.1 7 7M9 22c0-6.1 4.9-11 11-11s11 4.9 11 11" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="22" r="2.6" fill="${ink}"/></svg>`;
  $("br-mark").innerHTML = SHIELD(170, "#f2b441", "#0f1115");
  $("cl-mark").innerHTML = SHIELD(170, "#f2b441", "#0f1115");
  $("ls-mk").innerHTML = SHIELD(22, "#fff");
  $("ls-ring").innerHTML = SHIELD(104, "#f2b441");
  $("fm-ic").innerHTML = SHIELD(32, "#f2b441");

  // ---------- timeline ----------
  const W = window.WORDS, D = window.DUR, CALL = window.CALL;
  const ORDER = ["hook", "problem", "brand", "setup", "listen", "call", "signals", "stop", "warn", "family", "check", "privacy", "aws", "proof", "close"];
  const GAP = 0.8, LEAD = 0.35;
  const TAIL = { hook: 0.2, problem: 1.7, brand: 0.6, setup: 2.4, listen: 0.2, signals: 0.3, stop: -0.3, family: 1.8, check: 1.2, privacy: 0.4, aws: 0.8, proof: 0.8, close: 3.4 };
  const CALL_GAP = 0.4, WARN_DUR = 4.85;
  const LEN = { call: 0.5 + CALL.reduce((a, c) => a + c.seconds, 0) + CALL_GAP * (CALL.length - 1) + 0.9, warn: WARN_DUR + 1.3 };
  const T = {}; let acc = 0.3;
  for (const id of ORDER) { const len = LEN[id] ?? D[id] + GAP + (TAIL[id] || 0); T[id] = { start: acc, voice: acc + LEAD, len }; acc += len; }
  const TOTAL = +acc.toFixed(3);
  const VO = ORDER.filter((id) => D[id] != null);
  const EVENTS = [], DIEGETIC = [];
  const ev = (t, type, o = {}) => EVENTS.push({ t: +t.toFixed(3), type, ...o });

  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, "");
  // absolute time of the n-th word starting with `w` in line `id` (its end with end = true)
  function at(id, w, n = 0, end = false) {
    let k = 0;
    for (const x of W[id] || []) if (norm(x[0]).startsWith(norm(w))) { if (k === n) return T[id].voice + (end ? x[2] : x[1]); k++; }
    console.warn("word not found", id, w); return T[id].voice + D[id] / 2;
  }

  // the real app audio: the scam caller (three sentences) and Kavach's Hindi warning
  const CALLT = []; { let c = T.call.start + 0.5; CALL.forEach((x, i) => { CALLT.push({ ...x, t: c }); DIEGETIC.push({ file: `assets/audio/call-${i}.wav`, t: +c.toFixed(3), gain: 1.5 }); c += x.seconds + CALL_GAP; }); }
  const WARN_T = T.warn.start + 0.35;
  DIEGETIC.push({ file: "assets/audio/warn-hi.mp3", t: +WARN_T.toFixed(3), dur: WARN_DUR, gain: 1.4 });

  window.TIMELINE = { order: VO, beats: ORDER, T, total: TOTAL, duck: [[T.call.start, T.signals.start], [T.warn.start, T.family.start]] };
  window.EVENTS = EVENTS; window.DIEGETIC = DIEGETIC;

  const FADE = 0.55;
  const WIN = {
    "s-hook": [-1, T.problem.start + FADE + 0.05], "s-problem": [T.problem.start, T.brand.start + FADE + 0.05], "s-brand": [T.brand.start, T.setup.start + FADE + 0.05],
    "s-setup": [T.setup.start, T.listen.start + FADE + 0.05], "s-phone": [T.listen.start, T.family.start + FADE + 0.05], "s-family": [T.family.start, T.check.start + FADE + 0.05],
    "s-check": [T.check.start, T.privacy.start + FADE + 0.05], "s-privacy": [T.privacy.start, T.aws.start + FADE + 0.05], "s-aws": [T.aws.start, T.proof.start + FADE + 0.05],
    "s-proof": [T.proof.start, T.close.start + FADE + 0.05], "s-close": [T.close.start, TOTAL + 2],
  };
  for (const id in WIN) if (id !== "s-hook") ev(WIN[id][0] - 0.05, "whoosh", { v: 0.45 });

  const PRE = []; let READY = false; // measured once, before any scene is transformed
  // element centre in stage pixels (scenes are untransformed at load)
  const ctr = (id) => { const r = $(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // ---------- cursor ----------
  let CAM = { s: 1 };
  function cursor(t, keys, clicks, vis) {
    const c = $("cursor"), r = $("ripple");
    if (!vis || !keys.length) { c.style.opacity = 0; r.style.opacity = 0; return; }
    let x = keys[0][1], y = keys[0][2];
    for (let i = 0; i < keys.length - 1; i++) {
      const [ta, xa, ya] = keys[i], [tb, xb, yb] = keys[i + 1];
      if (t >= tb) { x = xb; y = yb; continue; }
      if (t >= ta) {
        const p = ease((t - ta) / (tb - ta)), dist = Math.hypot(xb - xa, yb - ya), bow = Math.sin(Math.PI * p) * Math.min(70, dist * 0.12);
        x = lerp(xa, xb, p) + (-(yb - ya) / (dist || 1)) * bow; y = lerp(ya, yb, p) + ((xb - xa) / (dist || 1)) * bow;
      }
      break;
    }
    x = 960 + (x - 960) * CAM.s; y = 540 + (y - 540) * CAM.s;
    let press = false, rip = null;
    for (const k of clicks) { const d = t - k; if (d > -0.08 && d < 0.13) press = true; if (d >= 0 && d < 0.55) rip = d; }
    css(c, { opacity: vis, transform: `translate(${x - 9}px, ${y - 4}px) scale(${press ? 0.85 : 1})` });
    if (rip != null) css(r, { opacity: (1 - rip / 0.55) * vis, left: x + "px", top: y + "px", transform: `scale(${0.35 + rip * 2})` });
    else r.style.opacity = 0;
  }
  const typed = (text, u, a, b) => text.slice(0, Math.round(clamp((u - a) / (b - a)) * text.length));
  const typeEvents = (t0, text, a, b) => { for (let i = 1; i <= text.length; i++) ev(t0 + a + ((i - 0.5) / text.length) * (b - a), "tick"); };
  const waveBars = (el, t, on) => [...el.children].forEach((b, i) => { b.style.height = (on ? 6 + 14 * Math.abs(Math.sin(t * (7 + i * 2.3) + i)) : 6) + "px"; });

  // ======================= scenes =======================
  // 1 · hook ------------------------------------------------
  const H = { strike: at("hook", "isn") + 0.05 };
  for (let k = 0; k < 4; k++) ev(T.hook.start + 0.25 + k * 1.3, "ring");
  ev(H.strike, "strike"); ev(H.strike + 0.3, "pop", { v: 0.6 });
  function hook(t) {
    const u = t - T.hook.start, len = T.hook.len;
    css($("hook-photo"), { transform: `scale(${1.05 + 0.06 * (t / (T.problem.start + 0.3))}) translateX(${-t * 4}px)` });
    const e = segO(u, 0.05, 0.85), ringing = t < H.strike && (u - 0.25) % 1.3 < 0.75 && u > 0.2;
    const rot = ringing ? Math.sin(u * 62) * 1.1 : 0;
    css($("callcard"), { opacity: e, transform: `translateX(${(1 - e) * 90}px) rotate(${rot}deg)` });
    css($("hook-strike"), { transform: `scaleX(${seg(t, H.strike - 0.05, H.strike + 0.35)})` });
    pop($("hook-tag"), t, H.strike + 0.3, 0.6, 0.8); $("hook-tag").style.transformOrigin = "right center";
    void len;
  }

  // 2 · problem ---------------------------------------------
  const P = { q: [at("problem", "digital"), at("problem", "line"), at("problem", "alone"), at("problem", "savings")], stat: at("problem", "savings", 0, true) + 0.35 };
  const QORDER = ["q0", "q2", "q1", "q3"];
  P.q.forEach((q, i) => ev(q, "pop", { v: 0.45, k: i })); ev(P.stat, "thud");
  function problem(t) {
    const u = t - T.problem.start, end = P.stat - T.problem.start;
    const secs = 41 + 10000 * Math.pow(clamp(u / end), 2.6);
    const hh = Math.floor(secs / 3600), mm = Math.floor((secs % 3600) / 60), ss = Math.floor(secs % 60);
    $("pr-timer").textContent = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    show($("pr-timer"), seg(u, 0.05, 0.6), 24); show($("pr-top"), seg(u, 0.2, 0.8), 12);
    QORDER.forEach((id, i) => { const p = seg(t, P.q[i] - 0.1, P.q[i] + 0.45); css($(id), { opacity: p * (t > P.stat ? 0.55 : 1), transform: `translateY(${(1 - p) * 20}px)` }); });
    const s = seg(t, P.stat, P.stat + 0.6); show($("pr-stat"), s, 24);
  }

  // 3 · brand -----------------------------------------------
  ev(T.brand.start + 0.15, "chime");
  function brand(t) {
    const u = t - T.brand.start;
    pop($("br-mark"), u, 0.1, 0.8, 0.5);
    const w = segO(u, 0.35, 1.0); css($("br-wm"), { opacity: w, transform: `translateX(${(1 - w) * -40}px)` });
    show($("br-sub"), seg(t, at("brand", "while") - 0.1, at("brand", "while") + 0.5), 14);
  }

  // 4 · setup -----------------------------------------------
  const S0 = T.setup.start;
  const SU = { create: at("setup", "protecting", 0, true) + 0.15, wa: at("setup", "whatsapp") + 0.05 };
  SU.share = SU.create + 0.35; SU.bubble = SU.wa + 0.45;
  typeEvents(S0, "Papa", 0.55, 1.05); typeEvents(S0, "Amit", 1.35, 1.85);
  ev(SU.create, "click"); ev(SU.share, "flip"); ev(SU.wa, "click"); ev(SU.bubble, "send");
  let SUK = null;
  PRE.push(() => { const c = ctr("su-create"), w = ctr("su-wa"); SUK = { keys: [[S0 + 1.9, 1500, 1010], [SU.create - 0.15, c[0] + 40, c[1] + 10], [SU.create + 0.5, c[0] + 40, c[1] + 10], [SU.wa - 0.15, w[0] + 30, w[1] + 8], [SU.wa + 1.4, w[0] + 30, w[1] + 8]] }; });
  function setup(t) {
    const u = t - S0;
    show($("su-form"), seg(u, 0, 0.5) * (1 - seg(t, SU.create + 0.2, SU.create + 0.5)), 20);
    const f1 = u > 0.4 && u < 1.25, f2 = u > 1.25 && u < 2.1, blink = Math.floor(u * 2.4) % 2 === 0;
    $("su-in1").innerHTML = (typed("Papa", u, 0.55, 1.05) || (f1 ? "" : '<span class="ph">Papa</span>')) + (f1 && blink ? '<span class="caret"></span>' : "");
    $("su-in2").innerHTML = (typed("Amit", u, 1.35, 1.85) || (f2 ? "" : '<span class="ph">Amit</span>')) + (f2 && blink ? '<span class="caret"></span>' : "");
    $("su-in1").classList.toggle("on", f1); $("su-in2").classList.toggle("on", f2);
    const sh = seg(t, SU.share, SU.share + 0.5); css($("su-share"), { opacity: sh, transform: `translateY(${(1 - sh) * 24}px) scale(${0.98 + 0.02 * sh})` });
    const b = spr((t - SU.bubble) / 0.7); css($("su-bubble"), { opacity: clamp((t - SU.bubble) / 0.15), transform: `translate(${(1 - b) * 40}px, ${(1 - b) * 30}px)` });
    cursor(t, SUK.keys, [SU.create, SU.wa], seg(u, 1.8, 2.1) * (1 - seg(t, SU.wa + 1.0, SU.wa + 1.4)));
  }

  // 5 · the parent's phone ------------------------------------
  const L0 = T.listen.start, C0 = T.call.start, SG = T.signals.start, R0 = T.stop.start, WN = T.warn.start;
  const PH = { start: at("listen", "speaker", 0, true) + 0.1, amber: CALLT[0].t + CALLT[0].seconds + 0.2, red: at("stop", "sure", 0, true) + 0.15 };
  const HIST = ["नमस्ते अंकल जी, मैं कूरियर कंपनी से बोल रहा हूँ।", "आपके नाम से मुंबई से विदेश एक पार्सल बुक हुआ था।", "मैं मुंबई क्राइम ब्रांच से इंस्पेक्टर देशमुख बोल रहा हूँ।", "आपके पार्सल में ड्रग्स और नकली पासपोर्ट मिले हैं।", "अभी वीडियो कॉल पर आइए।"];
  const CAPS = [];
  { const a = PH.start + 0.5, b = C0 + 0.1, step = (b - a) / HIST.length; HIST.forEach((x, i) => CAPS.push({ text: x, a: a + i * step, b: a + i * step + step * 0.7 })); }
  CALLT.forEach((c) => CAPS.push({ text: c.hi, a: c.t + 0.25, b: c.t + c.seconds + 0.15 }));
  const MARKS = ["डिजिटल अरेस्ट", "किसी को कुछ मत बताइए", "कॉल बिल्कुल मत काटिए", "क्राइम ब्रांच", "पुलिस", "ड्रग्स"];
  const SIG = [
    { en: 'Says you are under "digital arrest"', t: PH.amber, red: true, risk: 48 },
    { en: "Caller claims to be police or an agency", t: at("signals", "police"), red: false, risk: 61 },
    { en: "Threat of arrest or jail", t: at("signals", "threat"), red: false, risk: 70 },
    { en: "Tells you to stay on the call and tell no one", t: at("signals", "secrecy"), red: true, risk: 81 },
    { en: 'Asks you to move money to a "safe" account', t: at("signals", "safe"), red: true, risk: 92 },
  ];
  $("rk-list").innerHTML = SIG.map((s) => `<li><i style="background:${s.red ? "var(--alarm)" : "#e89a0c"}"></i>${s.en}</li>`).join("");
  $("ls-ach").innerHTML = SIG.slice(0, 4).map((s) => `<li>${s.en}</li>`).join("");
  $("ls-rch").innerHTML = [SIG[0], SIG[3], SIG[4]].map((s) => `<li>${s.en}</li>`).join("");
  ev(PH.start, "click"); ev(PH.amber, "amber"); SIG.slice(1).forEach((s, i) => ev(s.t, "pop", { v: 0.55, k: i }));
  ev(PH.red, "alarm"); ev(R0 + 0.1, "whoosh", { v: 0.25 });
  let PHK = null;
  PRE.push(() => { const [x, y] = ctr("ls-start"); PHK = [[L0 + 0.8, x + 260, y + 180], [PH.start - 0.15, x + 30, y + 8], [PH.start + 0.9, x + 30, y + 8], [PH.start + 1.4, x + 220, y + 120]]; });
  function phone(t) {
    const u = t - L0;
    // phone moves to centre for the warning
    const sc = 1 + 0.04 * seg(t, PH.red, WN + 2);
    css($("ph"), { transform: `scale(${sc})`, opacity: seg(u, 0, 0.45) });
    // left panels
    const photo = seg(u, 0.1, 0.6) * (1 - seg(t, C0 - 0.1, C0 + 0.35));
    css($("ph-photo"), { opacity: photo, transform: `translateY(${(1 - seg(u, 0.1, 0.7)) * 24}px) scale(${1 + 0.03 * clamp(u / 9)})` });
    const sub = seg(t, C0 + 0.2, C0 + 0.6) * (1 - seg(t, SG - 0.2, SG + 0.2));
    $("ph-sub").style.opacity = sub;
    let cur = CALLT.findLast((c) => t >= c.t - 0.1) || CALLT[0];
    $("ph-sub-hi").textContent = cur.hi; $("ph-sub-en").textContent = cur.en;
    waveBars($("ph-subwave"), t, CALLT.some((c) => t > c.t && t < c.t + c.seconds));
    const risk = seg(t, SG - 0.1, SG + 0.4) * (1 - seg(t, PH.red - 0.2, PH.red + 0.3));
    show($("ph-risk"), risk, 20);
    const lastSig = SIG.findLast((s) => t >= s.t) || SIG[0];
    const rv = SIG.reduce((v, s, i) => (i ? lerp(v, s.risk, seg(t, s.t, s.t + 0.5)) : s.risk), 34);
    $("rk-num").textContent = Math.round(rv);
    css($("rk-bar"), { width: rv + "%", background: rv >= 70 ? "var(--alarm)" : "#e89a0c" });
    [...$("rk-list").children].forEach((li, i) => { const p = i === 0 ? 1 : seg(t, SIG[i].t - 0.05, SIG[i].t + 0.35); css(li, { opacity: p, transform: `translateX(${(1 - p) * -18}px)` }); });
    void lastSig;

    // the screen itself
    const am = seg(t, PH.amber, PH.amber + 0.5), rd = seg(t, PH.red, PH.red + 0.35);
    const bg = rd > 0 ? mix([42, 33, 16], [224, 48, 30], rd) : mix([21, 23, 28], [42, 33, 16], am);
    css($("ls"), { background: bg });
    $("ls").style.setProperty("--mark-ink", bg);
    const listening = t >= PH.start;
    const clk = !listening ? null : t < C0 ? (t - PH.start) * (160 / (C0 - PH.start)) : 160 + (t - C0);
    $("ls-clk").textContent = clk == null ? "" : `${Math.floor(clk / 60)}:${String(Math.floor(clk % 60)).padStart(2, "0")}`;
    $("ls-gpt").textContent = listening ? "Listening · all clear" : "Kavach is ready";
    const hs = 1 - seg(t, PH.start, PH.start + 0.35);
    css($("ls-hint"), { opacity: hs }); css($("ls-start"), { opacity: hs, transform: `scale(${t > PH.start - 0.1 && t < PH.start + 0.1 ? 0.97 : 1})` });
    css($("ls-ring"), { transform: `scale(${1 - 0.22 * seg(t, PH.start, PH.start + 0.5)})` });
    css($("ls-g"), { opacity: 1 - am });
    css($("ls-a"), { opacity: am * (1 - rd) });
    [...$("ls-ach").children].forEach((li, i) => { const p = seg(t, SIG[i].t, SIG[i].t + 0.3); css(li, { opacity: p, transform: `scale(${0.9 + 0.1 * p})` }); });
    css($("ls-r"), { opacity: rd });
    [...$("ls-rch").children].forEach((li, i) => { li.style.opacity = seg(t, PH.red + 0.25 + i * 0.12, PH.red + 0.5 + i * 0.12); });
    const speaking = t > WARN_T - 0.05 && t < WARN_T + WARN_DUR;
    css($("ls-spk"), { opacity: seg(t, WARN_T - 0.3, WARN_T) });
    waveBars($("ls-wave"), t, speaking);
    // captions
    const caps = $("ls-caps");
    css(caps, { opacity: seg(t, PH.start + 0.1, PH.start + 0.5) * (1 - rd), height: (am > 0.5 ? 300 : 370) + "px" });
    const vis = CAPS.filter((c) => t >= c.a).slice(-5);
    caps.innerHTML = vis.map((c, i) => {
      let txt = typed(c.text, t, c.a, c.b);
      if (txt.length === c.text.length) for (const m of MARKS) txt = txt.replace(m, `<mark>${m}</mark>`);
      return `<p class="${i === vis.length - 1 ? "now" : ""}">${txt}</p>`;
    }).join("");
    // Kavach's own words, on the left, as the caller's were
    show($("ph-warn"), seg(t, WARN_T - 0.5, WARN_T), 20);
    waveBars($("ph-warnwave"), t, speaking);
    // cursor taps Start listening
    cursor(t, PHK, [PH.start], seg(u, 0.7, 1.0) * (1 - seg(t, PH.start + 0.9, PH.start + 1.3)));
  }

  // 6 · family ----------------------------------------------
  const F0 = T.family.start, FB = at("family", "buzzes") - 0.15, FCALL = at("family", "call", 0, true) + 0.35;
  ev(FB, "buzz"); ev(FB + 0.45, "buzz"); ev(FB + 0.55, "pop", { v: 0.6 }); ev(FB + 0.9, "alertrow"); ev(FCALL, "click");
  let FMK = null;
  PRE.push(() => { const c = ctr("fm-call"); FMK = [[FB + 1.4, c[0] + 260, c[1] + 160], [FCALL - 0.15, c[0] + 40, c[1] + 10], [FCALL + 1.2, c[0] + 40, c[1] + 10]]; });
  function family(t) {
    const u = t - F0;
    const e = segO(u, 0, 0.7), buzz = t > FB && t < FB + 0.8 ? Math.sin((t - FB) * 95) * 6 * (1 - (t - FB) / 0.8) : 0;
    css($("fph"), { opacity: e, transform: `translate(${(1 - e) * -60 + buzz}px, 0)` });
    show($("fm-card"), seg(u, 0.25, 0.8), 20);
    const n = spr((t - FB) / 0.7); css($("fm-notif"), { opacity: clamp((t - FB) / 0.15), transform: `translateY(${(1 - n) * -70}px)` });
    pop($("fm-ev"), t, FB + 0.9, 0.6, 0.9);
    show($("fm-call"), seg(t, FB + 1.3, FB + 1.8), 12);
    cursor(t, FMK, [FCALL], seg(t, FB + 1.4, FB + 1.7));
  }

  // 7 · check -----------------------------------------------
  const K0 = T.check.start, KP = at("check", "paste"), KG = at("check", "screenshot", 0, true) + 0.2, KV = KG + 0.9, KL = at("check", "reads") + 0.1;
  const MSG = "Dear customer, your bank account will be blocked today. Update your KYC now at kyc-update-now.in and share the OTP to verify.";
  ev(KP, "paste"); ev(KG, "click"); ev(KG + 0.2, "think", { d: 0.6 }); ev(KV, "verdict"); [0, 1, 2].forEach((i) => ev(KV + 0.45 + i * 0.18, "pop", { v: 0.45, k: i })); ev(KL, "click");
  let CKK = null;
  PRE.push(() => { const g = ctr("ck-go"), l = ctr("ck-listen"); CKK = [[KP + 0.2, 1500, 980], [KG - 0.15, g[0] + 60, g[1] + 10], [KG + 0.5, g[0] + 60, g[1] + 10], [KL - 0.15, l[0] + 30, l[1] + 10], [KL + 1.3, l[0] + 30, l[1] + 10]]; });
  function check(t) {
    const u = t - K0;
    show($("ck-in"), seg(u, 0, 0.5) * (1 - seg(t, KV - 0.2, KV + 0.1)), 20);
    const ta = $("ck-ta"), pasted = t >= KP;
    ta.textContent = pasted ? MSG : ""; ta.classList.toggle("on", u > 0.5 && t < KG);
    ta.style.background = pasted ? mix([255, 243, 214], [255, 255, 255], seg(t, KP, KP + 0.9)) : "#fff";
    $("ck-go").textContent = t > KG && t < KV ? "Reading…" : "Check it";
    const v = seg(t, KV, KV + 0.5); css($("ck-out"), { opacity: v, transform: `translateY(${(1 - v) * 24}px)` });
    [...$("ck-ch").children].forEach((li, i) => pop(li, t, KV + 0.45 + i * 0.18, 0.5, 0.8));
    const sp = t > KL + 0.15; $("ck-wave").style.display = sp ? "inline-flex" : "none"; waveBars($("ck-wave"), t, sp);
    cursor(t, CKK, [KG, KL], seg(t, KP + 0.1, KP + 0.4) * (1 - seg(t, KL + 1.0, KL + 1.4)));
  }

  // 8 · privacy ---------------------------------------------
  const PV = [at("privacy", "recording") - 0.2, at("privacy", "account") - 0.2, at("privacy", "number", 0, true) + 0.3];
  PV.forEach((p, i) => ev(p + 0.1, "check", { k: i }));
  function privacy(t) {
    const u = t - T.privacy.start, e = segO(u, 0, 0.8);
    css($("pv-photo"), { opacity: e, transform: `translateX(${(1 - e) * -50}px) scale(${1.04 - 0.04 * clamp(u / 8)})` });
    PV.forEach((p, i) => show($("pv" + i), seg(t, p, p + 0.5), 24));
  }

  // 9 · AWS -------------------------------------------------
  const AW = { amp: at("aws", "amplify"), tr: at("aws", "transcribe"), nova: at("aws", "nova"), polly: at("aws", "pol"), rest: at("aws", "voice", 0, true) + 0.2 };
  const NODES = { "n-phone": AW.amp, "n-api": AW.amp, "n-tr": AW.tr, "n-nova": AW.nova, "n-polly": AW.polly, "n-db": AW.rest, "n-push": AW.rest + 0.25, "n-fam": AW.rest + 0.5 };
  Object.entries(NODES).forEach(([, tt], i) => ev(tt, "node", { k: i % 4 }));
  let EDGES = null;
  PRE.push(() => { EDGES = buildEdges(); });
  function buildEdges() {
    const box = (id) => $(id).getBoundingClientRect();
    const R = (id) => { const b = box(id); return [b.right, b.top + b.height / 2]; }, Lf = (id) => { const b = box(id); return [b.left, b.top + b.height / 2]; };
    const Bt = (id) => { const b = box(id); return [b.left + b.width / 2, b.bottom]; }, Tp = (id) => { const b = box(id); return [b.left + b.width / 2, b.top]; };
    const curve = ([x1, y1], [x2, y2]) => { const dx = (x2 - x1) * 0.5; return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`; };
    const vline = ([x1, y1], [x2, y2]) => `M${x1},${y1} L${x2},${y2}`;
    const E = [
      { d: curve(R("n-phone"), Lf("n-tr")), on: AW.tr }, { d: curve(R("n-phone"), Lf("n-api")), on: AW.amp },
      { d: curve(R("n-api"), Lf("n-nova")), on: AW.nova }, { d: curve(R("n-api"), Lf("n-polly")), on: AW.polly },
      { d: vline(Bt("n-api"), Tp("n-db")), on: AW.rest }, { d: curve(R("n-api"), Lf("n-push")), on: AW.rest + 0.25 }, { d: curve(R("n-push"), Lf("n-fam")), on: AW.rest + 0.5 },
    ];
    const svg = $("aws-svg");
    svg.innerHTML = E.map((e, i) => `<path id="e${i}" d="${e.d}" fill="none" stroke="rgb(255 255 255 / 0.16)" stroke-width="2.5"/><path id="ea${i}" d="${e.d}" fill="none" stroke="#f2b441" stroke-width="3" stroke-linecap="round"/><circle id="ep${i}" r="7" fill="#f2b441"/>`).join("");
    E.forEach((e, i) => { e.path = $("ea" + i); e.len = e.path.getTotalLength(); e.dot = $("ep" + i); e.path.style.strokeDasharray = e.len; });
    return E;
  }
  function aws(t) {
    const u = t - T.aws.start;
    show($("aws-title"), seg(u, 0, 0.5), 10); show($("aws-region"), seg(t, AW.tr, AW.tr + 0.5), 10);
    for (const [id, tt] of Object.entries(NODES)) { const p = seg(t, tt - 0.1, tt + 0.35); $(id).classList.toggle("on", t >= tt && t < tt + 1.6); css($(id), { opacity: 0.35 + 0.65 * p, transform: `translateY(${(1 - seg(u, 0, 0.6)) * 20}px)` }); }
    EDGES.forEach((e, i) => {
      const p = seg(t, e.on, e.on + 0.6); e.path.style.strokeDashoffset = e.len * (1 - p);
      if (p >= 1) { const q = ((t - e.on - 0.6) / 1.4 + i * 0.17) % 1, pt = e.path.getPointAtLength(q * e.len); css(e.dot, { opacity: Math.sin(Math.PI * q) }); e.dot.setAttribute("cx", pt.x); e.dot.setAttribute("cy", pt.y); }
      else e.dot.style.opacity = 0;
    });
  }

  // 10 · proof ----------------------------------------------
  const PF = { a: at("proof", "stopped"), b: at("proof", "never"), n: at("proof", "family") };
  for (let k = 0; k < 10; k++) ev(PF.a - 0.2 + k * 0.08, "count", { k });
  ev(PF.a + 0.6, "chime", { v: 0.6 }); ev(PF.b, "pop", { v: 0.6 });
  function proof(t) {
    const u = t - T.proof.start;
    show($("pf-a"), seg(u, 0.1, 0.7), 24);
    $("pf-an").textContent = `${Math.round(20 * seg(t, PF.a - 0.2, PF.a + 0.6))} / 20`;
    pop($("pf-b"), t, PF.b, 0.6, 0.85);
    show($("pf-note"), seg(t, PF.n, PF.n + 0.5), 12);
  }

  // 11 · close ----------------------------------------------
  const CL = { line: at("close", "scam") - 0.15, cta: at("close", "free") - 0.2 };
  ev(T.close.start + 0.15, "chime"); ev(CL.cta, "final");
  function close(t) {
    const u = t - T.close.start;
    pop($("cl-mark"), u, 0.1, 0.8, 0.5);
    const w = segO(u, 0.35, 1.0); css($("cl-wm"), { opacity: w, transform: `translateX(${(1 - w) * -40}px)` });
    show($("cl-line"), seg(t, CL.line, CL.line + 0.6), 16);
    show($("cl-cta"), seg(t, CL.cta, CL.cta + 0.6), 16);
    show($("cl-small"), seg(t, CL.cta + 0.4, CL.cta + 1.0), 10);
  }

  const RUN = { "s-hook": hook, "s-problem": problem, "s-brand": brand, "s-setup": setup, "s-phone": phone, "s-family": family, "s-check": check, "s-privacy": privacy, "s-aws": aws, "s-proof": proof, "s-close": close };
  const CURSOR_SCENES = ["s-setup", "s-phone", "s-family", "s-check"];

  window.seek = function (t) {
    if (!READY) { READY = true; PRE.forEach((f) => f()); }
    let drew = false;
    for (const id in WIN) {
      const [a, b] = WIN[id], el = $(id);
      const on = t > a - 0.01 && t < b + 0.01;
      el.style.visibility = on ? "visible" : "hidden";
      if (!on) { el.style.opacity = 0; continue; }
      // the incoming scene fades in over the outgoing one, which stays solid until it is covered
      const o = id === "s-hook" ? 1 : seg(t, a, a + FADE);
      el.style.opacity = o;
      const u = t - a, s = 1.018 - 0.018 * segO(u, 0, 1.4) + 0.012 * clamp(u / 14);
      css(el, { transformOrigin: "960px 540px", transform: `scale(${s})` });
      CAM = { s };
      RUN[id](t);
      if (CURSOR_SCENES.includes(id) && o > 0.5) drew = true;
    }
    if (!drew) cursor(t, [], [], 0);
  };
  EVENTS.sort((a, b) => a.t - b.t);
  document.fonts.ready.then(() => window.seek(0));
})();
