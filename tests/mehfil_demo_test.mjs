// The firmware's SONGS screen (src/mehfil_demo.h) in the simulator: MENU > SEQ > SONGS, PRESETS picks a song, OCT+ loads it and
// starts it. Every song must play (the sequencer runs, there is sound) and the screen must show it. Loading while it plays is refused.
// usage: node tests/mehfil_demo_test.mjs build/sim/mehfil-sim.wasm [outdir]
import fs from 'node:fs';
const { instance } = await WebAssembly.instantiate(fs.readFileSync(process.argv[2]), {});
const out = process.argv[3] || '/tmp';
const w = instance.exports; w.sim_init();
let fails = 0, e2 = 0; const rms = []; const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); fails += !ok; };
const CTL = 32; let peak = 0;
const frame = (n = 1) => { for (let f = 0; f < n; f++) { for (let b = 0; b < 3; b++) { const p = w.sim_audio() >> 2, m = new Float32Array(w.memory.buffer);
  for (let i = 0; i < CTL * 2; i++) { peak = Math.max(peak, Math.abs(m[p + i])); e2 += m[p + i] * m[p + i]; } } w.sim_ui(); } };
const press = (b, hold = 6) => { w.sim_btn(b, 1); frame(hold); w.sim_btn(b, 0); frame(6); };
const shot = () => { const p = w.sim_screen(); return Array.from(new Uint16Array(w.memory.buffer, p, 240 * 240)); };
const same = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += a[i] !== b[i]; return d; };
const openSongs = () => { w.sim_btn(6, 1); frame(450); w.sim_btn(6, 0); frame(6);                  // HOME held 0.9 s: the menu
  for (let i = 0; i < 3; i++) { w.sim_enc(0, 1); frame(8); }                                        // SELECT: the SEQ section
  for (let i = 0; i < 3; i++) { w.sim_enc(2, 1); frame(8); }                                        // PRESETS: ADV, DPREV, LEARN, SONGS
  press(13); frame(6); };                                                                           // OCT+ opens it
openSongs();
const first = shot();
const N = 6;
for (let i = 0; i < N; i++) {
  if (i) { w.sim_enc(2, 1); frame(8); check(same(first, shot()) > 100, `song ${i + 1}: the screen changed with PRESETS`); }
  w.sim_play(0); frame(4);
  peak = 0; e2 = 0; press(13); frame(900); rms.push(Math.sqrt(e2 / (900 * 3 * CTL * 2)));                                                                   // OCT+ loads and starts; 1.6 s of audio
  check(w.sim_playing() === 1, `song ${i + 1}: the sequencer runs`);
  check(peak > 0.02, `song ${i + 1}: there is sound (peak ${peak.toFixed(3)})`);
  w.sim_play(0); frame(40); check(w.sim_playing() === 0, `song ${i + 1}: STOP stops it`);
  if (i < N - 1) openSongs2(i);
}
function openSongs2(i) { openSongs(); for (let j = 0; j <= i; j++) { w.sim_enc(2, 1); frame(8); } }   // back in the menu: the next song
check(new Set(rms.map((r) => r.toFixed(3))).size >= 4, `the songs sound different (rms ${rms.map((r) => r.toFixed(3))})`);
// loading while it plays is refused: the song keeps going and the menu stays
w.sim_play(1); frame(60); const before = w.sim_playing();
openSongs(); press(13); frame(20);
check(before === 1 && w.sim_playing() === 1, 'a load while playing is refused (the sequencer is untouched)');
console.log(fails ? fails + ' failed' : 'demo ok'); process.exit(fails ? 1 : 0);
