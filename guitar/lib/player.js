/* Plays a song or exercise three ways:
     hear  - the app plays it
     wait  - the learner plays, and it moves on only when it hears the right note or chord
     along - keeps time with a click and scores what it hears */
import { OPEN, chordLabel, noteName, shape, shapeMidis, STRING_NAMES } from "./music.js";
import { checkChord, checkNotes } from "./detect.js";
import { click, hush, mic, now, startMic, strum, wake } from "./audio.js";
import { chordBox, esc, tabPicture } from "./draw.js";

const midisOf = fr => fr.map(({ s, f }) => OPEN[s] + f).sort((a, b) => a - b);
const where = ({ s, f }) => (f ? `string ${s}, fret ${f}` : `string ${s} (${STRING_NAMES[s]}), open`);

export class Player {
  /* opts: bars, beats, bpm, strum, mode "tab" | "chords", neck(dots), left, done(kind, score) */
  constructor(el, opts) {
    Object.assign(this, opts);
    this.el = el; this.speed = 1; this.from = 0; this.to = this.bars.length - 1; this.loop = false; this.run = null; this.pos = 0;
    this.both = this.bars.some(b => b.notes.length) && this.bars.some(b => b.chords.length) && this.choose;
    this.onMic = a => this.hear(a);
    this.build();
  }
  build() {
    let t = 0; this.starts = []; this.steps = []; this.segs = [];
    this.bars.forEach((b, n) => {
      this.starts.push(t);
      b.chords.forEach((c, k) => this.segs.push({ t: t + c.at, dur: (b.chords[k + 1]?.at ?? b.beats) - c.at, bar: n, chord: c.name }));
      if (this.mode === "tab") b.notes.forEach(x => this.steps.push({ ...x, t: t + x.at, bar: n }));
      t += b.beats;
    });
    this.length = t;
    if (this.mode === "chords") this.steps = this.segs;
    const pic = this.mode === "tab" ? tabPicture(this.bars) : null;
    this.x = pic?.x;
    const opt = (sel) => this.bars.map((_, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${i + 1}</option>`).join("");
    this.el.innerHTML = `
      ${this.both ? `<div class="seg" role="group" aria-label="What to play"><button data-m="chords" aria-pressed="${this.mode === "chords"}">Chords</button><button data-m="tab" aria-pressed="${this.mode === "tab"}">${this.tabName || "Melody in tab"}</button></div>` : ""}
      <div class="stage ${this.mode}">
        ${this.mode === "chords" ? `<div class="now"></div>` : ""}
        <div class="sheet">${pic ? pic.svg : `<div class="bars">${this.bars.map((b, n) => `<div class="cell">${b.chords.length ? "" : `<div><b>&nbsp;</b><span>${this.words(n, 0, b.beats)}</span></div>`}${this.segs.map((s, i) => (s.bar !== n ? "" : `<div data-i="${i}"><b>${esc(s.chord)}</b><span>${this.words(n, s.t - this.starts[n], s.t - this.starts[n] + s.dur)}</span></div>`)).join("")}</div>`).join("")}</div>`}</div>
      </div>
      <p class="say" role="status"></p>
      <div class="go"><button data-go="wait" class="main">Play it, I'll wait</button><button data-go="hear">Hear it</button><button data-go="along">Play in time</button></div>
      <div class="set">
        <label>Speed <input id="speed" type="range" min="40" max="120" step="5" value="${this.speed * 100}"><output>${this.tempo()}</output></label>
        ${this.bars.length > 2 ? `<label>Bars <select id="bar-from" aria-label="First bar">${opt(this.from)}</select> to <select id="bar-to" aria-label="Last bar">${opt(this.to)}</select></label><label><input id="loop" type="checkbox"${this.loop ? " checked" : ""}> Loop</label>` : ""}
        ${this.mode === "chords" && this.strum ? `<span class="pattern" aria-label="Strum pattern">${arrows(this.strum)}</span>` : ""}
      </div>`;
    const q = s => this.el.querySelector(s);
    this.say_ = q(".say"); this.cursor = q(".cursor"); this.roll = q(".roll");
    this.marks = [...this.el.querySelectorAll("[data-i]")];
    this.el.querySelectorAll("[data-m]").forEach(b => (b.onclick = () => { this.stop(); this.mode = b.dataset.m; this.build(); }));
    this.el.querySelectorAll("[data-go]").forEach(b => (b.onclick = () => (this.run?.kind === b.dataset.go ? this.stop() : this.start(b.dataset.go))));
    q("#speed").oninput = e => { this.speed = e.target.value / 100; e.target.nextElementSibling.textContent = this.tempo(); if (this.run && this.run.kind !== "wait") this.stop(); };
    if (q("#loop")) {
      q("#loop").onchange = e => { this.loop = e.target.checked; };
      q("#bar-from").onchange = e => { this.from = +e.target.value; if (this.to < this.from) q("#bar-to").value = this.to = this.from; this.stop(); };
      q("#bar-to").onchange = e => { this.to = +e.target.value; if (this.from > this.to) q("#bar-from").value = this.from = this.to; this.stop(); };
    }
    this.rest();
  }
  words(bar, a, b) {
    const B = this.bars[bar];
    if (B.text !== undefined) return esc(B.text);
    return esc(B.notes.filter(n => n.at >= a && n.at < b && n.word).map(n => n.word + " ").join("").replace(/- /g, ""));
  }
  tempo() { return Math.round(this.bpm * this.speed) + " bpm"; }
  say(msg, kind = "") { this.say_.textContent = msg; this.say_.className = "say " + kind; }
  range() { return this.steps.map((s, i) => i).filter(i => this.steps[i].bar >= this.from && this.steps[i].bar <= this.to); }
  rest() {
    const r = this.range();
    this.pos = r[0] ?? 0;
    if (r.length) this.show(this.pos);
    this.say(!r.length ? "Nothing to play in these bars." : this.mode === "tab" ? `Starts on ${this.steps[this.pos].frets.map(where).join(" and ")}.` : `Starts on ${chordLabel(this.steps[this.pos].chord)}.`);
  }
  show(i) {
    const s = this.steps[i];
    if (!s) return;
    this.marks.forEach((m, k) => m.classList.toggle("on", k === i));
    if (this.mode === "tab") { if (!this.run || this.run.kind === "wait") this.scroll(s.t, true); this.neck(s.frets); } else {
      const next = this.steps.slice(i + 1).find(n => n.chord !== s.chord);
      this.el.querySelector(".now").innerHTML = `<figure>${chordBox(s.chord, this.left)}<figcaption>${esc(s.chord)}</figcaption></figure>${next ? `<figure class="next">${chordBox(next.chord, this.left)}<figcaption>Next: ${esc(next.chord)}</figcaption></figure>` : ""}`;
      const sh = shape(s.chord);
      this.neck(sh.frets.map((f, k) => (f === null ? null : { s: 6 - k, f, n: f ? sh.fingers[k] : 0 })).filter(Boolean));
      if (this.run) { const c = this.marks[i].closest(".cell"), b = c.getBoundingClientRect(); const head = this.el.querySelector(".now").getBoundingClientRect(), top = head.right > b.left ? head.height : 20; if (b.bottom > innerHeight - 90 || b.top < top) scrollBy(0, b.top - top - 20); }
    }
  }
  scroll(beat, smooth) {
    const px = this.x(beat);
    this.cursor.hidden = false; this.cursor.style.transform = `translateX(${px}px)`;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (smooth) this.roll.scrollTo({ left: px - this.roll.clientWidth * 0.3, behavior: calm ? "auto" : "smooth" });
    else this.roll.scrollLeft = px - this.roll.clientWidth * 0.3;
  }
  async start(kind) {
    this.stop();
    const idx = this.range(), token = (this.token = {});
    if (!idx.length) return;
    try { await wake(); } catch { /* sound stays off */ }
    if (kind !== "hear" && !(await startMic())) { if (token === this.token) this.say(mic.error + " You can still use Hear it and play along by eye.", "bad"); return; }
    if (token !== this.token || !this.el.isConnected) return;
    this.marks.forEach(m => m.classList.remove("hit", "miss"));
    this.run = { kind, idx, at: 0, hits: new Set(), fresh: false, good: 0, since: now(), sent: -1, wrong: 0 };
    const b = this.el.querySelector(`[data-go="${kind}"]`);
    b.dataset.label = b.textContent; b.textContent = "Stop"; b.classList.add("stop");
    if (kind !== "hear") mic.subs.add(this.onMic);
    if (kind === "wait") { this.show(idx[0]); this.prompt(); return; }
    this.beat0 = this.starts[this.from]; this.beat1 = this.to + 1 < this.bars.length ? this.starts[this.to + 1] : this.length;
    this.lead = kind === "along" ? this.beats * 2 - (this.bars[this.from].beats < this.beats ? this.bars[this.from].beats : this.beats) : 0;
    this.clock(now() + 0.15);
    this.events = kind === "hear" ? this.score() : this.clicks();
    this.show(idx[0]);
    this.say(kind === "hear" ? "Listen and follow the cursor." : `Count-in: ${this.lead} clicks, then play.`);
    requestAnimationFrame(() => this.tick());
  }
  clock(t0) { this.t0 = t0; this.sec = 60 / (this.bpm * this.speed); this.run.next = 0; }
  time(beat) { return this.t0 + (beat - this.beat0 + this.lead) * this.sec; }
  score() {
    const e = [];
    if (this.mode === "tab") for (const i of this.run.idx) { const s = this.steps[i]; e.push({ t: s.t, play: when => strum(midisOf(s.frets), { when, dur: Math.max(s.dur * this.sec * 1.05, 0.25), gap: 0.004, gain: s.tech ? 0.35 : 0.5 }) }); }
    else for (let n = this.from; n <= this.to; n++) for (let k = 0; k < this.bars[n].beats * 2; k++) {
      const c = (this.strum || "D-".repeat(this.beats))[k], t = this.starts[n] + k / 2, seg = this.segs.findLast(s => s.t <= t);
      if (c === "-" || !c || !seg || seg.bar > n) continue;
      const m = shapeMidis(shape(seg.chord));
      e.push({ t, play: when => strum(c === "U" ? m.slice(-3) : m, { when, up: c === "U", dur: this.sec, gap: 0.012 }) });
    }
    return e;
  }
  clicks() {
    const e = [], first = this.beat0 - this.lead;
    for (let t = first; t < this.beat1 - 0.01; t++) {
      const n = t < this.beat0 ? -1 : this.starts.findLastIndex(s => s <= t + 0.01);
      const inBar = n < 0 ? (t - first) % this.beats : t - this.starts[n];
      e.push({ t, play: when => click(when, Math.abs(inBar) < 0.01 && !(n >= 0 && this.bars[n].beats < this.beats)) });
    }
    return e;
  }
  tick() {
    const r = this.run;
    if (!r || r.kind === "wait") return;
    if (!this.el.isConnected) return this.stop();
    const t = now(), beat = this.beat0 - this.lead + (t - this.t0) / this.sec;
    while (r.next < this.events.length && this.time(this.events[r.next].t) < t + 0.18) { const e = this.events[r.next++]; e.play(Math.max(this.time(e.t), t)); }
    let cur = r.idx[0];
    for (const i of r.idx) if (this.steps[i].t <= beat + 0.02) cur = i;
    if (cur !== this.pos) { this.pos = cur; this.show(cur); }
    if (this.mode === "tab") this.scroll(Math.max(beat, this.beat0));
    if (r.kind === "along") {
      if (beat < this.beat0) this.say(`${Math.ceil(this.beat0 - beat)}`, "count");
      else if (!r.begun) { r.begun = true; this.say("Play!"); }
      for (const i of r.idx) if (!r.hits.has(i) && t > this.time(this.steps[i].t + this.steps[i].dur) + 0.45) this.marks[i].classList.add("miss");
    }
    if (t > this.time(this.beat1) + (r.kind === "along" ? 0.5 : 0.3)) {
      const pct = Math.round(100 * r.hits.size / r.idx.length), kind = r.kind;
      if (kind === "along") this.done?.("along", pct, this.from === 0 && this.to === this.bars.length - 1, this.speed, this.mode);
      if (this.loop) {
        r.hits.clear(); r.begun = false; this.marks.forEach(m => m.classList.remove("hit", "miss"));
        this.clock(t + 0.1);
      } else {
        this.stop(true);
        this.say(kind === "hear" ? "Your turn." : pct >= 90 ? `${pct}% on time. Superb.` : pct >= 70 ? `${pct}% on time. Good, and the red ones are worth a loop.` : `${pct}% on time. Slow it down a little and loop the red bars.`, pct >= 70 ? "good" : "");
        return;
      }
    }
    requestAnimationFrame(() => this.tick());
  }
  matches(step, a) { return this.mode === "chords" ? checkChord(a, step.chord).ok : checkNotes(a, midisOf(step.frets)); }
  prompt() {
    const s = this.steps[this.run.idx[this.run.at]];
    this.say(this.mode === "chords" ? `Strum ${s.chord}.` : (s.tech ? { h: "Hammer on to ", p: "Pull off to ", s: "Slide to " }[s.tech] : "Play ") + s.frets.map(where).join(" and ") + ".");
  }
  hear(a) {
    const r = this.run;
    if (!this.el.isConnected) return this.stop();
    if (!r) return;
    if (r.kind === "along") {
      const t = a.t - 0.06;
      for (const i of r.idx) {
        const s = this.steps[i];
        if (r.hits.has(i) || t < this.time(s.t) - 0.12 || t > this.time(s.t + Math.max(s.dur, 0.5)) + 0.3) continue;
        if (this.matches(s, a)) { r.hits.add(i); this.marks[i].classList.remove("miss"); this.marks[i].classList.add("hit"); }
      }
      return;
    }
    const i = r.idx[r.at], s = this.steps[i], prev = r.at ? this.steps[r.idx[r.at - 1]] : null;
    if (a.onset) { r.fresh = true; r.heard = a.t; r.told = false; }
    // A clearly different single note counts even if its attack was too soft to spot.
    const changed = this.mode === "tab" && a.kind === "note" && (!prev || midisOf(prev.frets).join() !== midisOf(s.frets).join());
    if ((r.fresh || changed || (s.tech && a.kind !== "silence")) && this.matches(s, a)) {
      if (++r.good < 2) return;
      this.marks[i].classList.add("hit");
      Object.assign(r, { at: r.at + 1, good: 0, fresh: false, told: true, wrong: 0 });
      if (r.at >= r.idx.length) {
        this.done?.("wait", 100, this.from === 0 && this.to === this.bars.length - 1, 1, this.mode);
        if (this.loop) { r.at = 0; this.marks.forEach(m => m.classList.remove("hit")); } else { this.stop(true); this.say("You played every one. Now try it in time.", "good"); return; }
      }
      this.pos = r.idx[r.at]; this.show(this.pos); this.prompt();
      return;
    }
    r.good = 0;
    if (r.fresh && !r.told && a.t - r.heard > 0.45 && a.kind !== "silence" && a.kind !== "unsure") {
      r.told = true;
      if (this.mode === "chords") this.say(checkChord(a, s.chord).hint || `Strum ${s.chord} again.`, "bad");
      else if (a.kind === "note") this.say(`That was ${noteName(a.pitch.midi)}. You want ${s.frets.map(f => noteName(OPEN[f.s] + f.f)).join(" and ")}: ${s.frets.map(where).join(" and ")}.`, "bad");
    }
  }
  stop(quiet) {
    this.token = null;
    if (!this.run) return;
    const b = this.el.querySelector(`[data-go="${this.run.kind}"]`);
    b.textContent = b.dataset.label; b.classList.remove("stop");
    if (this.run.kind !== "wait" && !quiet) hush();
    this.run = null; mic.subs.delete(this.onMic);
    if (!quiet) this.rest();
  }
}
export const arrows = p => [...p].map((c, i) => `<i class="${c === "-" ? "air" : ""}"><b>${c === "D" ? "↓" : c === "U" ? "↑" : "·"}</b>${i % 2 ? "&amp;" : i / 2 + 1}</i>`).join("");
