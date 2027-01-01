/* Songs and lessons.
   Music notation used below, one token per note:
     D4        a pitch, placed at its lowest fret        2/3      string 2, fret 3
     6/0+5/2   two strings together                      r        rest
     D4*1.5    length in beats (default 1)               =la      the word sung on it ("hap-" joins on)
     h: p: s:  hammer-on, pull-off or slide into it      [G]      chord change       |  bar line
   Every song here is traditional or long out of copyright, or was written for this app. */
import { OPEN, chordId, parseNote, placeOf, shape } from "./music.js";

export function parse(text, beats = 4) {
  let chord = null;
  return text.trim().split("|").map(raw => {
    const bar = { beats: 0, chords: [], notes: [] };
    for (const tok of raw.trim().split(/\s+/).filter(Boolean)) {
      if (tok[0] === "[") { chord = tok.slice(1, -1); bar.chords.push({ at: bar.beats, name: chord }); continue; }
      const [, tech, body, len, word] = /^(?:([hps]):)?([^*=]+)(?:\*([\d.]+))?(?:=(.+))?$/.exec(tok);
      const dur = len ? +len : 1;
      if (body !== "r") bar.notes.push({
        at: bar.beats, dur, tech, word,
        frets: body.split("+").map(b => (b.includes("/") ? { s: +b.split("/")[0], f: +b.split("/")[1] } : placeOf(parseNote(b)))),
      });
      bar.beats += dur;
    }
    bar.beats = Math.round(bar.beats * 1000) / 1000;
    if (!bar.chords.length && chord) bar.chords.push({ at: 0, name: chord, held: true });
    return bar;
  });
}
/* "G: words | C: more words" with an optional picking order, e.g. strings 5 4 3 2 1 2. */
function chart(text, beats, pick) {
  return text.trim().split("|").map(raw => {
    const [, name, words] = /^\s*(\S+?):\s*(.*?)\s*$/s.exec(raw), notes = [], sh = shape(name);
    if (pick) pick[name].forEach((s, i, all) => notes.push({ at: i * beats / all.length, dur: beats / all.length, frets: [{ s, f: sh.frets[6 - s] }] }));
    return { beats, chords: [{ at: 0, name }], notes, text: words };
  });
}
const triplets = rows => rows.map(([bass, tops, two, three, chord]) => {
  const notes = [];
  tops.forEach((f, b) => [[1, f], [2, two], [3, three]].forEach(([s, fr], k) => notes.push({ at: b + k / 3, dur: 1 / 3, frets: b + k === 0 ? [{ s: bass[0], f: bass[1] }, { s, f: fr }] : [{ s, f: fr }] })));
  return { beats: 3, chords: [{ at: 0, name: chord }], notes };
});
const shuffle = (a, b, f) => [f, f, f + 2, f + 2, f, f, f + 2, f + 2].map(x => `${a}/0+${b}/${x}*.5`).join(" ");
const A = "[A7] " + shuffle(5, 4, 2), D = "[D7] " + shuffle(4, 3, 2), E = "[E7] " + shuffle(6, 5, 2);

