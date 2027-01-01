/* First Fret: screens, progress and drills. The listening is in lib/detect.js, the lessons in lib/content.js. */
import { OPEN, STRING_NAMES, chordId, chordLabel, chordTones, NAMES, noteName, placeOf, shape, shapeMidis, splitChord } from "./lib/music.js";
import { checkChord } from "./lib/detect.js";
import { LESSONS, LEVELS, SONGS, chordsIn, parse, parseSheet, songById } from "./lib/content.js";
import { click, hush, mic, now, startMic, stopMic, strum, wake } from "./lib/audio.js";
import { chordBox, esc, neckPicture, tabPicture } from "./lib/draw.js";
import { Player, arrows } from "./lib/player.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $("#view");

/* ---- Progress, kept in this browser ---- */
const KEY = "first-fret-v1";
const blank = { done: {}, best: {}, changes: {}, days: [], opened: [], mine: [], left: false, draft: null };
let store = { ...blank };
try { store = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* start fresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private window: lasts until closed */ } };
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const practised = () => { if (!store.days.includes(day())) store.days.push(day()); save(); };
const streak = () => { let n = 0; const d = new Date(); if (!store.days.includes(day(d))) d.setDate(d.getDate() - 1); while (store.days.includes(day(d))) { n++; d.setDate(d.getDate() - 1); } return n; };
const levelDone = l => l.lessons.every(x => store.done[x.id]);
const isOpen = l => l.n === 1 || store.opened.includes(l.n) || levelDone(LEVELS[l.n - 2]);
const known = () => new Set(LESSONS.filter(l => store.done[l.id]).flatMap(l => l.steps.filter(s => s.type === "chord").map(s => s.name)));
const nextLesson = () => LESSONS.find(l => !store.done[l.id] && isOpen(LEVELS[l.level - 1])) || LESSONS.find(l => !store.done[l.id]);
const song = id => songById(id) || store.mine.find(s => s.id === id);

/* ---- The neck ---- */
let wanted = [], live = [], liveKey = "";
function drawNeck() {
  const el = $("#neck"), at = new Set(live.map(d => d.s + "/" + d.f));
  el.innerHTML = neckPicture(el.clientWidth, el.clientHeight, [...wanted.filter(d => !at.has(d.s + "/" + d.f)), ...live.map(d => ({ ...d, live: true }))], store.left);
}
const neck = dots => { wanted = dots; drawNeck(); };
const chordDots = name => { const sh = shape(name); return sh.frets.map((f, i) => (f === null ? null : { s: 6 - i, f, n: f ? sh.fingers[i] : 0 })).filter(Boolean); };
const noteDot = m => wanted.find(d => OPEN[d.s] + d.f === m) || (m >= 40 ? placeOf(m) : null);
/* Lights the neck with whatever is heard. Waits for two matching readings so it doesn't flicker. */
const steady = { key: "", n: 0 };
function lightNeck(a) {
  const key = a.kind === "note" ? "n" + a.pitch.midi : a.kind === "chord" ? "c" + a.chord : a.kind === "silence" ? "" : null;
  if (key === null || (key && a.fading) || (key[0] === "c" && wanted.length === 1)) return;
  steady.n = key === steady.key ? steady.n + 1 : 1; steady.key = key;
  if (steady.n < (key ? 2 : 8) || key === liveKey) return;
  liveKey = key;
  const d = a.kind === "note" && noteDot(a.pitch.midi);
  live = key[0] === "c" ? chordDots(a.chord) : d ? [{ s: d.s, f: d.f }] : [];
  drawNeck();
}
mic.subs.add(lightNeck);
new ResizeObserver(drawNeck).observe($("#neck"));

/* ---- Mic button ---- */
mic.changed = () => {
  const b = $("#mic");
  b.textContent = mic.on ? "Listening" : "Turn on mic"; b.setAttribute("aria-pressed", mic.on);
  if (!mic.on) { live = []; liveKey = ""; drawNeck(); }
  micView?.();
};
let micView = null;
$("#mic").onclick = async () => { if (mic.on) stopMic(); else if (!(await startMic())) location.hash === "#listen" || (location.hash = "#listen"); };

