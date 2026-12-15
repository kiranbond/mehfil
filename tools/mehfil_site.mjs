// Builds the Mehfil browser demo into docs/ (GitHub Pages): the page and worklet from web/mehfil/, the firmware's
// sound engine (build/preview/sloop-preview.wasm) and mehfil-data.json (scales, voices, thekas, parameter ids) made from
// the firmware's own sources, so the demo plays exactly what the firmware has.
//   python3 tools/build_preview.py && python3 tools/build_sim.py && python3 tools/mehfil_thekas.py build/mehfil/thekas.json && node tools/mehfil_site.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { load, presetsOf, trimOf, ENG } from '../tests/mehfil_lib.mjs';
const repo = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), out = `${repo}/docs`;
const lib = await load(repo), rd = f => fs.readFileSync(`${repo}/${f}`, 'utf8');
fs.mkdirSync(out, { recursive: true });
// scales: names from params.c, masks from seq.c, then Mehfil's from mehfil.h
const names = [...rd('firmware/src/params.c').match(/N_SCALE\[\] = \{([^}]*)\}/)[1].replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/"([A-Z]+)"/g)].map(m => m[1])
  .concat([...rd('firmware/src/mehfil.h').match(/MEHFIL_SCALE_NAMES (.*)/)[1].matchAll(/"([A-Z]+)"/g)].map(m => m[1]));
const maskLines = src => src.split('\n').filter(l => /\(1 << \d+\)|0xFFF/.test(l)).map(l => l.includes('0xFFF') ? 4095 : [...l.split('/*')[0].matchAll(/1 << (\d+)/g)].reduce((m, x) => m | 1 << +x[1], 0));
const seq = rd('firmware/src/seq.c'), mh = rd('firmware/src/mehfil.h');
const masks = maskLines(seq.slice(seq.indexOf('SCALE_MASK[] = {'), seq.indexOf('#define NSCALES'))).concat(maskLines(mh.slice(mh.indexOf('#define MEHFIL_SCALE_MASKS'), mh.indexOf('/* Just intonation around Sa'))));
if (masks.length !== names.length) throw new Error(`${names.length} scale names, ${masks.length} masks`);
const first = +mh.match(/#define MEHFIL_SCALE_FIRST (\d+)/)[1];
const FULL = { BHRV: 'Bhairav', TODI: 'Todi', PURV: 'Purvi', MARW: 'Marwa', MALK: 'Malkauns', DURG: 'Durga', BILV: 'Bilawal', KALY: 'Kalyan (Yaman)', KHAM: 'Khamaj', KAFI: 'Kafi', ASAV: 'Asavari', BHRI: 'Bhairavi' };
const scales = names.map((n, i) => ({ id: i, code: n, name: FULL[n] || n, mask: masks[i], just: i >= first })).filter(s => s.just);
// voices: every preset the demo offers, with the trim the firmware gives it
const voice = (engine, name) => { const all = presetsOf(repo, engine), i = all.findIndex(p => p.name === name);
  if (i < 0) throw new Error('no preset ' + name); return { ...all[i], engine, index: i, trim: trimOf(repo, engine, i) }; };
const LEADS = [['SITAR', ENG.PHYS], ['SITAR MEND', ENG.PHYS], ['VEENA', ENG.PHYS], ['SARANGI', ENG.PHYS], ['SANTOOR', ENG.PHYS], ['BANSURI', ENG.FORMANT], ['SHEHNAI', ENG.FORMANT], ['HARMONIUM', ENG.TRIO]];
const kitNames = rd('build/gen/felucca_drumkits.h').match(/DS_KIT_NAME_LIST (.*)/)[1].match(/"[^"]*"/g).map(x => x.slice(1, -1));
const P = lib.P;
const data = { P, G_BPM: lib.G.G_BPM, rate: lib.rate, kit: { TABLA: 5 + kitNames.indexOf('TABLA'), DHOLAK: 5 + kitNames.indexOf('DHOLAK') },
  scales, leads: Object.fromEntries(LEADS.map(([n, e]) => [n, voice(e, n)])), drones: { TANPURA: voice(ENG.PHYS, 'TANPURA'), 'SHRUTI BOX': voice(ENG.TRIO, 'SHRUTI BOX') },
  presets: Object.fromEntries(Object.values(ENG).map(e => [e, Object.fromEntries(presetsOf(repo, e).map((p, i) => [p.name, i]))])),
  thekas: JSON.parse(rd('build/mehfil/thekas.json')) };
// SONGS on the device (firmware/src/mehfil_demo.h): the starting points, then the loops of mehfil_loops_data.h, in that order
data.songs = [...rd('firmware/src/mehfil_demo.h').matchAll(/^    \{"([A-Z ]+)", \d+, \d+, \d+, \d+, /gm)].map(m => ({ name: m[1], kind: 'start' }))
  .concat([...rd('firmware/src/mehfil_loops_data.h').matchAll(/^    \{"([A-Z ]+)", \d+, /gm)].map(m => ({ name: m[1], kind: 'loop' })));
fs.writeFileSync(`${out}/mehfil-data.json`, JSON.stringify(data));
const build = Date.now().toString(36);   // makes browsers fetch the data and wasm that go with this page, not cached older ones
for (const f of ['index.html', 'player.html', 'worklet.js', 'sim-worklet.js']) fs.writeFileSync(`${out}/${f}`, fs.readFileSync(`${repo}/web/mehfil/${f}`, 'utf8').replaceAll('__BUILD__', build));
fs.copyFileSync(`${repo}/build/preview/sloop-preview.wasm`, `${out}/sloop-preview.wasm`);
execFileSync('python3', [`${repo}/tools/mehfil_lessons.py`, 'ragas', `${repo}/build/mehfil/lessons-ragas.json`]);   // the 24 raga lessons, as the slot the editor would load
execFileSync('python3', [`${repo}/tools/mehfil_lessons.py`, 'build', `${repo}/build/mehfil/lessons-ragas.json`, `${out}/lessons-ragas`]);
fs.copyFileSync(`${repo}/build/sim/mehfil-sim.wasm`, `${out}/mehfil-sim.wasm`);
console.log(`docs/: ${scales.length} scales, ${LEADS.length} voices, ${Object.keys(data.thekas).length} thekas, TABLA kit ${data.kit.TABLA}`);
