/* Plucked string (Karplus-Strong). Used for the app's demo sounds and by the tests as a stand-in guitar. */
export function pluck(freq, sr, secs, { bright = 0.6, rand = Math.random } = {}) {
  const out = new Float32Array(Math.floor(sr * secs));
  const delay = sr / freq - 0.5, n = Math.floor(delay), frac = delay - n;
  const burst = new Float32Array(n + 1);
  let lp = 0, mean = 0;
  for (let i = 0; i <= n; i++) { lp += bright * (rand() * 2 - 1 - lp); burst[i] = lp; mean += lp; }
  mean /= n + 1;
  const pick = Math.max(1, Math.round(n * 0.18));                 // plucked about a fifth of the way along
  const g = 0.001 ** (1 / (freq * (freq < 200 ? 5 : 3.2)));       // time to fade by 60 dB
  const at = i => (i < 0 ? 0 : out[i]);
  for (let i = 0; i < out.length; i++) {
    let x = i <= n ? burst[i] - mean - (i >= pick ? burst[i - pick] - mean : 0) : 0;
    const a = (1 - frac) * at(i - n) + frac * at(i - n - 1), b = (1 - frac) * at(i - n - 1) + frac * at(i - n - 2);
    out[i] = x + g * 0.5 * (a + b);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const fade = Math.min(out.length, Math.floor(sr * 0.04));
  for (let i = 0; i < out.length; i++) out[i] *= (0.9 / (peak || 1)) * Math.min(1, (out.length - i) / fade);
  return out;
}