/* ---- Screens ---- */
let cleanup = [];
const onLeave = f => cleanup.push(f);
const listen = f => { mic.subs.add(f); onLeave(() => mic.subs.delete(f)); };
const html = s => { view.innerHTML = s; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const box = name => chordBox(name, store.left);

function learn() {
  const n = nextLesson(), total = LESSONS.length, count = LESSONS.filter(l => store.done[l.id]).length, s = streak();
  const c = n?.steps.find(x => x.type === "chord" || x.chords), shown = c?.name || c?.chords?.[0];
  neck(shown ? chordDots(shown) : n?.steps.find(x => x.neck)?.neck || []);
  html(`<div class="hero"><div>${n ? `<h1>${esc(n.title)}</h1><p>Level ${n.level}, ${LEVELS[n.level - 1].title.toLowerCase()}. ${LEVELS[n.level - 1].goal}</p><a class="btn main" href="#lesson-${n.id}">${count ? "Continue" : "Start playing"}</a>` : `<h1>You've finished the course</h1><p>Every lesson is done. Push your song scores up, or add songs of your own.</p><a class="btn main" href="#songs">Go to songs</a>`}</div>
    <div class="stats"><div><b>${count}/${total}</b><span>lessons done</span></div><div><b>${s}</b><span>${s === 1 ? "day" : "days"} in a row</span></div></div></div>
    ${LEVELS.map(l => { const open = isOpen(l); return `<section class="level ${open ? "" : "locked"}"><div><h2>${l.n}. ${l.title}</h2><p>${l.goal}</p>${open ? "" : `<button data-open="${l.n}">Skip ahead to here</button>`}</div>
      <ul class="rows">${l.lessons.map(x => { const inner = `<span class="tick ${store.done[x.id] ? "done" : ""}"></span>${esc(x.title)}<small>${store.done[x.id] ? "Done" : plural(x.steps.length, "step")}</small>`; return `<li>${open ? `<a class="${x === n || x.id === n?.id ? "next" : ""}" href="#lesson-${x.id}">${inner}</a>` : `<a>${inner}</a>`}</li>`; }).join("")}</ul></section>`; }).join("")}`);
  $$("[data-open]").forEach(b => (b.onclick = () => { store.opened.push(+b.dataset.open); save(); const y = scrollY; learn(); scrollTo(0, y); }));
}

/* ---- Lessons ---- */
const place = {};
function lesson(id) {
  const l = LESSONS.find(x => x.id === id);
  if (!l) return learn();
  const at = (place[id] = Math.min(place[id] || 0, l.steps.length - 1)), st = l.steps[at], last = at === l.steps.length - 1;
  const title = { read: st.title, tab: st.title, tune: "Tune up", chord: `Play ${st.name}`, change: `Change between ${st.a} and ${st.b}`, rhythm: st.title, song: song(st.id)?.title }[st.type];
  html(`<div class="crumb"><a href="#learn">Level ${l.level}: ${esc(l.title)}</a><span class="dots" role="img" aria-label="Step ${at + 1} of ${l.steps.length}">${l.steps.map((_, i) => `<i class="${i <= at ? "on" : ""}"></i>`).join("")}</span></div>
    <h1>${esc(title)}</h1><div class="step"></div>
    <div class="foot"><button id="back" ${at ? "" : "disabled"}>Back</button><button id="next">${st.type === "read" ? (last ? "Finish lesson" : "Next") : last ? "Mark as done" : "Skip this step"}</button></div>`);
  const move = d => { place[id] = at + d; route(true); };
  const ready = () => { practised(); const b = $("#next"); b.classList.add("main"); b.textContent = last ? "Finish lesson" : "Next"; };
  if (st.type === "read") $("#next").classList.add("main");
  $("#back").onclick = () => move(-1);
  $("#next").onclick = () => {
    if (!last) return move(1);
    store.done[id] = true; practised(); delete place[id];
    const n = nextLesson();
    html(`<h1>Lesson done</h1><div class="step"><p>${levelDone(LEVELS[l.level - 1]) ? `That completes level ${l.level}, ${LEVELS[l.level - 1].title.toLowerCase()}.` : `${esc(l.title)} is in your fingers now. It'll feel easier tomorrow.`}</p></div><div class="foot"><a class="btn" href="#learn">All lessons</a>${n ? `<a class="btn main" href="#lesson-${n.id}">Next: ${esc(n.title)}</a>` : ""}</div>`);
    leave(); view.focus();
  };
  STEPS[st.type]($(".step"), st, ready);
}

const STEPS = {
  read(el, st) {
    neck(st.neck || (st.chords ? chordDots(st.chords[0]) : []));
    el.innerHTML = `<div>${st.body}</div>${st.chords ? `<div class="pics">${st.chords.map(c => `<figure>${box(c)}<figcaption>${c}</figcaption></figure>`).join("")}</div>` : ""}${st.tab ? tabPicture(parse(st.tab)).svg : ""}`;
  },
  tune(el, st, ready) { tuner(el, ready); },
  tab(el, st, ready) {
    el.innerHTML = `<p>${esc(st.tip)}</p><div></div>`;
    play(el.lastChild, { bars: parse(st.music, st.beats), beats: st.beats, bpm: 60, mode: "tab", done: (k, pct) => (k === "wait" || pct >= 60) && ready() });
  },
  song(el, st, ready) {
    const s = song(st.id);
    el.innerHTML = `<p>${esc(s.about)}</p><div></div>`;
    play(el.lastChild, { ...songOpts(s), mode: st.mode, done: (k, pct, ...r) => { scored(s, k, pct, ...r); if (k === "wait" || pct >= 60) ready(); } });
  },
  chord(el, st, ready) { neck(chordDots(st.name)); chordDrill(el, st.name, st.tip, st.reps, ready); },
  change: changeDrill,
  rhythm: rhythmDrill,
};
function play(el, opts) { const p = new Player(el, { neck, left: store.left, ...opts }); onLeave(() => p.stop(true)); onLeave(hush); return p; }

function chordDrill(el, name, tip, reps, ready) {
  const notes = chordTones(name).map(p => NAMES[p]).join(", ");
  el.innerHTML = `<p>${esc(tip || "")}</p><div class="drill"><figure class="big">${box(name)}</figure><div><p>${chordLabel(name)} is made of ${notes}.</p><div class="pips" role="img" aria-label="Clean strums">${"<i></i>".repeat(reps)}</div><p class="say" role="status">Play ${plural(reps, "clean strum")}. I'll tell you which string needs work.</p><div class="go"><button class="main" id="check">Check my playing</button><button id="sound">Hear it</button><button id="slow">String by string</button></div></div></div>`;
  let got = 0, fresh = false, told = true, t0 = 0, good = 0, on = false;
  const say = (m, k = "") => { const s = $(".say", el); s.textContent = m; s.className = "say " + k; };
  const midis = shapeMidis(shape(name));
  $("#sound").onclick = async () => { await wake(); strum(midis); };
  $("#slow").onclick = async () => { await wake(); hush(); strum(midis, { gap: 0.5, dur: 2.5 }); };
  $("#check").onclick = async () => {
    if (!(await startMic())) return say(mic.error, "bad");
    if (!el.isConnected) return;
    on = true; say(`Listening. Strum ${name}.`);
  };
  listen(a => {
    if (!on || got >= reps) return;
    if (a.onset) { fresh = true; told = false; t0 = a.t; good = 0; }
    if (!fresh) return;
    const r = checkChord(a, name);
    if (r.ok && ++good >= 3) {
      fresh = false; told = true;
      $$(".pips i", el)[got++].classList.add("on");
      say(got >= reps ? `That's ${name}. Clean every time.` : "Clean. Lift your hand off and do it again.", "good");
      if (got >= reps) ready();
    } else if (!r.ok) { good = 0; if (!told && a.t - t0 > 0.5 && r.hint) { told = true; say(r.hint, "bad"); } }
  });
}

function changeDrill(el, { a, b, goal }, ready) {
  const key = [a, b].sort().join("-"), best = store.changes[key] || 0;
  el.innerHTML = `<p>How many clean changes can you make in a minute? One strum on each chord, then switch. Aim for ${goal}.</p>
    <div class="drill"><div class="pics">${[a, b].map(c => `<figure data-c="${c}">${box(c)}<figcaption>${c}</figcaption></figure>`).join("")}</div><div><div class="num">0</div><p class="left">${best ? `Your best is ${best}.` : "60 seconds"}</p></div></div>
    <p class="say" role="status"></p><div class="go"><button class="main" id="go">Start the minute</button><button id="tap" hidden>Count one myself</button></div>`;
  let n = 0, end = 0, good = 0, fresh = false, timer;
  const say = (m, k = "") => { const s = $(".say", el); s.textContent = m; s.className = "say " + k; };
  const aim = () => { const c = n % 2 ? b : a; $$("[data-c]", el).forEach(f => f.classList.toggle("off", f.dataset.c !== c)); neck(chordDots(c)); return c; };
  const hit = () => { n++; good = 0; fresh = false; $(".num", el).textContent = Math.max(0, n - 1); aim(); };
  const finish = () => {
    clearInterval(timer); end = 0;
    const score = Math.max(0, n - 1), record = score > best && score > (store.changes[key] || 0);
    if (record) { store.changes[key] = score; save(); }
    $("#go").textContent = "Go again"; $("#tap").hidden = true;
    say(`${plural(score, "change")}.${record && best ? " A new best." : ""} ${score >= goal ? "Goal reached." : `Aim for ${goal}. Slow and clean gets there sooner than fast and buzzing.`}`, score >= goal ? "good" : "");
    if (score) practised();
    if (score >= goal) ready();
  };
  aim();
  $("#go").onclick = async () => {
    if (end) return finish();
    const ok = await startMic();
    if (!el.isConnected) return;
    n = 0; $(".num", el).textContent = 0; $("#tap").hidden = ok; $("#go").textContent = "Stop";
    say(ok ? `Start on ${a}.` : mic.error + " Tap the button each time you change.", ok ? "" : "bad");
    end = Date.now() + 60000; aim();
    clearInterval(timer);
    timer = setInterval(() => { const s = Math.ceil((end - Date.now()) / 1000); if (s <= 0) finish(); else $(".left", el).textContent = `${s} seconds left`; }, 200);
  };
  $("#tap").onclick = () => end && hit();
  listen(x => { if (!end) return; if (x.onset) fresh = true; if (fresh && checkChord(x, n % 2 ? b : a).ok) { if (++good >= 2) hit(); } else good = 0; });
  onLeave(() => clearInterval(timer));
}

function rhythmDrill(el, { tip, pattern, bpm, name }, ready) {
  const half = pattern.length, BARS = 4;
  let speed = bpm, run = null;
  neck(chordDots(name));
  el.innerHTML = `<p>${esc(tip)}</p><div class="drill"><figure>${box(name)}<figcaption>${name}</figcaption></figure><div><div class="pattern">${arrows(pattern)}</div><p class="say" role="status">One bar of clicks, then four bars of strumming.</p></div></div>
    <div class="go"><button class="main" id="go">Start</button><button id="demo">Hear it</button></div><div class="set"><label>Speed <input id="bpm" type="range" min="40" max="120" step="4" value="${bpm}"><output>${bpm} bpm</output></label></div>`;
  const say = (m, k = "") => { const s = $(".say", el); s.textContent = m; s.className = "say " + k; }, cells = $$(".pattern i", el);
  const stop = () => { run = null; cells.forEach(c => c.classList.remove("now")); $("#go").textContent = "Start"; $("#demo").textContent = "Hear it"; };
  $("#bpm").oninput = e => { speed = +e.target.value; e.target.nextElementSibling.textContent = speed + " bpm"; if (run) { hush(); stop(); } };
  const begin = demo => async () => {
    if (run) { hush(); return stop(); }
    await wake();
    if (!demo && !(await startMic())) return say(mic.error, "bad");
    if (!el.isConnected) return;
    const e = 30 / speed, lead = demo ? 0 : half, r = (run = { t0: now() + 0.2, next: 0, hits: [], demo });
    $(demo ? "#demo" : "#go").textContent = "Stop";
    const m = shapeMidis(shape(name)), want = [];
    for (let k = 0; k < half * BARS; k++) if (pattern[k % half] !== "-") want.push((k + lead) * e);
    const tick = () => {
      if (run !== r || !el.isConnected) return;
      const t = now();
      for (; r.t0 + r.next * e < t + 0.18 && r.next < lead + half * BARS; r.next++) {
        const k = r.next, c = pattern[k % half], when = Math.max(t, r.t0 + k * e);
        if (k % 2 === 0) click(when, k % half === 0);
        if (demo && c !== "-") strum(c === "U" ? m.slice(-3) : m, { when, up: c === "U", dur: e * 2, gap: 0.012 });
      }
      const k = Math.floor((t - r.t0) / e);
      cells.forEach((c, i) => c.classList.toggle("now", k >= 0 && i === k % half));
      if (!demo) say(k < lead ? `${Math.max(1, Math.ceil((lead - Math.max(k, 0)) / 2))}` : "Strum!", k < lead ? "count" : "");
      if (t > r.t0 + (lead + half * BARS) * e + 0.3) { stop(); if (!demo) judge(r.hits.map(h => h - r.t0), want, e); return; }
      requestAnimationFrame(tick);
    };
    tick();
  };
  const judge = (hits, want, e) => {
    // Every phone hears a little late, so measure against the learner's own average.
    const win = e * 0.55, near = w => hits.reduce((b, h) => (Math.abs(h - w) < Math.abs(b - w) ? h : b), Infinity) - w;
    const gaps = want.map(near).filter(g => Math.abs(g) < win + 0.1).sort((x, y) => x - y), mid = gaps[gaps.length >> 1] || 0;
    const off = want.map(w => hits.reduce((b, h) => (Math.abs(h - mid - w) < Math.abs(b) ? h - mid - w : b), Infinity));
    const tight = off.filter(o => Math.abs(o) < Math.min(0.09, win)).length, extra = Math.max(0, hits.filter(h => h > want[0] - win).length - want.length);
    const pct = Math.max(0, Math.round(100 * (tight - extra / 2) / want.length)), drift = off.filter(Number.isFinite), late = drift.slice(-6).reduce((x, y) => x + y, 0) / 6 - drift.slice(0, 6).reduce((x, y) => x + y, 0) / 6;
    say(!hits.length ? "I didn't hear any strums. Check the mic is on and close to the guitar." : `${pct}% in time.${pct >= 75 ? " Steady." : late < -0.05 ? " You sped up as you went. Count out loud." : late > 0.05 ? " You slowed down as you went. Keep the hand moving." : extra > 2 ? " Some extra strums crept in. Keep the air strums silent." : " Try it slower."}`, pct >= 75 ? "good" : "");
    if (pct >= 60) ready();
  };
  listen(a => { if (run && !run.demo && a.onset) run.hits.push(a.t); });
  $("#go").onclick = begin(false); $("#demo").onclick = begin(true);
  onLeave(() => { run = null; hush(); });
}

/* ---- Tuner ---- */
const DIAL = `<div class="dial" aria-hidden="true">${[-50, -25, 0, 25, 50].map(c => `<i class="${c ? "" : "mid"}" style="left:${c + 50}%"></i>`).join("")}<span style="left:12%">flat: tighten</span><span style="left:50%">in tune</span><span style="left:88%">sharp: loosen</span><b style="left:50%" hidden></b></div>`;
const moveDial = (el, cents) => { const b = $(".dial b", el); b.hidden = cents === null; if (cents !== null) { b.style.left = Math.max(1, Math.min(99, 50 + cents)) + "%"; b.classList.toggle("ok", Math.abs(cents) <= 5); } };
function tuner(el, ready) {
  const ok = new Set(), stringsDone = {};
  el.innerHTML = `<p>Pluck one string at a time and turn its peg until the needle sits in the middle. Always tune <b>up</b> to the note: if you go past it, loosen and come back.</p>${DIAL}
    <p class="say" role="status">${mic.on ? "Pluck any string." : "Turn on the microphone to start."}</p><p>Tap a string to hear how it should sound.</p>
    <div class="pegs">${[6, 5, 4, 3, 2, 1].map(s => `<button data-s="${s}">${noteName(OPEN[s])}<small>${s === 6 ? "6 thick" : s === 1 ? "1 thin" : s}</small></button>`).join("")}</div><div class="go"><button class="main" id="tune" ${mic.on ? "hidden" : ""}>Turn on mic</button></div>`;
  neck([6, 5, 4, 3, 2, 1].map(s => ({ s, f: 0 })));
  const say = (m, k = "") => { const s = $(".say", el); s.textContent = m; s.className = "say " + k; };
  $("#tune").onclick = async () => { const good = await startMic(); if (el.isConnected) { $("#tune").hidden = good; say(good ? "Pluck any string." : mic.error, good ? "" : "bad"); } };
  $$("[data-s]", el).forEach(b => (b.onclick = async () => { await wake(); hush(); strum([OPEN[b.dataset.s]], { dur: 2.5 }); }));
  let avg = null, cur = 0, misses = 0;
  listen(a => {
    if (!a.pitch || a.pitch.clarity < 0.88) { if (++misses > 25) { moveDial(el, null); avg = null; } return; }
    misses = 0;
    const exact = a.pitch.midi + a.pitch.cents / 100, s = [1, 2, 3, 4, 5, 6].reduce((x, y) => (Math.abs(OPEN[y] - exact) < Math.abs(OPEN[x] - exact) ? y : x));
    const cents = (exact - OPEN[s]) * 100;
    avg = avg === null || s !== cur ? cents : avg * 0.7 + cents * 0.3; cur = s;
    $$("[data-s]", el).forEach(b => b.classList.toggle("at", +b.dataset.s === s));
    moveDial(el, avg);
    if (Math.abs(avg) <= 5) { stringsDone[s] = (stringsDone[s] || 0) + 1; if (stringsDone[s] > 5) { ok.add(s); $(`[data-s="${s}"]`, el).classList.add("ok"); } } else { stringsDone[s] = 0; if (Math.abs(avg) > 12) { ok.delete(s); $(`[data-s="${s}"]`, el).classList.remove("ok"); } }
    const name = `String ${s} (${STRING_NAMES[s]})`;
    say(ok.size === 6 ? "All six strings are in tune." : Math.abs(avg) <= 5 ? `${name} is in tune.` : Math.abs(avg) > 250 ? `That's a long way from any string's note. Check which string you're on.` : `${name}: ${avg < 0 ? "a bit flat, tighten it" : "a bit sharp, loosen it"}.`, Math.abs(avg) <= 5 ? "good" : "");
    if (ok.size === 6) ready?.();
  });
}

/* ---- Listen ---- */
let listenTab = "name";
function listenView() {
  html(`<div class="seg" role="group" aria-label="Mode"><button data-t="name" aria-pressed="${listenTab === "name"}">What am I playing?</button><button data-t="tune" aria-pressed="${listenTab === "tune"}">Tuner</button></div><div id="pane"></div>`);
  $$("[data-t]").forEach(b => (b.onclick = () => { listenTab = b.dataset.t; route(true); }));
  const el = $("#pane");
  if (listenTab === "tune") { el.innerHTML = `<h1>Tuner</h1><div class="step"></div>`; return tuner($(".step", el)); }
  neck([]);
  el.innerHTML = `<div class="read"><div><div class="heard" role="status" aria-live="polite"></div><p class="say"></p><div class="go"><button class="main" id="on">Turn on mic</button></div></div><div class="side">${DIAL}<figure class="big" style="max-width:190px;margin:auto"></figure></div></div><h3 style="margin:22px 0 8px">Heard so far</h3><div class="log"></div>`;
  const heard = $(".heard", el), say = $(".say", el), fig = $("figure", el), log = [];
  let key = "", n = 0, shown = "", pluck = 0, logged = -1;
  micView = () => {
    $("#on").hidden = mic.on;
    if (shown && mic.on) return;
    shown = ""; heard.textContent = "?"; fig.innerHTML = "";
    say.textContent = mic.on ? "Play a note or strum a chord, and let it ring." : mic.error || "Play anything and the app will name it.";
  };
  onLeave(() => { micView = null; });
  micView();
  $("#on").onclick = () => startMic();
  listen(a => {
    moveDial(el, a.kind === "note" ? a.pitch.cents : null);
    if (a.onset) pluck++;
    if (a.fading) return;
    if (a.kind !== "note" && a.kind !== "chord") return;
    const k = a.kind === "note" ? "n" + a.pitch.midi : a.chord;
    n = k === key ? n + 1 : 1; key = k;
    if (n < 3) return;
    if (k !== shown || pluck !== logged) {
      shown = k;
      $(".dial", el).hidden = a.kind === "chord";
      if (a.kind === "note") {
        const d = placeOf(a.pitch.midi);
        heard.textContent = noteName(a.pitch.midi); fig.innerHTML = "";
        say.textContent = a.pitch.midi < 40 ? "A single note, below the low E string." : `A single note: string ${d.s}, ${d.f ? "fret " + d.f : "open"}${d.s < 6 && OPEN[d.s + 1] + 15 >= a.pitch.midi ? `, or string ${d.s + 1}, fret ${a.pitch.midi - OPEN[d.s + 1]}` : ""}.`;
      } else {
        heard.textContent = a.chord; fig.innerHTML = box(a.chord);
        say.textContent = `${chordLabel(a.chord)}: ${chordTones(a.chord).map(p => NAMES[p]).join(", ")}.`;
      }
      if (pluck === logged) log.pop();                               // same pluck, better reading
      logged = pluck;
      log.push(a.kind === "note" ? noteName(a.pitch.midi) : a.chord);
      $(".log", el).innerHTML = log.slice(-16).map(x => `<span>${x}</span>`).join("");
    }
  });
}

/* ---- Chords ---- */
const FAMILIES = {
  "Start here": ["Em", "D", "A", "G", "C", "Am", "E"], Major: ["A", "B", "C", "D", "E", "F", "G", "F#", "A#"], Minor: ["Am", "Bm", "Cm", "Dm", "Em", "Fm", "Gm", "F#m", "C#m"],
  Sevenths: ["A7", "B7", "C7", "D7", "E7", "G7", "Am7", "Dm7", "Em7", "Bm7", "Cmaj7", "Fmaj7"], Suspended: ["Asus2", "Asus4", "Dsus2", "Dsus4", "Esus4"], Power: ["E5", "A5", "D5", "G5", "C5", "F5", "B5"],
};
let family = "Start here";
function chordsView() {
  neck([]);
  html(`<h1>Chords</h1><div class="chips">${Object.keys(FAMILIES).map(f => `<button data-f="${f}" aria-pressed="${f === family}">${f}</button>`).join("")}<input id="find" type="text" placeholder="Find, e.g. Bbm7" aria-label="Find any chord" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="grid"></div>`);
  const draw = list => { $(".grid").innerHTML = list.map(c => `<button data-c="${c}">${box(c)}<b>${c}</b></button>`).join("") || "<p>No chord by that name. Try C, F#m, Bb7 or Dsus4.</p>"; $$("[data-c]").forEach(b => (b.onclick = () => { location.hash = "#chord-" + b.dataset.c.replace("#", "sharp"); })); };
  draw(FAMILIES[family]);
  $$("[data-f]").forEach(b => (b.onclick = () => { family = b.dataset.f; chordsView(); }));
  $("#find").oninput = e => { const v = e.target.value.trim(), c = chordId(v.charAt(0).toUpperCase() + v.slice(1)); draw(!v ? FAMILIES[family] : c ? [c] : []); };
}
function chordView(raw) {
  const name = chordId(raw.replace("sharp", "#"));
  if (!name) return chordsView();
  neck(chordDots(name));
  html(`<div class="crumb"><a href="#chords">All chords</a></div><h1>${chordLabel(name)}</h1><div class="step"></div>`);
  const tip = LESSONS.flatMap(l => l.steps).find(s => s.type === "chord" && s.name === name)?.tip;
  chordDrill($(".step"), name, tip || (shape(name).barre ? "Lay your index finger flat across the strings as the bar, then add the others." : splitChord(name).q === "5" ? "Play only the strings shown and let your index finger mute the rest." : ""), 4, practised);
}

/* ---- Songs ---- */
const songOpts = s => ({ bars: s.bars, beats: s.beats, bpm: s.bpm, strum: s.strum, mode: s.bars.some(b => b.notes.length) && s.level > 6 ? "tab" : "chords", choose: true, tabName: s.bars.some(b => b.text !== undefined) || s.level > 6 ? "Picking in tab" : "Melody in tab" });
function scored(s, kind, pct, whole, speed) {
  practised();
  if (kind === "along" && whole && speed >= 0.7 && pct > (store.best[s.id] || 0)) { store.best[s.id] = pct; save(); }
}
let filter = "all";
function songsView() {
  neck([]);
  const k = known(), all = [...store.mine, ...SONGS], fits = s => chordsIn(s).every(c => k.has(chordId(c)));
  const list = all.filter(s => filter === "all" || (filter === "ready" ? fits(s) : filter === "mine" ? store.mine.includes(s) : s.level >= +filter[0] && s.level <= +filter[2]));
  html(`<div class="hero" style="margin-bottom:0"><h1>Songs</h1><a class="btn" href="#add-song">Add your own song</a></div>
    <div class="chips">${[["all", "All"], ["ready", "I know the chords"], ["1-3", "Easy"], ["4-5", "Medium"], ["6-7", "Hard"], ["mine", "Mine"]].map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === filter}">${t}</button>`).join("")}</div>
    ${list.map(s => `<article class="song"><div><h3><a href="#song-${s.id}">${esc(s.title)}</a></h3><p>${esc(s.by || "Added by you")}</p></div><div><p>${esc(s.about || "")}</p><div class="ch">${chordsIn(s).map(c => `<span class="${k.has(chordId(c)) ? "known" : ""}">${esc(c)}</span>`).join("")}</div></div><a class="btn" href="#song-${s.id}">${store.best[s.id] ? `Best ${store.best[s.id]}%` : "Play"}</a></article>`).join("") || `<p>${filter === "mine" ? "Nothing here yet. Paste in the chords to a song you love." : "No songs yet. Each chord lesson you finish unlocks more."}</p>`}
    <p class="key">Green chords are ones you've finished a lesson on.</p>`);
  $$("[data-v]").forEach(b => (b.onclick = () => { filter = b.dataset.v; songsView(); }));
}
function songView(id) {
  const s = song(id);
  if (!s) return songsView();
  const mine = store.mine.includes(s);
  html(`<div class="crumb"><a href="#songs">All songs</a>${mine ? `<span><a href="#edit-${s.id}">Edit</a></span>` : ""}</div><h1>${esc(s.title)}</h1><p style="margin-top:8px">${esc([s.by, s.about].filter(Boolean).join(". "))}</p><div class="player"></div>`);
  play($(".player"), { ...songOpts(s), done: (...a) => scored(s, ...a) });
}
function editSong(id) {
  neck([]);
  const old = id && store.mine.find(s => s.id === id), d = old ? { title: old.title, sheet: old.sheet, beats: old.beats, bpm: old.bpm } : store.draft || { title: "", sheet: "", beats: 4, bpm: 80 };
  html(`<div class="crumb"><a href="#songs">All songs</a></div><h1>${old ? "Edit song" : "Add your own song"}</h1><p style="margin-top:10px">Paste a chord sheet you have. Put chords in square brackets inside the words, or on their own line above them. Each chord becomes one bar, so write it twice if it lasts two.</p>
    <form><label>Title<input id="song-title" type="text" required maxlength="80" value="${esc(d.title)}"></label><label>Chords and words<textarea id="song-sheet" required spellcheck="false" placeholder="[G]Words of the first bar [D]and the second&#10;&#10;G            D&#10;Or like this, with chords above"></textarea></label>
    <div class="set"><label>Beats in a bar <select id="song-beats">${[3, 4].map(n => `<option${n === +d.beats ? " selected" : ""}>${n}</option>`).join("")}</select></label><label>Speed <input id="song-bpm" type="range" min="50" max="160" step="2" value="${+d.bpm}"><output>${+d.bpm} bpm</output></label></div>
    <p class="say" role="status"></p><div class="go"><button class="main">Save and play</button>${old ? `<button type="button" id="del">Delete song</button>` : ""}</div></form>`);
  const f = $("form"), sheet = $("#song-sheet"); sheet.value = d.sheet;
  const read = () => ({ title: $("#song-title").value.trim(), sheet: sheet.value, beats: +$("#song-beats").value, bpm: +$("#song-bpm").value });
  const look = () => { const r = parseSheet(sheet.value, +$("#song-beats").value); $(".say").textContent = r.bars.length ? `${plural(r.bars.length, "bar")}, using ${chordsIn(r).join(", ")}.${r.bad.length ? ` Skipped, not chords I know: ${r.bad.join(", ")}.` : ""}` : sheet.value.trim() ? "I can't find any chords yet." : ""; return r; };
  f.oninput = () => { $("#song-bpm").nextElementSibling.textContent = $("#song-bpm").value + " bpm"; look(); if (!old) { store.draft = read(); save(); } };
  look();
  f.onsubmit = e => {
    e.preventDefault();
    const v = read(), r = look();
    if (!r.bars.length) return sheet.focus();
    const s = { ...v, id: old?.id || "mine-" + Date.now().toString(36), level: 0, strum: v.beats === 3 ? "D-DUDU" : "D-DU-UDU", bars: r.bars };
    if (old) Object.assign(old, s); else { store.mine.unshift(s); store.draft = null; }
    save(); location.hash = "#song-" + s.id;
  };
  if (old) $("#del").onclick = e => { if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = "Tap again to delete"; return; } store.mine = store.mine.filter(s => s !== old); save(); location.hash = "#songs"; };
}