export const SONGS = [
  { id: "hot-cross-buns", title: "Hot Cross Buns", by: "Traditional", level: 1, beats: 4, bpm: 70, strum: "D-D-D-D-", about: "Three notes, two strings. The perfect first tune.",
    bars: parse(`[G] B3=hot A3=cross G3*2=buns | B3=hot A3=cross G3*2=buns | G3*.5=one G3*.5=a G3*.5=pen- G3*.5=ny [D] A3*.5=two A3*.5=a A3*.5=pen- A3*.5=ny | [G] B3=hot A3=cross G3*2=buns`) },
  { id: "ode-to-joy", title: "Ode to Joy", by: "Ludwig van Beethoven, 1824", level: 2, beats: 4, bpm: 80, strum: "D-D-D-D-", about: "Mostly neighbouring notes, so your fingers learn to walk.",
    bars: parse(`[C] E4 E4 F4 G4 | [G] G4 F4 E4 D4 | [C] C4 C4 D4 E4 | E4*1.5 [G] D4*.5 D4*2 |
      [C] E4 E4 F4 G4 | [G] G4 F4 E4 D4 | [C] C4 C4 D4 E4 | [G] D4*1.5 [C] C4*.5 C4*2 |
      [G] D4 D4 [C] E4 C4 | [G] D4 E4*.5 F4*.5 [C] E4 C4 | [G] D4 E4*.5 F4*.5 [C] E4 D4 | C4 [G] D4 G3*2 |
      [C] E4 E4 F4 G4 | [G] G4 F4 E4 D4 | [C] C4 C4 D4 E4 | [G] D4*1.5 [C] C4*.5 C4*2`) },
  { id: "drunken-sailor", title: "Drunken Sailor", by: "Traditional sea shanty", level: 2, beats: 4, bpm: 84, strum: "D-D-D-D-", about: "Only two chords, Em and D. Your first full song with strumming.",
    bars: parse(`[Em] B3=what B3*.5=shall B3*.5=we B3=do B3*.5=with B3*.5=the | B3=drunk- E3=en G3=sail- B3=or | [D] A3=what A3*.5=shall A3*.5=we A3=do A3*.5=with A3*.5=the | A3=drunk- D3=en F#3=sail- A3=or |
      [Em] B3=what B3*.5=shall B3*.5=we B3=do B3*.5=with B3*.5=the | B3=drunk- C#4=en D4=sail- E4=or | [D] D4=ear- B3=ly A3=in F#3=the | [Em] E3*2=morn- E3*2=ing |
      B3=way B3*.5 B3*.5 B3=hay B3=and | B3=up E3=she G3=ris- B3=es | [D] A3=way A3*.5 A3*.5 A3=hay A3=and | A3=up D3=she F#3=ris- A3=es |
      [Em] B3=way B3*.5 B3*.5 B3=hay B3=and | B3=up C#4=she D4=ris- E4=es | [D] D4=ear- B3=ly A3=in F#3=the | [Em] E3*2=morn- E3*2=ing`) },
  { id: "whole-world", title: "He's Got the Whole World", by: "Traditional spiritual", level: 3, beats: 4, bpm: 88, strum: "D-D-D-D-", about: "D and A, two bars each. Chords only: sing along.",
    bars: chart(`D: (He's got the) whole | D: world in his hands, he's got the | A: whole wide | A: world in his hands, he's got the | D: whole | D: world in his hands, he's got the | A: whole world in his | D: hands`, 4) },
  { id: "twinkle", title: "Twinkle, Twinkle, Little Star", by: "French melody, words by Jane Taylor, 1806", level: 3, beats: 4, bpm: 80, strum: "D-D-D-D-", about: "Uses G, C and D, and changes twice in some bars.",
    bars: parse(`[G] G3=twin- G3=kle D4=twin- D4=kle | [C] E4=lit- E4=tle [G] D4*2=star | [C] C4=how C4=I [G] B3=won- B3=der | [D] A3=what A3=you [G] G3*2=are |
      D4=up D4=a- [C] C4=bove C4=the | [G] B3=world B3=so [D] A3*2=high | [G] D4=like D4=a [C] C4=dia- C4=mond | [G] B3=in B3=the [D] A3*2=sky |
      [G] G3=twin- G3=kle D4=twin- D4=kle | [C] E4=lit- E4=tle [G] D4*2=star | [C] C4=how C4=I [G] B3=won- B3=der | [D] A3=what A3=you [G] G3*2=are`) },
  { id: "happy-birthday", title: "Happy Birthday", by: "Patty and Mildred Hill, 1893", level: 3, beats: 3, pickup: 1, bpm: 84, strum: "D-D-D-", about: "Three beats in a bar, and you'll use it several times a year.",
    bars: parse(`D3*.75=hap- D3*.25=py | [G] E3=birth- D3=day G3=to | [D] F#3*2=you D3*.75=hap- D3*.25=py | E3=birth- D3=day A3=to | [G] G3*2=you D3*.75=hap- D3*.25=py |
      D4=birth- B3=day G3=dear | [C] F#3=some- E3=one C4*.75=hap- C4*.25=py | [G] B3=birth- G3=day [D] A3=to | [G] G3*3=you`) },
  { id: "when-the-saints", title: "When the Saints Go Marching In", by: "Traditional spiritual", level: 4, beats: 4, bpm: 100, strum: "D-DU-UDU", about: "Plenty of bars on one chord, so you can settle into the strum.",
    bars: parse(`[G] r G3=oh B3=when C4=the | D4*4=saints | r G3=go B3=march- C4=ing | D4*4=in | r G3=oh B3=when C4=the | D4*2=saints B3*2=go | G3*2=march- B3*2=ing | [D] A3*4=in |
      r B3=oh B3=Lord A3=I | [G] G3*3=want G3=to | [G7] B3*2=be D4=in D4=that | [C] D4=num- C4*3=ber | r*2 B3=when C4=the | [G] D4*2=saints B3*2=go | [D] G3*2=march- A3*2=ing | [G] G3*4=in`) },
  { id: "amazing-grace", title: "Amazing Grace", by: "John Newton, 1779, tune New Britain", level: 4, beats: 3, pickup: 1, bpm: 76, strum: "D-DUDU", about: "A slow waltz. Let every chord ring into the next.",
    bars: parse(`D3=a- | [G] G3*2=ma- B3*.5=zing G3*.5 | B3*2=grace A3=how | [C] G3*2=sweet E3=the | [G] D3*2=sound D3=that | G3*2=saved B3*.5=a G3*.5 | B3*2=wretch A3=like | [D] D4*3=me | r*2 B3=I |
      [G] D4*1.5=once B3*.5 D4*.5=was B3*.5 | G3*2=lost D3=but | [C] E3*1.5=now G3*.5 G3*.5=am E3*.5 | [G] D3*2=found D3=was | G3*2=blind B3*.5=but G3*.5 | [D] B3*2=now A3=I | [G] G3*3=see`) },
  { id: "auld-lang-syne", title: "Auld Lang Syne", by: "Robert Burns, 1788", level: 5, beats: 4, pickup: 1, bpm: 88, strum: "D-DU-UDU", about: "G, D and C with dotted rhythms. Ready for New Year's Eve.",
    bars: parse(`D3=should | [G] G3*1.5=auld G3*.5=ac- G3=quaint- B3=ance | [D] A3*1.5=be G3*.5=for- A3=got B3=and | [G] G3*1.5=nev- G3*.5=er B3=brought D4=to | [C] E4*3=mind E4=should |
      [G] D4*1.5=auld B3*.5=ac- B3=quaint- G3=ance | [D] A3*1.5=be G3*.5=for- A3=got B3=and | [C] G3*1.5=days E3*.5=of [D] E3=auld D3=lang | [G] G3*3=syne E4=for |
      D4*1.5=auld B3*.5 B3=lang G3 | [D] A3*1.5=syne G3*.5=my A3=dear E4=for | [G] D4*1.5=auld B3*.5 B3=lang D4 | [C] E4*3=syne E4=we'll |
      [G] D4*1.5=take B3*.5=a B3=cup G3=of | [D] A3*1.5=kind- G3*.5=ness A3=yet B3=for | [C] G3*1.5=auld E3*.5 [D] E3=lang D3 | [G] G3*3=syne`) },
  { id: "greensleeves", title: "Greensleeves", by: "Traditional, 16th century", level: 5, beats: 3, pickup: 1, bpm: 92, strum: "D-D-D-", about: "A minor-key melody that uses all your first-position notes.",
    bars: parse(`A3=a- | [Am] C4*2=las D4=my | E4*1.5=love F4*.5 E4=you | [G] D4*2=do B3=me | G3*1.5=wrong A3*.5 B3=to | [Am] C4*2=cast A3=me | A3*1.5=off G#3*.5 A3=dis- | [E] B3*2=cour- G#3=teous- | E3*2=ly A3=for |
      [Am] C4*2=I D4=have | E4*1.5=loved F4*.5 E4=you | [G] D4*2=well B3=and | G3*1.5=long A3*.5 B3=de- | [Am] C4*1.5=light- B3*.5 A3=ing | [E] G#3*1.5=in F#3*.5 G#3=your | [Am] A3*3=company | A3*3 |
      [C] G4*3=green- | G4*1.5=sleeves F#4*.5 E4 | [G] D4*2=was B3=all | G3*1.5=my A3*.5 B3 | [Am] C4*2=joy A3 | A3*1.5 G#3*.5 A3 | [E] B3*2 G#3 | E3*3 |
      [C] G4*3=green- | G4*1.5=sleeves F#4*.5 E4=was | [G] D4*2=my B3=heart | G3*1.5=of A3*.5 B3 | [Am] C4*1.5=gold B3*.5 A3 | [E] G#3*1.5 F#3*.5 G#3 | [Am] A3*3 | A3*3`) },
  { id: "silent-night", title: "Silent Night", by: "Franz Gruber, 1818", level: 6, beats: 3, bpm: 84, strum: "D-D-D-", about: "C, G and your new F chord, with two slow bars on each.",
    bars: parse(`[C] G3*1.5=si- A3*.5 G3=lent | E3*3=night | G3*1.5=ho- A3*.5 G3=ly | E3*3=night | [G] D4*2=all D4=is | B3*3=calm | [C] C4*2=all C4=is | G3*3=bright |
      [F] A3*2=round A3=yon | C4*1.5=vir- B3*.5 A3=gin | [C] G3*1.5=mo- A3*.5=ther G3=and | E3*3=child | [F] A3*2=ho- A3=ly | C4*1.5=in- B3*.5=fant A3=so | [C] G3*1.5=ten- A3*.5=der G3=and | E3*3=mild |
      [G] D4*2=sleep D4=in | F4*1.5=hea- D4*.5=ven- B3=ly | [C] C4*3=peace | E4*3 | C4*1.5=sleep G3*.5 E3=in | [G] G3*1.5=hea- F3*.5=ven- D3=ly | [C] C3*3=peace | r*3`) },
  { id: "rising-sun", title: "House of the Rising Sun", by: "Traditional American folk song", level: 6, beats: 3, bpm: 76, strum: "D-DUDU", about: "The classic picked-chord song. Hold each shape and let the picking hand roll.",
    bars: chart(`Am: (There) is a | C: house in | D: New Or- | F: leans, they | Am: call the | C: Rising | E: Sun | E: (and it's) |
      Am: been the | C: ruin of | D: many a poor | F: boy, and | Am: God, I | E: know I'm | Am: one | E:`, 3,
    { Am: [5, 4, 3, 2, 1, 2], C: [5, 4, 3, 2, 1, 2], D: [4, 3, 2, 1, 2, 3], F: [4, 3, 2, 1, 2, 3], E: [6, 4, 3, 2, 1, 2] }) },
  { id: "minuet-in-g", title: "Minuet in G", by: "Christian Petzold, about 1725", level: 7, beats: 3, bpm: 84, strum: "D-D-D-", about: "Quick runs across four strings. Use one finger per fret.",
    bars: parse(`[G] D4 G3*.5 A3*.5 B3*.5 C4*.5 | D4 G3 G3 | [C] E4 C4*.5 D4*.5 E4*.5 F#4*.5 | [G] G4 G3 G3 | [Am] C4 D4*.5 C4*.5 B3*.5 A3*.5 | [G] B3 C4*.5 B3*.5 A3*.5 G3*.5 | [D] F#3 G3*.5 A3*.5 B3*.5 G3*.5 | A3*3 |
      [G] D4 G3*.5 A3*.5 B3*.5 C4*.5 | D4 G3 G3 | [C] E4 C4*.5 D4*.5 E4*.5 F#4*.5 | [G] G4 G3 G3 | [Am] C4 D4*.5 C4*.5 B3*.5 A3*.5 | [G] B3 C4*.5 B3*.5 A3*.5 G3*.5 | [D] A3 B3*.5 A3*.5 G3*.5 F#3*.5 | [G] G3*3`) },
  { id: "twelve-bar-shuffle", title: "Twelve-Bar Shuffle in A", by: "Written for First Fret", level: 7, beats: 4, bpm: 84, strum: "D-DUD-DU", about: "The pattern under thousands of blues and rock'n'roll songs.",
    bars: parse([A, A, A, A, D, D, A, A, E, D, A, E].join(" | ")) },
  { id: "garage-door", title: "Garage Door", by: "Written for First Fret", level: 7, beats: 4, bpm: 96, strum: "DDDDDDDD", about: "Power chords sliding up and down the neck. Mute with the side of your picking hand.",
    bars: parse(`[E5] 6/0+5/2 6/0+5/2 [G5] 6/3+5/5 6/3+5/5 | [A5] 6/5+5/7 6/5+5/7 [G5] 6/3+5/5*2 | [E5] 6/0+5/2 6/0+5/2 [G5] 6/3+5/5 6/3+5/5 | [D5] 5/5+4/7*2 [A5] 6/5+5/7*2 |
      [E5] 6/0+5/2 6/0+5/2 [G5] 6/3+5/5 6/3+5/5 | [A5] 6/5+5/7 6/5+5/7 [G5] 6/3+5/5*2 | [D5] 5/5+4/7 5/5+4/7 [A5] 6/5+5/7 [G5] 6/3+5/5 | [E5] 6/0+5/2*4`) },
  { id: "midnight-platform", title: "Midnight Platform", by: "Written for First Fret", level: 7, beats: 4, bpm: 72, strum: "D-D-D-D-", about: "A first solo in A minor pentatonic, with every technique from level 5.",
    bars: parse(`[Am] 3/5*.5 h:3/7*.5 2/5 1/5 2/5 | [G] 2/8*.5 p:2/5*.5 3/7 3/5*2 | [Am] 3/5*.5 h:3/7*.5 2/5 1/8 1/5 | [E7] 2/8*.5 p:2/5*.5 3/7*3 |
      [Am] 1/8*.5 p:1/5*.5 2/8 2/5 3/7 | [G] 3/5*.5 s:3/7*.5 3/5 4/7*2 | [E7] 4/5*.5 h:4/7*.5 3/5 3/7 2/5 | [Am] 3/7*.5 p:3/5*.5 4/7*3`) },
  { id: "spanish-romance", title: "Spanish Romance", by: "Anonymous, 19th century", level: 7, beats: 3, bpm: 60, strum: "D-D-D-", about: "The fingerstyle showpiece. The tune is on string 1, with a rolling accompaniment.",
    bars: triplets([[[6, 0], [7, 7, 7], 0, 0, "Em"], [[6, 0], [7, 5, 3], 0, 0, "Em"], [[6, 0], [3, 2, 0], 0, 0, "Em"], [[6, 0], [0, 3, 7], 0, 0, "Em"],
      [[6, 0], [12, 12, 12], 0, 0, "Em"], [[6, 0], [12, 10, 8], 0, 0, "Em"], [[5, 0], [8, 7, 5], 5, 5, "Am"], [[5, 0], [5, 7, 8], 5, 5, "Am"],
      [[6, 7], [7, 8, 7], 7, 8, "B7"], [[6, 7], [11, 8, 7], 7, 8, "B7"], [[6, 0], [7, 5, 3], 0, 0, "Em"], [[6, 0], [3, 2, 0], 0, 0, "Em"],
      [[5, 2], [2, 2, 2], 0, 2, "B7"], [[5, 2], [2, 3, 2], 0, 2, "B7"], [[6, 0], [0, 0, 0], 0, 0, "Em"], [[6, 0], [0, 0, 0], 0, 0, "Em"]]) },
];
export const songById = id => SONGS.find(s => s.id === id);
export const chordsIn = song => [...new Set(song.bars.flatMap(b => b.chords.map(c => c.name)))];

