/* Browser side of sound: the demo guitar, the click and the microphone. */
import { pluck } from "./synth.js";
import { analyse, Onsets, rmsOf } from "./detect.js";
import { freqOf } from "./music.js";

let ctx, out;
const cache = new Map();
export const now = () => (ctx ? ctx.currentTime : 0);
/* Must first run from a tap: phones keep sound locked until then. */
export function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
  }
  return ctx.state === "running" ? Promise.resolve() : ctx.resume();
}
let voices = [], quietUntil = 0;
function note(midi, when, dur, gain) {
  if (!cache.has(midi)) {
    const d = pluck(freqOf(midi), ctx.sampleRate, 2.6), b = ctx.createBuffer(1, d.length, ctx.sampleRate);
    b.getChannelData(0).set(d);
    cache.set(midi, b);
  }
  const src = ctx.createBufferSource(), g = ctx.createGain(), end = when + Math.min(dur, 2.5);
  src.buffer = cache.get(midi);
  g.gain.setValueAtTime(gain, when); g.gain.setValueAtTime(gain, end); g.gain.linearRampToValueAtTime(0, end + 0.08);
  src.connect(g).connect(out);
  src.start(when); src.stop(end + 0.1);
  voices.push(src);
  src.onended = () => { voices = voices.filter(v => v !== src); };
  quietUntil = Math.max(quietUntil, end + 0.25);
}
/* Low string first; up-strums run the other way. */
export function strum(midis, { when = now() + 0.03, dur = 2, up = false, gap = 0.02, gain = 0.5 } = {}) {
  (up ? [...midis].reverse() : midis).forEach((m, i) => note(m, when + i * gap, dur, (up ? 0.7 : 1) * gain / Math.sqrt(midis.length)));
}
export function click(when, accent) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = accent ? 3600 : 2900;
  g.gain.setValueAtTime(accent ? 0.35 : 0.2, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
  o.connect(g).connect(out); o.start(when); o.stop(when + 0.05);
  o.onended = () => g.disconnect();
  voices.push(o);
}
export function hush() { voices.forEach(v => { try { v.stop(); } catch { /* already finished */ } }); voices = []; quietUntil = now() + 0.15; }

/* The microphone. Subscribers get { t, kind, pitch, chord, peaks, ranked, rms, onset, fading } about 20 times a second.
   fading: well after the last pluck, when a dying note can look like something else. */
export const mic = { on: false, error: "", subs: new Set(), changed: () => {} };
let stream, source, node, big, small, onsets, lastBig = 0, struck = -9, floor = 0.0015, pendingOnset = false, starting;
const WHY = {
  NotAllowedError: "The microphone is blocked. Allow it for this page in your browser's settings. Inside the Claude mobile app it isn't available, so open the page in your browser instead.",
  NotFoundError: "No microphone was found on this device.",
  NotReadableError: "Another app is using the microphone. Close it and try again.",
};
export function startMic() {
  if (mic.on) return Promise.resolve(true);
  return (starting ||= open().finally(() => { starting = null; }));
}
async function open() {
  try {
    const awake = wake();
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "Insecure" });
    // Phone "voice" clean-up removes ringing strings, so ask for the raw sound.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await awake;
  } catch (e) {
    mic.error = WHY[e.name] || (e.name === "Insecure" ? "The microphone only works on a secure (https) page." : "The microphone couldn't start.");
    mic.changed();
    return false;
  }
  source = ctx.createMediaStreamSource(stream);
  node = ctx.createAnalyser(); node.fftSize = 16384;
  source.connect(node);
  big = new Float32Array(16384); small = big.subarray(16384 - 2048);
  onsets = new Onsets(); pendingOnset = false; floor = 0.0015;
  stream.getAudioTracks()[0].onended = () => stopMic();
  mic.on = true; mic.error = "";
  mic.changed();
  requestAnimationFrame(frame);
  return true;
}
export function stopMic() {
  stream?.getTracks().forEach(t => t.stop());
  source?.disconnect();
  stream = source = null; mic.on = false;
  mic.changed();
}
function frame() {
  if (!mic.on) return;
  requestAnimationFrame(frame);
  if (!mic.subs.size) return;
  const t = now();
  node.getFloatTimeDomainData(big);
  const hit = onsets.feed(small, ctx.sampleRate, t, floor * 1.5);
  if (t < quietUntil) { pendingOnset = false; return; }             // don't mark the app's own playing
  if (hit) pendingOnset = true;
  if (t - lastBig < 0.045) return;
  lastBig = t;
  const level = rmsOf(small);
  floor = Math.min(0.006, Math.max(0.0012, level * 2.2 < floor ? floor * 0.97 : floor * 1.0008));   // settles just above the room's noise
  const a = { ...analyse(big, ctx.sampleRate, floor), t, onset: pendingOnset };
  if (a.onset) struck = t;
  if (a.kind === "silence") struck = Infinity;                     // a soft pluck after quiet still counts
  else if (struck === Infinity) struck = t;
  a.fading = t - struck > 1;
  pendingOnset = false;
  for (const f of [...mic.subs]) f(a);
}
let resume = false;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { resume = mic.on; if (mic.on) stopMic(); } else if (resume) { resume = false; startMic(); }
});
