// The firmware's LEARN screen (src/mehfil_learn.h) in the simulator: MENU > SEQ > LEARN, the key to press lights, a right key moves on,
// a wrong key does not, and the raga's own notes come up in order. usage: node tests/mehfil_learn_test.mjs build/sim/mehfil-sim.wasm
import fs from 'node:fs';
const { instance } = await WebAssembly.instantiate(fs.readFileSync(process.argv[2]), {});
const w = instance.exports; w.sim_init();
let fails = 0; const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); fails += !ok; };
const frame = (n = 1) => { for (let f = 0; f < n; f++) { for (let b = 0; b < 3; b++) w.sim_audio(); w.sim_ui(); } };   // a frame is 2 ms of firmware time
const press = (b, hold = 6) => { w.sim_btn(b, 1); frame(hold); w.sim_btn(b, 0); frame(6); };
const lit = () => { const m = []; for (let k = 0; k < 27; k++) if (w.sim_led(14 + k) & 1) m.push(k); return m; };
w.sim_param(0, 25, 0); w.sim_param(0, 26, 16); w.sim_select(0); frame(10);      // Sa = C, Bhairav
w.sim_btn(6, 1); frame(450); w.sim_btn(6, 0); frame(6);                           // HOME held 0.9 s: the menu
for (let i = 0; i < 3; i++) { w.sim_enc(0, 1); frame(8); }                         // SELECT: the SEQ section
w.sim_enc(2, 1); frame(8); w.sim_enc(2, 1); frame(8);                              // PRESETS: the cursor to LEARN
press(13); frame(6);                                                               // OCT+ opens it
check(lit().length === 1 && lit()[0] === 7, `Sa lit first (key ${lit()})`);
const want = [7, 8, 11, 12, 14, 15, 18, 19, 18, 15, 14, 12, 11, 8, 7]; const got = [];   // Bhairav up and down: S r G m P d N S' ...
for (let i = 0; i < want.length; i++) { const t = lit()[0]; got.push(t); const wrong = (t + 2) % 27;
  w.sim_key(wrong, 1); frame(4); w.sim_key(wrong, 0); frame(4);
  if (lit()[0] !== t) { check(false, `a wrong key moved the lesson on at ${i}`); break; }
  w.sim_key(t, 1); frame(4); w.sim_key(t, 0); frame(4); }
check(JSON.stringify(got.slice(0, 7)) === JSON.stringify(want.slice(0, 7)), `the raga's notes in order: ${got.slice(0, 8)}`);
check(JSON.stringify(got) === JSON.stringify(want), `the descent too: ${got}`);
frame(10); check(lit().length === 0, 'nothing lit once it is done (' + lit() + ')');
w.sim_key(10, 1); frame(4); w.sim_key(10, 0); frame(6); check(lit()[0] === 7, 'any key after the end starts again');
press(12); frame(6); check(lit().length === 0, 'OCT- goes back to the menu');
// TRACK lesson: the selected track's own notes (here 5 steps on track 2, one rest)
w.sim_select(1); for (const [i, n] of [[0, 60], [1, 62], [2, -1], [3, 67], [4, 72], [5, 55]]) w.sim_step(1, i, n); w.sim_param(1, 29, 6);
press(13); frame(6);                                                                 // OCT+ on LEARN again (the menu cursor is still there)
w.sim_enc(2, 1); frame(8); w.sim_enc(2, 1); frame(8);                                 // PRESETS twice: UP DOWN > PHRASE > TRACK
const tr = []; for (let i = 0; i < 6 && lit().length; i++) { const t = lit()[0]; tr.push(t); w.sim_key(t, 1); frame(4); w.sim_key(t, 0); frame(4); }
check(JSON.stringify(tr) === JSON.stringify([7, 9, 14, 19, 2]), `the TRACK lesson is the track's notes (keys ${tr})`);
// alankars: the group from each degree of the raga (track 2: Bhairav, Sa C), up then mirrored down
w.sim_param(1, 25, 0); w.sim_param(1, 26, 16);
const alk = (name, n, want) => { w.sim_enc(2, 1); frame(8); const g = []; for (let i = 0; i < n && lit().length; i++) { const t = lit()[0]; g.push(t); w.sim_key(t, 1); frame(4); w.sim_key(t, 0); frame(4); }
  check(JSON.stringify(g) === JSON.stringify(want), `alankar ${name}: keys ${g}`); };
alk('SRG RGM', 9, [7, 8, 11, 8, 11, 12, 11, 12, 14]);
alk('SRS RGR', 6, [7, 8, 7, 8, 11, 8]);
alk('SGRM', 8, [7, 11, 8, 12, 8, 12, 11, 14]);
alk('SRGM', 8, [7, 8, 11, 12, 8, 11, 12, 14]);
alk('SSRR', 8, [7, 7, 8, 8, 8, 8, 11, 11]);
alk('SGRG', 8, [7, 11, 8, 11, 8, 12, 11, 12]);
// user lessons from a slot: built by tools/mehfil_lessons.py exactly as it would be uploaded, written where the editor writes it
import { execFileSync } from 'node:child_process';
const dir = process.env.TMPDIR || '/tmp'; fs.writeFileSync(`${dir}/lt.json`, JSON.stringify([{ name: 'TEST ONE', sa: 0, notes: [60, 62, 0, 64] }, { name: 'LOW SA', sa: 2, notes: [62, 64, 66] }]));
execFileSync('python3', [new URL('../tools/mehfil_lessons.py', import.meta.url).pathname, 'build', `${dir}/lt.json`, `${dir}/lt`]);
const hdr = fs.readFileSync(`${dir}/lt.hdr`), data = fs.readFileSync(`${dir}/lt.bin`), at = w.sim_slot(2);
new Uint8Array(w.memory.buffer).set(hdr, at); new Uint8Array(w.memory.buffer).set(data, at + 512);
check(w.sim_slot_scan(2) === 1, 'the sample engine accepts the lesson slot (the editor would, too: the same checks)');
press(12); frame(6); press(13); frame(6);                                             // back to the menu, LEARN opens again: it scans the slots
w.sim_enc(2, 1); frame(8);                                                        // PRESETS: from the last alankar to the first user lesson
const ul = []; for (let i = 0; i < 4 && lit().length; i++) { const k = lit()[0]; ul.push(k); w.sim_key(k, 1); frame(4); w.sim_key(k, 0); frame(4); }
check(JSON.stringify(ul) === JSON.stringify([7, 9, 11]), `user lesson 4: TEST ONE (keys ${ul}; the rest is skipped)`);
w.sim_enc(2, 1); frame(8); const l2 = lit()[0]; check(l2 === 9, `lesson 5: LOW SA starts on D (key ${l2})`);
console.log(fails ? fails + ' failed' : 'learn ok'); process.exit(fails ? 1 : 0);