function options() {
  neck([]);
  html(`<h1>Options</h1><div class="step"><label class="opt"><input id="left" type="checkbox" ${store.left ? "checked" : ""}> I play left-handed (mirrors the neck and chord boxes)</label>
    <div><h3>Getting heard clearly</h3><p>Put your phone or laptop within about half a metre of the guitar, somewhere quiet. Use headphones with Play in time, so the click doesn't reach the microphone. An electric guitar needs its amp on.</p></div>
    <div><h3>Your progress</h3><p>Progress, scores and your own songs are kept in this browser only. Clearing its data removes them.</p><button id="reset">Start the course again</button></div></div>`);
  $("#left").onchange = e => { store.left = e.target.checked; save(); drawNeck(); };
  $("#reset").onclick = e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to clear lessons and scores"; return; } store = { ...blank, mine: store.mine, left: store.left, done: {}, best: {}, changes: {}, days: [], opened: [] }; save(); b.textContent = "Cleared"; b.disabled = true; };
}

/* ---- Moving between screens ---- */
function leave() { cleanup.forEach(f => f()); cleanup = []; }
function route(stay) {
  leave();
  const h = decodeURIComponent(location.hash.slice(1)) || "learn", go = (p, f) => h.startsWith(p) && (f(h.slice(p.length)), true);
  go("lesson-", lesson) || go("chord-", chordView) || go("song-", songView) || go("edit-", editSong) || ({ listen: listenView, chords: chordsView, songs: songsView, "add-song": () => editSong(), options }[h] || learn)();
  const top = { lesson: "learn", chord: "chords", song: "songs", edit: "songs", add: "songs" }[h.split("-")[0]] || h;
  $$("nav a").forEach(a => (a.hash === "#" + top || (top === "learn" && a.hash === "#learn") ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (stay !== "first") { scrollTo(0, 0); view.focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => route());
route("first");

if ("serviceWorker" in navigator && /(^|\.)github\.io$|^localhost$/.test(location.hostname)) navigator.serviceWorker.register("sw.js").catch(() => { /* works online only */ });