const read = (title, body, extra = {}) => ({ type: "read", title, body, ...extra });
const tab = (title, tip, music, beats = 4) => ({ type: "tab", title, tip, music, beats });
const chord = (name, tip, reps = 4) => ({ type: "chord", name, tip, reps });
const change = (a, b, goal) => ({ type: "change", a, b, goal });
const rhythm = (title, tip, pattern, bpm, name) => ({ type: "rhythm", title, tip, pattern, bpm, name });
const song = (id, mode) => ({ type: "song", id, mode });

/* Each level assumes the ones before it. */
export const LEVELS = [
  { n: 1, title: "First sounds", goal: "Tune up, read tab and play your first tune.", lessons: [
    { id: "meet-the-guitar", title: "Meet your guitar", steps: [
      read("Sit so the guitar stays put", "<p>Rest the guitar's waist on your right leg and keep its back flat against you. Your right forearm holds it in place, so your left hand is free to move. If the neck drops when you let go, lift your foot a little.</p><p>Left-handed? You can mirror the diagrams in Options.</p>"),
      read("Your six strings", "<p>Strings are numbered from the floor up. String 1 is the thinnest and string 6 the thickest: <b>E B G D A E</b>.</p><p>From thick to thin, try <b>E</b>ddie <b>A</b>te <b>D</b>ynamite, <b>G</b>ood <b>B</b>ye <b>E</b>ddie.</p>", { neck: [1, 2, 3, 4, 5, 6].map(s => ({ s, f: 0 })) }),
      read("How to hold the pick", "<p>Lay the pick on the side of your bent index finger with the point facing the strings, then put your thumb flat on top. Only a few millimetres should show. Hold it as you would a key: firm enough not to drop, loose enough to wiggle.</p>"),
      { type: "tune" } ] },
    { id: "read-tab", title: "Read guitar tab", steps: [
      read("Tab is a picture of the strings", "<p>Six lines, one per string, as if you were looking down at your own guitar. The <b>top line is string 1</b>, the thinnest. A number tells you which fret to press. <b>0 means play the string open</b>.</p><p>Read from left to right. Numbers stacked on top of each other are played together.</p>", { tab: "1/0 2/0 3/0 4/0" }),
      tab("Pluck the open strings", "No left hand yet. Play each string once and wait for the app to move on.", "6/0 5/0 4/0 3/0 | 2/0 1/0 2/0 3/0"),
      tab("Find the right line", "Same idea, jumping about. Say the string number before you pluck it.", "1/0 3/0 2/0 4/0 | 6/0 1/0 5/0 2/0") ] },
    { id: "first-frets", title: "Press your first frets", steps: [
      read("Press just behind the fret", "<p>Use the tip of your finger, right up against the metal strip but not on top of it. Too far back and the note buzzes.</p><p>Fret 1 takes your index finger, fret 2 your middle and fret 3 your ring. Fingertips get sore for the first couple of weeks. Ten minutes a day beats an hour on Sunday.</p>", { neck: [{ s: 1, f: 1, n: 1 }, { s: 1, f: 2, n: 2 }, { s: 1, f: 3, n: 3 }] }),
      tab("Walk up string 1", "One finger per fret: index, middle, ring.", "1/0 1/1 1/2 1/3 | 1/3 1/2 1/1 1/0"),
      tab("Cross to string 2", "Keep your fingertips upright so string 1 can still ring.", "2/0 2/1 2/3 1/0 | 1/1 1/3 1/0 2/3 | 2/1 2/0 3/2 3/0") ] },
    { id: "first-tune", title: "Your first tune", steps: [
      read("Only three notes", "<p>Hot Cross Buns uses string 2 open, string 3 at fret 2, and string 3 open. Use your middle finger for fret 2.</p><p>The app waits for each note, so take your time. Press <b>Hear it</b> first to get it in your ear.</p>", { neck: [{ s: 2, f: 0 }, { s: 3, f: 2, n: 2 }, { s: 3, f: 0 }] }),
      song("hot-cross-buns", "tab") ] } ] },
  { n: 2, title: "First chords", goal: "Two chords, one steady beat, one whole song.", lessons: [
    { id: "e-minor", title: "Chord boxes and E minor", steps: [
      read("How to read a chord box", "<p>A chord box is the neck standing upright, with the nut at the top. The thickest string is on the left. Dots show where to press and the number inside is the finger: <b>1 index, 2 middle, 3 ring, 4 little</b>.</p><p>A circle above a string means play it open. A cross means leave it out.</p>", { chords: ["Em", "D"] }),
      chord("Em", "Two fingers, and all six strings ring. Strum slowly from thick to thin.") ] },
    { id: "d-major", title: "D major", steps: [
      chord("D", "Only the four thinnest strings. Start your strum on string 4, and curl your ring finger so string 1 rings."),
      read("When a chord sounds dull", "<p>Pick its strings one at a time. Nearly every dead string is one of three things: a finger too far from the fret, a fingertip lying flat on its neighbour, or a thumb that has crept over the top. Bring your thumb behind the neck and your knuckles out.</p>") ] },
    { id: "em-to-d", title: "Change from Em to D", steps: [
      read("Move as one shape", "<p>Lift all your fingers together, form the next shape in the air, then land. It will feel slow. That's fine: clean first, fast later.</p>", { chords: ["Em", "D"] }),
      change("Em", "D", 10) ] },
    { id: "keep-time", title: "Strum in time", steps: [
      read("Count out loud", "<p>Most songs count 1, 2, 3, 4 and start again. Strum down on each number. Swing from the elbow with a loose wrist, and <b>don't stop if you fluff a chord</b>. Keeping the beat matters more than any single strum.</p>"),
      rhythm("Four down-strums", "Strum on every click.", "D-D-D-D-", 70, "Em") ] },
    { id: "sailor", title: "Play Drunken Sailor", steps: [song("drunken-sailor", "chords")] },
    { id: "ode", title: "Play Ode to Joy", steps: [
      tab("Warm up the notes", "These five notes are the whole tune, apart from one low G.", "2/1 2/3 1/0 1/1 | 1/3 1/1 1/0 2/3 | 2/1*2 3/0*2"),
      song("ode-to-joy", "tab") ] } ] },
  { n: 3, title: "The big open chords", goal: "The shapes behind most campfire songs.", lessons: [
    { id: "a-major", title: "A major", steps: [chord("A", "Three fingers squeezed into fret 2. Leave out string 6."), change("D", "A", 12)] },
    { id: "whole-world-song", title: "Play He's Got the Whole World", steps: [song("whole-world", "chords")] },
    { id: "g-major", title: "G major", steps: [chord("G", "A big stretch: ring finger on string 1, middle on string 6. All six strings."), change("G", "D", 14)] },
    { id: "c-major", title: "C major", steps: [chord("C", "Arch your index finger on string 2 so string 1 stays open. Start from string 5."), change("C", "G", 12)] },
    { id: "a-minor-e-major", title: "A minor and E major", steps: [
      read("One shape, two chords", "<p>E major and A minor are the same shape. Move all three fingers across one string, and you have the other chord.</p><p>Hear the difference between major and minor too. Em to E changes one note, and the mood with it.</p>", { chords: ["E", "Am"] }),
      chord("E", "Like Em, with your index finger on string 3, fret 1."), chord("Am", "Same shape, one string over. Start from string 5."), change("E", "Am", 16), change("C", "Am", 18) ] },
    { id: "three-chord-songs", title: "Two three-chord songs", steps: [song("twinkle", "chords"), song("happy-birthday", "chords")] } ] },
  { n: 4, title: "Rhythm", goal: "Up-strums, waltz time and seventh chords.", lessons: [
    { id: "up-strums", title: "Down-up strumming", steps: [
      read("Your hand never stops", "<p>Count <b>1 and 2 and 3 and 4 and</b>. Your hand goes down on the numbers and up on the ands, all the time, even when you miss the strings on purpose. Up-strums only need to catch the top three strings.</p>"),
      rhythm("All eighths", "Down and up, perfectly even.", "DUDUDUDU", 60, "Em"),
      rhythm("The everyday strum", "Down, down-up, up-down-up. The gap on beat 3 is a strum in the air.", "D-DU-UDU", 64, "G") ] },
    { id: "waltz", title: "Three in a bar", steps: [rhythm("Waltz strum", "Lean on beat 1: ONE two three.", "D-DUDU", 72, "G"), change("G", "C", 18), song("amazing-grace", "chords")] },
    { id: "sevenths", title: "Seventh chords", steps: [
      read("Chords that want to go home", "<p>A seventh chord adds a note that sounds unfinished. Play G7 and then C: you can hear it land. That pull drives blues, country and jazz.</p>", { chords: ["G7", "C", "E7", "A7"] }),
      chord("E7", "E major with your ring finger lifted."), chord("A7", "A major with the middle string left open."), chord("D7", "D major turned into a triangle that points the other way."), chord("G7", "Like a stretched-out C shape.") ] },
    { id: "saints-song", title: "Play When the Saints", steps: [change("G", "G7", 14), song("when-the-saints", "chords")] } ] },
  { n: 5, title: "Techniques and picking", goal: "Hammer-ons, pull-offs, slides and fingerpicking.", lessons: [
    { id: "hammer-pull", title: "Hammer-ons and pull-offs", steps: [
      read("Two notes, one pluck", "<p>An <b>h</b> in tab is a hammer-on: pluck the first note, then bring a finger down hard on the next fret without picking again. A <b>p</b> is a pull-off: flick your finger off the string, slightly downwards, so the lower note sounds.</p>", { tab: "3/0 h:3/2 1/3 p:1/0" }),
      tab("Hammer-ons", "Land right behind the fret and land fast.", "3/0 h:3/2 2/0 h:2/1 | 1/0 h:1/3 4/0 h:4/2"),
      tab("Pull-offs", "Have the lower finger in place before you pull.", "1/3 p:1/0 2/1 p:2/0 | 3/2 p:3/0 4/2 p:4/0") ] },
    { id: "slides", title: "Slides", steps: [
      read("Ride the string", "<p>An <b>s</b> means slide. Pluck the first note, keep the pressure on, and move to the next fret. Let up and the sound dies.</p>", { tab: "3/2 s:3/4 2/3 s:2/5" }),
      tab("Short slides", "Look at the fret you're going to, not the one you're on.", "3/2 s:3/4 2/3 s:2/5 | 1/3 s:1/5 1/5 s:1/3") ] },
    { id: "fingerpicking", title: "Fingerpicking", steps: [
      read("A finger for each string", "<p>Put the pick down. Your thumb plays strings 6, 5 and 4. Index takes string 3, middle takes string 2 and ring takes string 1. Rest your fingers on their strings before you start, and pluck by closing your hand gently.</p>"),
      tab("Roll through C", "Hold a C chord the whole time.", "[C] 5/3 3/0 2/1 1/0 | 5/3 3/0 2/1 1/0"),
      tab("Change under the roll", "C to Am moves only your ring finger.", "[C] 5/3 3/0 2/1 1/0 | [Am] 5/0 3/2 2/1 1/0 | [C] 5/3 3/0 2/1 1/0 | [Am] 5/0 3/2 2/1 1/0") ] },
    { id: "melody-songs", title: "Two melodies", steps: [song("greensleeves", "tab"), song("auld-lang-syne", "tab")] } ] },
  { n: 6, title: "Barre chords", goal: "One finger, six strings, every key.", lessons: [
    { id: "towards-f", title: "On the way to F", steps: [
      read("Build up to it", "<p>F is where many people give up, so take it in stages. Start with F major 7, which needs no barre. Once that's easy, lay your index finger across.</p><p>For the barre, roll your index finger slightly onto its bony side, put it close to the fret, and pull back with your arm rather than squeezing with your thumb.</p>", { chords: ["Fmaj7", "F"] }),
      chord("Fmaj7", "Like C, with two fingers moved over one string. Leave out strings 5 and 6."), change("C", "Fmaj7", 20), chord("F", "Index across all six strings at fret 1. Two clean strums are a real win today.", 2) ] },
    { id: "movable-shapes", title: "Shapes that move", steps: [
      read("Learn one, get twelve", "<p>F is just an E shape with your index finger as the nut. Slide it to fret 3 and it's G, to fret 5 and it's A. B minor does the same with the A minor shape.</p>", { chords: ["F", "G#", "Bm", "Cm"] }),
      chord("Bm", "Index across fret 2 from string 5, with an A minor shape in front of it.", 3), chord("F#m", "The F shape at fret 2 with your middle finger lifted.", 3), change("G", "Bm", 12) ] },
    { id: "barre-songs", title: "Silent Night and Rising Sun", steps: [song("silent-night", "chords"), song("rising-sun", "tab")] } ] },
  { n: 7, title: "Find your style", goal: "Blues, rock, lead and classical.", lessons: [
    { id: "power-chords", title: "Rock: power chords", steps: [
      read("Two notes, no mood", "<p>A power chord is a root and a fifth, so it's neither major nor minor. That's why it stays clear through distortion. Keep index and ring finger locked two frets apart and move the whole hand.</p>", { chords: ["E5", "A5", "G5", "C5"] }),
      tab("Move the shape", "Touch the other strings lightly so they stay quiet.", "6/0+5/2 6/3+5/5 6/5+5/7 6/3+5/5 | 5/0+4/2 5/3+4/5 5/5+4/7*2"), song("garage-door", "tab") ] },
    { id: "blues", title: "Blues: the 12-bar", steps: [
      read("Twelve bars, three chords", "<p>Four bars of A, two of D, two of A, then E, D, A and E to turn it round. Learn that map and you can sit in with players you've never met.</p><p>Swing it: make the first of each pair longer than the second.</p>", { chords: ["A7", "D7", "E7"] }), song("twelve-bar-shuffle", "tab") ] },
    { id: "pentatonic", title: "Lead: your first solo", steps: [
      read("Five notes that always work", "<p>The A minor pentatonic box sits at fret 5. Index finger plays fret 5, ring plays 7 and little finger plays 8. Over A minor or an A blues, nothing in it sounds wrong.</p>", { neck: [[6, 5], [6, 8], [5, 5], [5, 7], [4, 5], [4, 7], [3, 5], [3, 7], [2, 5], [2, 8], [1, 5], [1, 8]].map(([s, f]) => ({ s, f })) }),
      tab("Up the box", "Alternate down and up with the pick.", "6/5 6/8 5/5 5/7 | 4/5 4/7 3/5 3/7 | 2/5 2/8 1/5 1/8"), song("midnight-platform", "tab") ] },
    { id: "classical", title: "Classical: two showpieces", steps: [song("minuet-in-g", "tab"), song("spanish-romance", "tab")] } ] },
];
export const LESSONS = LEVELS.flatMap(l => l.lessons.map(x => ({ ...x, level: l.n })));

