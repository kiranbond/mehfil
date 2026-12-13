// Runs the FM-1 simulator (wasm) headless: draws the screen, presses buttons and keys, checks that the screen changes and
// that sound comes out, and writes PNG-able PPM files. usage: node tests/mehfil_sim_test.mjs build/sim/mehfil-sim.wasm OUT_DIR
import fs from 'node:fs';
const [wasm, out = '/tmp'] = process.argv.slice(2);
const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasm), {});
const w = instance.exports, CTL = w.sim_frames(), rate = w.sim_rate();
w.sim_init();
let fails = 0; const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); fails += !ok; };
const B = { FX: 0, SEL: 1, ENV: 2, LFO: 3, EDIT: 4, GLO: 5, HOME: 6, SAVE: 7, ARP: 8, SEQ: 9, PLAY: 10, REC: 11, OCTDN: 12, OCTUP: 13 };
let peak = 0;
function frame(n = 1) { for (let f = 0; f < n; f++) { for (let b = 0; b < 3; b++) { const p = w.sim_audio() >> 2, m = new Float32Array(w.memory.buffer);
  for (let i = 0; i < CTL * 2; i++) peak = Math.max(peak, Math.abs(m[p + i])); } w.sim_ui(); } }
const shot = (name) => { const p = w.sim_screen(), px = new Uint16Array(w.memory.buffer, p, 240 * 240), rgb = Buffer.alloc(240 * 240 * 3);
  px.forEach((v, i) => { const s = ((v & 255) << 8) | (v >> 8); rgb[i*3] = (s >> 11) * 255 / 31; rgb[i*3+1] = ((s >> 5) & 63) * 255 / 63; rgb[i*3+2] = (s & 31) * 255 / 31; });
  fs.writeFileSync(`${out}/${name}.ppm`, Buffer.concat([Buffer.from('P6\n240 240\n255\n'), rgb])); return rgb; };
const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += a[i] !== b[i]; return d; };
frame(20); const home = shot('sim-home');
check(home.some(v => v !== 0), 'the screen is drawn');
w.sim_btn(B.SEQ, 1); frame(3); w.sim_btn(B.SEQ, 0); frame(10); const seq = shot('sim-seq');
check(diff(home, seq) > 500, 'SEQ tapped: another screen');
w.sim_btn(B.HOME, 1); frame(2); w.sim_btn(B.HOME, 0); frame(5);
w.sim_enc(3, 5); frame(5); const knob = shot('sim-knob'); check(diff(seq, knob) > 100, 'a knob turned changes the screen');
peak = 0; w.sim_key(12, 1); frame(30); w.sim_key(12, 0); frame(5);
check(peak > 0.01, `a key plays sound (peak ${peak.toFixed(3)})`);
let lit = 0; for (let k = 0; k < 41; k++) lit += w.sim_led(k) & 1; console.log('lit lights:', lit);
w.sim_btn(B.PLAY, 1); frame(2); w.sim_btn(B.PLAY, 0); frame(40); check(w.sim_playing() === 1, 'PLAY starts the sequencer'); shot('sim-play');
console.log(fails ? fails + ' failed' : 'simulator ok'); process.exit(fails ? 1 : 0);
