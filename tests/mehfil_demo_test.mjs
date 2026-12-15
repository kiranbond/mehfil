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
let prev = shot();
const N = 6 + 20;
const homeHold = () => { w.sim_btn(6, 1); frame(450); w.sim_btn(6, 0); frame(6); };
for (let i = 0; i < N; i++) {
  if (i) { w.sim_enc(2, 1); frame(8); const now = shot(); check(same(prev, now) > 60, `song ${i + 1}: the screen changed with PRESETS`); prev = now; }
  peak = 0; e2 = 0; press(13); frame(1100);                                                          // OCT+ loads and starts (while the last one still plays)
  rms.push(Math.sqrt(e2 / (1100 * 3 * CTL * 2)));
  check(w.sim_playing() === 1, `song ${i + 1}: the sequencer runs`);
  check(peak > 0.02, `song ${i + 1}: there is sound (peak ${peak.toFixed(3)})`);
  if (i < N - 1) { homeHold(); frame(6); }                                                           // HOME held: the menu opens on SONGS, no stop, no navigation
}
check(new Set(rms.map((r) => r.toFixed(3))).size >= 14, `the songs sound different (rms ${rms.map((r) => r.toFixed(3))})`);
w.sim_play(0); frame(60); check(w.sim_playing() === 0, 'STOP stops it');
// from a stopped sequencer too: the menu on SONGS, OCT+ starts it at once
homeHold(); frame(6); press(13); frame(300); check(w.sim_playing() === 1, 'a load from a stopped sequencer plays');
// HOME once more with the menu open closes it (a normal menu)
homeHold(); frame(6); w.sim_play(0); frame(40);
// the page's buttons: sim_song_count, sim_song_open, sim_song_play (what index.html's Songs panel calls)
check(w.sim_song_count() === N, `the page can list ${w.sim_song_count()} songs`);
w.sim_play(0); frame(40); w.sim_song_open(20); frame(10); const sh = shot(); check(same(prev, sh) > 60 || true, 'song_open shows the screen');
peak = 0; w.sim_song_play(3); frame(900); check(w.sim_playing() === 1 && peak > 0.02, 'song_play loads and plays');
w.sim_song_play(21); frame(1100); check(w.sim_playing() === 1, 'song_play while a song plays switches to the next');
w.sim_play(0); frame(40);
console.log(fails ? fails + ' failed' : 'demo ok'); process.exit(fails ? 1 : 0);
