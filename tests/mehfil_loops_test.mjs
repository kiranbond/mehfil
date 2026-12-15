// Loads every song file (*.song.json) in a folder into the simulator, as the page's "Load a song file" does, and plays it:
// checks the format (fields, ranges, ties, presets, scale) and that it runs and makes sound.
// usage: node tests/mehfil_loops_test.mjs build/sim/mehfil-sim.wasm docs/mehfil-data.json DIR
import fs from 'node:fs'; import path from 'node:path';
const [wasm, dataPath, dir] = process.argv.slice(2);
const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasm), {});
const w = instance.exports, D = JSON.parse(fs.readFileSync(dataPath, 'utf8')), P = D.P; w.sim_init();
let fails = 0; const check = (ok, m) => { if (!ok) { console.log('FAIL ' + m); fails++; } };
const CTL = 32; let peak = 0;
const frame = (n = 1) => { for (let f = 0; f < n; f++) { for (let b = 0; b < 3; b++) { const p = w.sim_audio() >> 2, m = new Float32Array(w.memory.buffer);
  for (let i = 0; i < CTL * 2; i++) peak = Math.max(peak, Math.abs(m[p + i])); } w.sim_ui(); } };
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : p.endsWith('.song.json') && files.push(p); } })(dir);
files.sort();
for (const f of files) {
  const S = JSON.parse(fs.readFileSync(f, 'utf8')), nm = path.basename(f), n0 = fails;
  const sc = D.scales.find(x => x.code === S.scale); check(!!sc, `${nm}: scale ${S.scale}`);
  check(Number.isInteger(S.bpm) && S.bpm >= 40 && S.bpm <= 240, `${nm}: bpm`); check(S.root >= 0 && S.root <= 11, `${nm}: root`);
  check(S.len >= 1 && S.len <= 64 && S.drums.length === S.len, `${nm}: len ${S.len} / drums ${S.drums.length}`);
  check(S.drums.every(m => Number.isInteger(m) && m >= 0 && m < 65536), `${nm}: drum masks`);
  check(S.kit === undefined || (Number.isInteger(S.kit) && S.kit >= 0 && S.kit <= 38), `${nm}: kit`);
  check(S.tracks.length >= 1 && S.tracks.length <= 3, `${nm}: tracks`);
  S.tracks.forEach((t, k) => {
    check(D.presets[t.engine] && D.presets[t.engine][t.preset] !== undefined, `${nm}: track ${k + 1} preset ${t.engine}:${t.preset}`);
    check(t.steps.length === S.len, `${nm}: track ${k + 1} has ${t.steps.length} steps, len ${S.len}`);
    let prev = null; t.steps.forEach((x, i) => { if (!x) { prev = null; return; }
      check(x.n.length >= 1 && x.n.length <= 4 && x.n.every(v => v >= 0 && v <= 127) && x.vel >= 1 && x.vel <= 127, `${nm}: t${k + 1} step ${i}`);
      if (x.tie) check(prev && prev.join() === x.n.join(), `${nm}: t${k + 1} step ${i}: a tie needs the same note before it`); prev = x.n; }); });
  // load it as index.html does
  const c = []; c.push(() => w.sim_play(0)); c.push(() => w.sim_clear()); c.push(() => w.sim_global(D.G_BPM, S.bpm));
  S.tracks.forEach((t, k) => { c.push(() => { w.sim_param(k, P.P_ROOT, S.root); w.sim_param(k, P.P_SCALE, sc.id); w.sim_preset(k, t.engine, D.presets[t.engine][t.preset]);
    t.steps.forEach((x, i) => x ? w.sim_stepn(k, i, x.n.reduce((a, v, j) => a | v << 8 * j, 0) >>> 0, x.tie ? 1 : 0, x.vel) : w.sim_step(k, i, -1));
    w.sim_param(k, P.P_SLEN, S.len); w.sim_param(k, P.P_SDIV, 2); }); });
  c.push(() => { w.sim_param(3, P.P_E0, S.kit ?? 5); S.drums.forEach((m, i) => w.sim_drum_step(i, m)); w.sim_param(3, P.P_SLEN, S.len); w.sim_param(3, P.P_SDIV, 2); w.sim_select(1); });
  c.forEach(fn => { fn(); frame(2); }); frame(60); peak = 0; w.sim_play(1); frame(1500);
  check(w.sim_playing() === 1, `${nm}: runs`); check(peak > 0.02, `${nm}: sound (peak ${peak.toFixed(3)})`); w.sim_play(0); frame(60);
  console.log((fails === n0 ? 'ok   ' : 'FAIL ') + nm + ` (${S.bpm} bpm, ${S.len} steps, peak ${peak.toFixed(2)})`);
}
console.log(fails ? fails + ' failed' : `${files.length} loops ok`); process.exit(fails ? 1 : 0);
