// Checks the Mehfil voices through the browser audio build: each preset is where mehfil.h says (the trim list), plays
// a note, sounds at the right pitch (within 20 cents at A3 and A4), is neither silent nor over loud.
// usage: node tests/mehfil_voice_test.mjs REPO     (after python3 tools/build_preview.py)
import fs from 'node:fs';
import { load, presetsOf, useTrack } from './mehfil_lib.mjs';
const repo = process.argv[2] || '.', lib = await load(repo), { w, P } = lib;
const expect = { 10: ['SARANGI', 'SANTOOR', 'VEENA', 'SITAR MEND'], 5: ['BANSURI', 'SHEHNAI'], 6: ['HARMONIUM', 'SHRUTI BOX'] };
const first = { 10: 26, 5: 7, 6: 14 };
let fails = 0; const bad = (m) => { console.log('FAIL', m); fails++; };
for (const [eng, names] of Object.entries(expect)) {
  const all = presetsOf(repo, +eng);
  names.forEach((nm, i) => { if (all.findIndex(p => p.name === nm) !== first[eng] + i) bad(`${nm} is not at index ${first[eng] + i} of engine ${eng}`); });
  for (const nm of names) for (const note of [57, 69]) {
    w.preview_init(); useTrack(lib, 0, +eng, all.find(p => p.name === nm), all);
    for (const id of ['P_REV', 'P_DLY', 'P_CHOR', 'P_DIST', 'P_LD_PIT']) w.preview_param(0, P[id], 0);   // no effects, no vibrato: the pitch of the note itself
    w.preview_note(0, note, 1);
    const x = []; for (let b = 0; b < Math.ceil(lib.rate * 1.5 / lib.frames); b++) { const p = w.preview_render() >> 2, m = new Float32Array(w.memory.buffer); for (let i = 0; i < lib.frames; i++) x.push(m[p + i * 2]); }
    const seg = x.slice(Math.floor(lib.rate * 0.4), Math.floor(lib.rate * 1.2)), f0 = 440 * Math.pow(2, (note - 69) / 12);
    const rms = Math.sqrt(seg.reduce((a, v) => a + v * v, 0) / seg.length);
    let best = 0, bm = -1;
    for (let c = -100; c <= 100; c += 2) { const f = f0 * Math.pow(2, c / 1200), wv = 2 * Math.PI * f / lib.rate; let re = 0, im = 0;
      for (let i = 0; i < seg.length; i += 2) { re += seg[i] * Math.cos(wv * i); im += seg[i] * Math.sin(wv * i); } if (re * re + im * im > bm) { bm = re * re + im * im; best = c; } }
    console.log(`${nm.padEnd(11)} note ${note}  rms ${rms.toFixed(3)}  f0 off ${best} cents`);
    if (rms < 0.02) bad(`${nm} is silent at ${note}`);
    if (rms > 0.45) bad(`${nm} is too loud at ${note}`);
    if (Math.abs(best) > 20) bad(`${nm} is ${best} cents off at ${note}`);
  }
}
console.log(fails ? `${fails} failed` : 'all voices ok'); process.exit(fails ? 1 : 0);