/* The learner's own songs: chords in [brackets] inside the words, or on a line above them. */
export function parseSheet(text, beats = 4) {
  const bars = [], bad = new Set(), add = (name, words) => { if (chordId(name)) bars.push({ beats, chords: [{ at: 0, name }], notes: [], text: words.trim() }); else bad.add(name); };
  const lines = text.replace(/\r/g, "").split("\n");
  const isChords = l => { const w = l.replace(/[|]/g, " ").trim().split(/\s+/).filter(Boolean); return w.length > 0 && w.every(x => chordId(x)); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/\[[^\]]+\]/.test(l)) {
      const parts = l.split(/\[([^\]]+)\]/);
      if (/^\s*$/.test(parts[0]) && parts.length === 3 && !chordId(parts[1])) continue;               // a heading such as [Chorus]
      for (let k = 1; k < parts.length; k += 2) add(parts[k], (k === 1 ? parts[0] : "") + parts[k + 1]);
    } else if (isChords(l)) {
      const words = lines[i + 1] && !isChords(lines[i + 1]) && !/\[/.test(lines[i + 1]) ? lines[++i] : "", hits = [...l.matchAll(/[^\s|]+/g)];
      hits.forEach((h, k) => add(h[0], words.slice(k ? h.index : 0, hits[k + 1]?.index ?? undefined)));
    }
  }
  return { bars, bad: [...bad] };
}

