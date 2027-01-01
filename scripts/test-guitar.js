/* Checks the guitar app's listening engine against a synthesised guitar, and the song and lesson data. */
import { pluck } from "../guitar/lib/synth.js";
import { analyse, checkChord, checkNotes, Onsets } from "../guitar/lib/detect.js";
import { OPEN, freqOf, shape, shapeMidis, noteName } from "../guitar/lib/music.js";

const SR = 48000;
let seed = 7, failed = 0;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const check = (label, ok, extra = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? "  " + extra : ""}`); };

/* A strum as a phone hears it: slightly out of tune, uneven strings, weak bass, room noise. */
function play(midis, { secs = 1, gap = 0.015, gain = 0.12, noise = 0.0015, detune = 8, rate = SR } = {}) {
  const out = new Float32Array(rate * secs);
  midis.forEach((m, k) => {
    const s = pluck(freqOf(m + (rand() * 2 - 1) * detune / 100), rate, secs, { bright: 0.35 + rand() * 0.5, rand }), at = Math.floor(k * gap * rate), v = gain * (0.55 + rand() * 0.45);
    for (let i = at; i < out.length; i++) out[i] += s[i - at] * v;
  });
  let prev = 0, hp = 0;
  const a = 1 / (1 + 2 * Math.PI * 140 / rate);
  for (let i = 0; i < out.length; i++) { hp = a * (hp + out[i] - prev); prev = out[i]; out[i] = hp + (rand() * 2 - 1) * noise; }
  return out;
}
const at = (b, t, rate = SR) => b.subarray(Math.floor(t * rate) - 16384, Math.floor(t * rate));

let good = 0, all = 0, worst = 0;
for (const rate of [44100, 48000]) for (let s = 1; s <= 6; s++) for (let f = 0; f <= 12; f++) {
  const m = OPEN[s] + f, r = analyse(at(play([m], { detune: 0, rate }), 0.45, rate), rate);
  all++;
  if (r.kind === "note" && r.pitch.midi === m) { good++; worst = Math.max(worst, Math.abs(r.pitch.cents)); } else if (process.env.V) console.log(s, f, noteName(m), r.kind, r.pitch, r.chord);
}
check("single notes named correctly, every string to fret 12", good / all > 0.95, `${good}/${all}, tuner error up to ${worst} cents`);
check("tuner within 5 cents", worst <= 5);

const COMMON = ["Em", "E", "Am", "A", "D", "Dm", "G", "C", "F", "Bm", "E7", "A7", "D7", "G7", "B7", "C7", "Am7", "Em7", "Fmaj7", "Cmaj7", "E5", "A5", "G5", "F#m", "Gm", "A#"];
good = all = 0; let accepted = 0; const wrong = {};
for (const name of COMMON) for (let k = 0; k < 12; k++) {
  const r = analyse(at(play(shapeMidis(shape(name)), { gap: k % 2 ? 0.012 : 0.03 }), 0.7), SR);
  all++;
  if (r.kind === "chord" && r.chord === name) good++; else { const w = name + ">" + (r.kind === "chord" ? r.chord : r.kind); wrong[w] = (wrong[w] || 0) + 1; }
  if (checkChord(r, name).ok) accepted++;
}
check("chords named correctly", good / all > 0.88, `${good}/${all} ${JSON.stringify(wrong)}`);
check("right chord accepted", accepted / all > 0.92, `${accepted}/${all}`);

/* The mix-ups a beginner actually makes must be caught. */
let slipped = 0; all = 0; const slips = {};
for (const [want, got] of [["E", "Em"], ["Em", "E"], ["A", "Am"], ["Am", "A"], ["D", "Dm"], ["Dm", "D"], ["G", "Em"], ["Em", "G"], ["C", "Am"], ["Am", "C"], ["G", "D"], ["C", "G"], ["D", "A"], ["F", "C"], ["G", "C"], ["Bm", "D"], ["A", "E"], ["Em", "D"], ["D", "Em"], ["F", "Am"]]) for (let k = 0; k < 10; k++) {
  all++;
  if (checkChord(analyse(at(play(shapeMidis(shape(got))), 0.7), SR), want).ok) { slipped++; slips[want + "<" + got] = (slips[want + "<" + got] || 0) + 1; }
}
check("wrong chord rejected", slipped / all < 0.04, `${slipped}/${all} slipped through ${JSON.stringify(slips)}`);

good = all = 0;
for (let m = 40; m < 69; m++) { const r = analyse(at(play([m]), 0.5), SR); all += 3; good += checkNotes(r, [m]) + !checkNotes(r, [m + 1]) + !checkNotes(r, [m + 2]); }
check("tab notes: right accepted, neighbours rejected", good / all > 0.97, `${good}/${all}`);
good = all = 0;
for (const c of ["E5", "A5", "D5", "G5"]) for (let k = 0; k < 8; k++) { all++; good += checkNotes(analyse(at(play(shapeMidis(shape(c))), 0.6), SR), shapeMidis(shape(c)).slice(0, 2)); }
check("two-note steps accepted", good / all > 0.9, `${good}/${all}`);

let bad = 0; all = 0;
for (const [want, got] of [["E5", "F5"], ["A5", "G5"], ["D5", "A5"], ["G5", "E5"], ["A5", "D5"]]) for (let k = 0; k < 6; k++) { all++; bad += checkNotes(analyse(at(play(shapeMidis(shape(got))), 0.6), SR), shapeMidis(shape(want)).slice(0, 2)); }
check("wrong two-note steps rejected", bad / all < 0.07, `${bad}/${all}`);

/* Eight strums, half a second apart. */
let found = 0, extra = 0;
for (const name of ["G", "Em", "D", "Am"]) {
  const b = new Float32Array(SR * 5);
  for (let k = 0; k < 8; k++) play(shapeMidis(shape(name)), { secs: 0.52, noise: 0.0005 }).forEach((v, i) => { b[Math.floor((0.5 + k / 2) * SR) + i] += v; });
  const o = new Onsets(), hits = [];
  for (let t = 0.1; t < 5; t += 0.0167) if (o.feed(b.subarray(Math.floor(t * SR) - 2048, Math.floor(t * SR)), SR, t)) hits.push(t);
  for (let k = 0; k < 8; k++) if (hits.some(h => h - (0.5 + k / 2) > -0.02 && h - (0.5 + k / 2) < 0.12)) found++;
  extra += hits.length;
}
check("strums counted", found >= 30 && extra <= 36, `${found}/32 found, ${extra} heard`);
const quiet = analyse(new Float32Array(16384).map(() => (rand() - 0.5) * 0.002), SR);
check("quiet room stays quiet", quiet.kind === "silence");
let falseAlarm = 0;
for (let k = 0; k < 30; k++) { const r = analyse(new Float32Array(16384).map(() => (rand() - 0.5) * 0.1), SR); if (r.kind === "note" || r.kind === "chord") falseAlarm++; }
check("hiss is not music", falseAlarm <= 1, `${falseAlarm}/30`);

const content = await import("../guitar/lib/content.js").catch(e => (e.code === "ERR_MODULE_NOT_FOUND" ? null : Promise.reject(e)));
if (content) for (const p of content.problems()) check(p, false);
if (content) check(`${content.SONGS.length} songs and ${content.LEVELS.flatMap(l => l.lessons).length} lessons are well formed`, !content.problems().length);
process.exit(failed ? 1 : 0);
