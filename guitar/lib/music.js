/* Notes, tuning and chord shapes. Strings are numbered as in tab: 1 = thin high e, 6 = thick low E. */
export const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B", Fb: "E", "E#": "F", "B#": "C" };
export const OPEN = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
export const STRING_NAMES = { 1: "high E", 2: "B", 3: "G", 4: "D", 5: "A", 6: "low E" };
export const pc = m => ((m % 12) + 12) % 12;
export const noteName = m => NAMES[pc(m)];
export const freqOf = m => 440 * 2 ** ((m - 69) / 12);
export const midiOf = f => 69 + 12 * Math.log2(f / 440);
export const parseNote = s => {
  const m = /^([A-G][#b]?)(\d)$/.exec(s);
  if (!m) throw new Error("Bad note " + s);
  return NAMES.indexOf(FLATS[m[1]] || m[1]) + 12 * (+m[2] + 1);
};
/* Lowest-fret place to play a pitch: what a beginner in first position would use. */
export const placeOf = m => {
  for (let s = 1; s <= 6; s++) if (m >= OPEN[s]) return { s, f: m - OPEN[s] };
  throw new Error("Below low E: " + m);
};

export const QUALITY = {
  "": { iv: [0, 4, 7], label: "major" }, m: { iv: [0, 3, 7], label: "minor" },
  7: { iv: [0, 4, 7, 10], label: "seventh" }, m7: { iv: [0, 3, 7, 10], label: "minor seventh" },
  maj7: { iv: [0, 4, 7, 11], label: "major seventh" }, sus2: { iv: [0, 2, 7], label: "suspended 2nd" },
  sus4: { iv: [0, 5, 7], label: "suspended 4th" }, 5: { iv: [0, 7], label: "power chord" },
};
export const splitChord = name => {
  const m = /^([A-G][#b]?)(maj7|m7|min7|min|maj|m|7|sus2|sus4|sus|5)?(?:\/[A-G][#b]?)?$/.exec(name.trim());
  if (!m) return null;
  const q = { min: "m", min7: "m7", maj: "", sus: "sus4" }[m[2]] ?? m[2] ?? "";
  return { root: NAMES.indexOf(FLATS[m[1]] || m[1]), q };
};
export const chordId = name => { const c = splitChord(name); return c && NAMES[c.root] + c.q; };
export const chordTones = name => { const c = splitChord(name); return QUALITY[c.q].iv.map(i => (c.root + i) % 12); };
export const chordLabel = name => { const c = splitChord(name); return NAMES[c.root] + " " + QUALITY[c.q].label; };

/* Open shapes: frets then fingers, low E string first. */
const OPEN_SHAPES = {
  Em: ["022000", "023000"], E: ["022100", "023100"], Am: ["x02210", "x02310"], A: ["x02220", "x01230"],
  D: ["xx0232", "xx0132"], Dm: ["xx0231", "xx0231"], G: ["320003", "210003"], C: ["x32010", "x32010"],
  A7: ["x02020", "x02030"], E7: ["020100", "020100"], D7: ["xx0212", "xx0213"], G7: ["320001", "320001"],
  C7: ["x32310", "x32410"], B7: ["x21202", "x21304"], Am7: ["x02010", "x02010"], Em7: ["020000", "020000"],
  Dm7: ["xx0211", "xx0211"], Cmaj7: ["x32000", "x32000"], Fmaj7: ["xx3210", "xx3210"], Dsus4: ["xx0233", "xx0134"],
  Dsus2: ["xx0230", "xx0130"], Asus2: ["x02200", "x01200"], Asus4: ["x02230", "x01240"], Esus4: ["022200", "023400"],
  E5: ["022xxx", "013xxx"], A5: ["x022xx", "x013xx"], D5: ["xx023x", "xx013x"],
};
const MOVE_E = { "": ["022100", "134211"], m: ["022000", "134111"], 7: ["020100", "131211"], m7: ["020000", "131111"], maj7: ["021100", "132411"], sus4: ["022200", "123411"], 5: ["022xxx", "134xxx"] };
const MOVE_A = { "": ["x02220", "x12341"], m: ["x02210", "x13421"], 7: ["x02020", "x13141"], m7: ["x02010", "x13121"], maj7: ["x02120", "x13241"], sus4: ["x02230", "x12341"], sus2: ["x02200", "x13411"], 5: ["x022xx", "x134xx"] };
const digits = s => [...s].map(c => (c === "x" ? null : +c));
/* -> { name, frets:[6th..1st], fingers, barre } ; null fret = don't play */
export function shape(name) {
  const id = chordId(name);
  if (!id) return null;
  if (OPEN_SHAPES[id]) return { name: id, frets: digits(OPEN_SHAPES[id][0]), fingers: digits(OPEN_SHAPES[id][1]), barre: 0 };
  const { root, q } = splitChord(id);
  const e = (root - 4 + 12) % 12 || 12, a = (root - 9 + 12) % 12 || 12;
  const useE = MOVE_E[q] && (e <= a || !MOVE_A[q]);
  const [fr, fi] = (useE ? MOVE_E : MOVE_A)[q], at = useE ? e : a;
  return { name: id, frets: digits(fr).map(f => (f === null ? null : f + at)), fingers: digits(fi), barre: q === "5" ? 0 : at };
}
export const shapeMidis = sh => sh.frets.map((f, i) => (f === null ? null : OPEN[6 - i] + f)).filter(m => m !== null);