/* Used by the tests. */
export function problems() {
  const out = [], bar = (where, bars, beats, pickup) => bars.forEach((b, i) => {
    const sum = b.beats, short = (i === 0 && pickup) || (i === bars.length - 1 && pickup);
    if (Math.abs(sum - beats) > 0.01 && !(short && sum <= beats)) out.push(`${where} bar ${i + 1} has ${sum} beats, not ${beats}`);
    for (const c of b.chords) if (!shape(c.name)) out.push(`${where}: no shape for ${c.name}`);
    for (const n of b.notes) for (const { s, f } of n.frets) if (!OPEN[s] || !(f >= 0 && f <= 15)) out.push(`${where} bar ${i + 1}: bad fret ${s}/${f}`);
  });
  for (const s of SONGS) { bar(s.title, s.bars, s.beats, s.pickup); if (s.strum.length !== s.beats * 2) out.push(`${s.title}: strum length`); }
  const ids = [...SONGS, ...LESSONS].map(x => x.id);
  if (new Set(ids).size !== ids.length) out.push("duplicate ids");
  const known = new Set();
  for (const l of LESSONS) for (const st of l.steps) {
    if (st.type === "chord") { known.add(st.name); if (!shape(st.name)) out.push("no shape " + st.name); }
    if (st.type === "tab") bar(`${l.title}: ${st.title}`, parse(st.music), st.beats);
    if (st.type === "change" || st.type === "rhythm") for (const c of [st.a, st.b, st.name]) if (c && !known.has(c)) out.push(`${l.title} uses ${c} before it is taught`);
    if (st.type === "song") {
      const s = songById(st.id);
      if (!s) { out.push("missing song " + st.id); continue; }
      if (s.level !== l.level) out.push(`${s.title} is level ${s.level} but taught in ${l.level}`);
      if (st.mode === "chords") for (const c of chordsIn(s)) if (!known.has(c)) out.push(`${s.title} needs ${c} before it is taught`);
    }
  }
  return out;
}
