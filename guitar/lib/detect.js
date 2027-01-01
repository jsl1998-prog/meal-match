/* Listening engine: turns a slice of microphone audio into "that was an A" or "that was a G chord".
   Pure functions, no browser APIs, so scripts/test-guitar.js can check them. */
import { NAMES, QUALITY, chordId, chordTones, freqOf, midiOf, pc, shape, OPEN } from "./music.js";

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = -2 * Math.PI / len;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(step * k), s = Math.sin(step * k);
      for (let i = k; i < n; i += len) {
        const j = i + half, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}

export const rmsOf = b => { let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };

/* McLeod pitch method: finds the repeat length of a single note. Needs at least ~85 ms of audio. */
export function detectPitch(buf, sr) {
  const n = buf.length >> 1, x = new Float32Array(n), rate = sr / 2;
  for (let i = 0; i < n; i++) x[i] = (buf[2 * i] + buf[2 * i + 1]) / 2;
  const maxLag = Math.min(Math.floor(rate / 68), n >> 1), nsdf = new Float32Array(maxLag + 1);
  for (let t = 0; t <= maxLag; t++) {
    let ac = 0, m = 0;
    for (let i = 0; i < n - t; i++) { ac += x[i] * x[i + t]; m += x[i] * x[i] + x[i + t] * x[i + t]; }
    nsdf[t] = m ? 2 * ac / m : 0;
  }
  let t = 1;
  while (t < maxLag && nsdf[t] > 0) t++;
  const peaks = [];
  while (t < maxLag) {
    while (t < maxLag && nsdf[t] <= 0) t++;
    let best = t;
    while (t < maxLag && nsdf[t] > 0) { if (nsdf[t] > nsdf[best]) best = t; t++; }
    if (best > 1 && best < maxLag) {
      const a = nsdf[best - 1], b = nsdf[best], c = nsdf[best + 1], d = (a - c) / (2 * (a - 2 * b + c) || 1);
      peaks.push({ lag: best + d, v: b - (a - c) * d / 4 });
    }
  }
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map(p => p.v)), p = peaks.find(q => q.v >= top * 0.93);
  const freq = rate / p.lag, exact = midiOf(freq), midi = Math.round(exact);
  return { freq, midi, cents: Math.round((exact - midi) * 100), clarity: p.v };
}

