/* Pictures: chord boxes, tab and the neck. All return SVG strings. */
import { OPEN, noteName, shape } from "./music.js";
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function chordBox(name, left = false) {
  const sh = shape(name);
  if (!sh) return "";
  const used = sh.frets.filter(f => f), base = Math.max(...used) > 4 ? Math.min(...used) : 1;
  const X = i => 22 + (left ? 5 - i : i) * 16, Y = f => 26 + (f - base + 0.5) * 21;
  let s = `<svg class="box" viewBox="0 0 124 118" role="img" aria-label="${esc(name)}: ${sh.frets.map((f, i) => `string ${6 - i} ${f === null ? "not played" : f ? "fret " + f : "open"}`).join(", ")}">`;
  for (let f = 0; f <= 4; f++) s += `<line class="wire" x1="22" x2="102" y1="${26 + f * 21}" y2="${26 + f * 21}"/>`;
  for (let i = 0; i < 6; i++) s += `<line class="string" x1="${X(i)}" x2="${X(i)}" y1="26" y2="110" stroke-width="${2 - i * 0.2}"/>`;
  s += base === 1 ? `<rect class="nut" x="20.5" y="22" width="83" height="5" rx="1"/>` : `<text class="base" x="${left ? 108 : 16}" y="${Y(base) + 4}" text-anchor="${left ? "start" : "end"}">${base}</text>`;
  if (sh.barre) {
    const on = sh.frets.map((f, i) => (f === null ? -1 : i)).filter(i => i >= 0), a = X(on[0]), b = X(on.at(-1));
    s += `<rect class="dot" x="${Math.min(a, b) - 7.5}" y="${Y(sh.barre) - 7.5}" width="${Math.abs(a - b) + 15}" height="15" rx="7.5"/>`;
  }
  sh.frets.forEach((f, i) => {
    if (f === null) s += `<path class="mark" d="M${X(i) - 4} 10l8 8m0-8l-8 8"/>`;
    else if (f === 0) s += `<circle class="mark" cx="${X(i)}" cy="14" r="4.2"/>`;
    else {
      if (f !== sh.barre) s += `<circle class="dot" cx="${X(i)}" cy="${Y(f)}" r="7.5"/>`;
      if (sh.fingers[i] && (f !== sh.barre || sh.frets.indexOf(f) === i)) s += `<text class="finger" x="${X(i)}" y="${Y(f) + 3.8}">${sh.fingers[i]}</text>`;
    }
  });
  return s + "</svg>";
}

/* Returns { svg, x(beat), width }. Notes carry data-i, counting from the first note. */
export function tabPicture(bars, { words = true } = {}) {
  const notes = bars.flatMap(b => b.notes), shortest = Math.min(1, ...notes.map(n => n.dur));
  const px = Math.max(44, Math.min(108, 30 / shortest)), Y = s => 30 + (s - 1) * 19, pad = 30, hasWords = words && notes.some(n => n.word);
  let s = "", t = 0, i = 0, prev = null;
  const x = b => pad + b * px + 14;
  const total = bars.reduce((n, b) => n + b.beats, 0), width = x(total) + 8;
  for (let k = 1; k <= 6; k++) s += `<line class="line" x1="0" x2="${width}" y1="${Y(k)}" y2="${Y(k)}"/>`;
  for (const [n, bar] of bars.entries()) {
    const left = x(t) - 18;
    s += `<line class="bar" x1="${left}" x2="${left}" y1="${Y(1)}" y2="${Y(6)}"/><text class="count" x="${left + 3}" y="${Y(6) + 15}">${n + 1}</text>`;
    for (const c of bar.chords) if (!c.held) s += `<text class="chord" x="${x(t + c.at)}" y="13">${esc(c.name)}</text>`;
    for (const note of bar.notes) {
      const cx = x(t + note.at);
      if (note.tech && prev) { const y = Y(note.frets[0].s) - 11; s += `<path class="tie" d="M${prev} ${y}Q${(prev + cx) / 2} ${y - 9} ${cx} ${y}"/><text class="tech" x="${(prev + cx) / 2}" y="${y - 7}">${note.tech}</text>`; }
      s += `<g class="n" data-i="${i++}">${note.frets.map(({ s: st, f }) => `<rect x="${cx - (f > 9 ? 11 : 8)}" y="${Y(st) - 9}" width="${f > 9 ? 22 : 16}" height="18" rx="5"/><text x="${cx}" y="${Y(st) + 5}">${f}</text>`).join("")}</g>`;
      if (hasWords && note.word) s += `<text class="word" x="${cx}" y="${Y(6) + 34}">${esc(note.word)}</text>`;
      prev = cx;
    }
    t += bar.beats;
  }
  const h = Y(6) + (hasWords ? 44 : 22);
  s += `<line class="bar" x1="${width - 1}" x2="${width - 1}" y1="${Y(1)}" y2="${Y(6)}"/>`;
  const names = [1, 2, 3, 4, 5, 6].map(k => `<text x="9" y="${Y(k) + 5}">${k === 1 ? "e" : noteName(OPEN[k])}</text>`).join("");
  return { x, width, svg: `<div class="tab"><svg class="names" width="18" height="${h}" aria-hidden="true">${names}</svg><div class="roll" tabindex="0" role="group" aria-label="Guitar tab"><div style="width:${width}px"><i class="cursor" hidden></i><svg width="${width}" height="${h}">${s}</svg></div></div></div>` };
}

/* The neck across the top of the app. dots: [{ s, f, n: finger, live }] */
export function neckPicture(w, h, dots, left = false) {
  const fretted = dots.filter(d => d.f).map(d => d.f), count = w > 900 ? 12 : w > 560 ? 8 : 5;
  const first = Math.max(0, ...fretted) > count ? Math.min(Math.min(...fretted) - 1, 15 - count) : 0;
  const nut = 46, gap = (w - nut) / count, top = 24, sp = (h - 48) / 5, M = x => (left ? w - x : x);
  const X = f => (f === 0 ? nut / 2 : nut + (f - first - 0.5) * gap), Y = s => top + (s - 1) * sp;
  let s = `<svg width="${w}" height="${h}" aria-hidden="true">`;
  for (const f of [3, 5, 7, 9, 12, 15]) if (f > first && f <= first + count) s += (f === 12 ? [1.5, 4.5] : [3.5]).map(y => `<circle class="inlay" cx="${M(X(f))}" cy="${top + (y - 0.5 - (f === 12 ? 0 : 0.5)) * sp}" r="8"/>`).join("") + `<text class="fretno" x="${M(X(f))}" y="${h - 5}">${f}</text>`;
  for (let f = 1; f <= count; f++) s += `<rect class="fret" x="${M(nut + f * gap) - 1.5}" y="8" width="3" height="${h - 26}"/>`;
  s += `<rect class="${first ? "fret" : "bone"}" x="${M(nut) - 4}" y="6" width="8" height="${h - 22}" rx="2"/>`;
  for (let k = 1; k <= 6; k++) s += `<line class="${k > 3 ? "wound" : "plain"}" x1="0" x2="${w}" y1="${Y(k)}" y2="${Y(k)}" stroke-width="${0.8 + k * 0.5}"/>`;
  for (const d of dots) {
    if (d.f && (d.f <= first || d.f > first + count)) continue;
    const cx = M(X(d.f)), cy = Y(d.s);
    s += `<g class="${d.live ? "live" : "want"}"><circle cx="${cx}" cy="${cy}" r="12"/><text x="${cx}" y="${cy + 5}">${d.n || noteName(OPEN[d.s] + d.f)}</text></g>`;
  }
  return s + "</svg>";
}