/* Strong partials between 75 Hz and 2 kHz, as { f, a } with the loudest at a = 1. */
export function spectralPeaks(buf, sr) {
  const n = buf.length, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = buf[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  fft(re, im);
  const hz = sr / n, lo = Math.floor(75 / hz), hi = Math.min(Math.ceil(2000 / hz), n / 2 - 2);
  const mag = new Float32Array(hi + 2);
  let max = 0;
  for (let i = lo - 1; i <= hi + 1; i++) { mag[i] = Math.hypot(re[i], im[i]); if (i >= lo && mag[i] > max) max = mag[i]; }
  const peaks = [];
  for (let i = lo; i <= hi; i++) {
    if (mag[i] < max * 0.02 || mag[i] <= mag[i - 1] || mag[i] < mag[i + 1]) continue;
    const a = Math.log(mag[i - 1] + 1e-12), b = Math.log(mag[i]), c = Math.log(mag[i + 1] + 1e-12);
    peaks.push({ f: (i + (a - c) / (2 * (a - 2 * b + c) || 1)) * hz, a: mag[i] / max });
  }
  return peaks;
}

/* How much of each of the 12 notes is sounding, strongest = 1. */
export function chromaOf(peaks) {
  const c = new Float32Array(12);
  for (const { f, a } of peaks) {
    const m = midiOf(f), r = Math.round(m), off = Math.abs(m - r);
    if (off > 0.4) continue;
    c[pc(r)] += Math.sqrt(a) * Math.cos(off * Math.PI) * (f > 900 ? 0.4 : f > 500 ? 0.7 : 1);
  }
  const top = Math.max(...c, 1e-9);
  return c.map(v => v / top);
}

/* A string also sounds its overtones: octave, fifth, octave, major third. Templates allow for that. */
const OVERTONES = [[0, 1], [0, 0.6], [7, 0.3], [0, 0.25], [4, 0.13]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const TEMPLATES = [];
for (let root = 0; root < 12; root++) for (const q of Object.keys(QUALITY)) {
  const t = new Array(12).fill(0);
  QUALITY[q].iv.forEach((iv, k) => { for (const [o, w] of OVERTONES) t[(root + iv + o) % 12] += w * (k === 0 ? 1.15 : 1); });
  TEMPLATES.push({ name: NAMES[root] + q, root, q, t: unit(t), cost: { "": 0, m: 0, 5: 0, 7: 0.015, m7: 0.022, maj7: 0.035, sus2: 0.055, sus4: 0.055 }[q] });
}
export function rankChords(peaks) {
  const c = unit([...chromaOf(peaks)]);
  const low = peaks.find(p => p.a > 0.12 && p.f < 260), bass = low ? pc(Math.round(midiOf(low.f))) : -1;
  return TEMPLATES.map(({ name, root, t, cost }) => {
    let s = -cost + (root === bass ? 0.03 : 0);
    for (let i = 0; i < 12; i++) s += c[i] * t[i];
    return { name, score: s };
  }).sort((a, b) => b.score - a.score);
}

/* Share of the sound that one note and its overtones would explain. Near 1 = single note. */
const explained = (peaks, f0) => {
  let hit = 0, all = 0;
  for (const { f, a } of peaks) {
    if (a < 0.1) continue;                                        // skip room noise
    const k = Math.round(f / f0);
    all += a;
    if (k > 0 && Math.abs(1200 * Math.log2(f / (k * f0))) < 45) hit += a;
  }
  return all ? hit / all : 0;
};

/* buf: the most recent ~1/3 s of audio (16384 samples). kind: silence | note | chord | unsure */
export function analyse(buf, sr, floor = 0.0015) {
  const recent = buf.subarray(buf.length - 4096), rms = rmsOf(recent);
  if (rms < floor) return { kind: "silence", rms, peaks: [] };
  const pitch = detectPitch(recent, sr), peaks = spectralPeaks(buf, sr), ranked = rankChords(peaks);
  const fit = pitch ? explained(spectralPeaks(recent, sr), pitch.freq) : 0;
  let kind = "unsure";
  if (pitch && pitch.clarity > 0.86 && pitch.freq > 76 && fit > 0.85) kind = "note";
  else if (ranked[0].score > 0.84 && peaks.length >= 4) kind = "chord";
  return { kind, rms, pitch, peaks, ranked, chord: ranked[0].name };
}

/* Did they play this chord? ok, plus a hint about what to fix. */
export function checkChord(a, name) {
  if (!a.ranked || a.kind === "silence") return { ok: false, hint: "" };
  if (a.kind === "note") return { ok: false, hint: "I hear one note. Strum across all the strings in the shape." };
  const id = chordId(name), best = a.ranked[0], mine = a.ranked.find(r => r.name === id);
  const chroma = chromaOf(a.peaks), sh = shape(id);
  const missing = chordTones(id).find(p => chroma[p] < 0.16);
  const ok = mine.score > 0.8 && (best.name === id || mine.score > best.score - 0.012) && missing === undefined;
  if (ok) return { ok, hint: "" };
  const strings = p => sh.frets.map((f, i) => (f !== null && pc(OPEN[6 - i] + f) === p ? 6 - i : 0)).filter(Boolean);
  if (missing !== undefined && strings(missing).length) {
    const s = strings(missing);
    return { ok, hint: `I can't hear the ${NAMES[missing]} on string ${s.join(" or ")}. Press closer to the fret and check no finger is touching it.` };
  }
  if (a.kind === "chord" && best.name !== id) return { ok, hint: `That sounds closer to ${best.name}. Check each finger against the diagram.` };
  return { ok, hint: "Nearly. Pick the strings one at a time and find the one that buzzes." };
}

/* Is this note in the sound, even if other strings are ringing? */
const sounding = (peaks, midi, min = 0.3) => {
  const near = (f, c = 45) => peaks.reduce((m, p) => (Math.abs(1200 * Math.log2(p.f / f)) < c ? Math.max(m, p.a) : m), 0);
  const f = freqOf(midi), one = near(f), two = near(2 * f);
  return one > min || (midi < 52 && two > min && near(3 * f) > min / 3);
};
export function checkNotes(a, midis) {
  if (!a.peaks || a.kind === "silence") return false;
  if (midis.length === 1) {
    if (a.kind === "note") return Math.abs(a.pitch.midi - midis[0]) % 12 === 0 && Math.abs(a.pitch.midi - midis[0]) <= 12;
    return sounding(a.peaks, midis[0]);
  }
  return midis.every(m => sounding(a.peaks, m, 0.08));
}

/* Spots each new pluck or strum as a jump in level. Feed it the newest samples with a time in seconds.
   The filter keeps the app's own high-pitched click from counting. */
export class Onsets {
  constructor() { this.hist = []; this.last = -1; }
  feed(samples, sr, time, floor = 0.004) {
    const k = 1 - Math.exp(-2 * Math.PI * 900 / sr);
    let a = 0, b = 0, sum = 0, n = 0;
    for (let i = 0; i < samples.length; i++) {
      a += k * (samples[i] - a); b += k * (a - b);
      if (i >= samples.length >> 2) { sum += b * b; n++; }
    }
    const e = Math.sqrt(sum / n);
    this.hist = this.hist.filter(h => time - h.t < 0.13);
    const low = this.hist.length ? Math.min(...this.hist.map(h => h.e)) : e;
    this.hist.push({ t: time, e });
    if (e > floor && e > low * 1.45 && time - this.last > 0.14) { this.last = time; this.hist = [{ t: time, e }]; return true; }
    return false;
  }
}
