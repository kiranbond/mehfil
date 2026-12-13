// Renders a demo of Mehfil through the browser audio build: a tanpura drone, a sitar phrase in raga Bhairav (just
// tuning around Sa) and a tabla theka. usage: node mehfil_demo.mjs REPO_DIR THEKA BPM SECONDS OUT.wav
import fs from 'node:fs';
const [repo, thekaName = 'TEENTAAL', bpm = '100', secs = '24', out = 'mehfil-demo.wav'] = process.argv.slice(2);
const read = f => fs.readFileSync(`${repo}/${f}`, 'utf8');
const { instance } = await WebAssembly.instantiate(fs.readFileSync(`${repo}/build/preview/sloop-preview.wasm`), {});
const w = instance.exports;
// parameter ids, from the enums in core.h (per-track P_*, globals G_*)
const core = read('firmware/src/core.h');
const enumIds = (marker) => { const i = core.indexOf(marker), j = core.indexOf('};', i);
  return core.slice(i + marker.length, j).replace(/\/\*[\s\S]*?\*\//g, '').match(/[A-Z][A-Z0-9_]*(?=\s*[,}\n]|\s*$)/g)
    .filter(x => /^[PG]_/.test(x)).reduce((o, x, n) => (o[x] = n, o), {}); };
const P = enumIds('enum {                          /* per-track parameters */'), G = enumIds('enum {                          /* global parameters */');
if (P.P_ROOT !== 25) throw new Error('parameter ids parsed wrongly: ' + P.P_ROOT);
const presetIndex = name => { const src = read('firmware/src/eng_phys.c'), i = src.indexOf('PHYS_PRESETS[] = {'),
  names = [...src.slice(i, src.indexOf('};', i)).matchAll(/^\s*\{"([A-Z0-9 ]+)",/gm)].map(m => m[1]); return names.indexOf(name); };
const ENG_PHYS = 10, rate = w.preview_rate(), n = w.preview_frames();
w.preview_init();
const mem = () => new Uint8Array(w.memory.buffer);
const put = bytes => mem().set(bytes, w.preview_buffer());
// tracks: 0 tanpura, 1 sitar, 3 drums (the factory TABLA kit: P_E0 = DRUM_SAMPLED (5) + its place in DS_KIT_NAME_LIST)
w.preview_global(G.G_BPM, +bpm);
w.preview_track(0, ENG_PHYS, presetIndex('TANPURA'));
w.preview_track(1, ENG_PHYS, presetIndex('SITAR'));
for (const k of [0, 1]) { w.preview_param(k, P.P_ROOT, 0); w.preview_param(k, P.P_SCALE, 16); }   // Sa = C, BHRV (Bhairav, just tuning)
const theka = JSON.parse(fs.readFileSync(`${repo}/build/mehfil/thekas.json`))[thekaName];
if (!theka) throw new Error('no theka ' + thekaName);
const DRUM_TRACK = 3;
const kitNames = read('build/gen/felucca_drumkits.h').match(/DS_KIT_NAME_LIST (.*)/)[1].match(/"[A-Z0-9 ]+"/g).map(x => x.slice(1, -1));
w.preview_param(DRUM_TRACK, P.P_E0, 5 + kitNames.indexOf('TABLA'));
const setStep = (k, i, bytes, micro = 0, fill = 0) => { const b = new Uint8Array(12); b.set(bytes); b[10] = micro & 255; b[11] = fill; put(b); w.preview_step(k, i); };
const lanesMask = l => l.reduce((m, x) => m | 1 << x, 0);
theka.steps.forEach((l, i) => setStep(DRUM_TRACK, i, [lanesMask(l) & 255, lanesMask(l) >> 8, 0,0,0,0,0,0,0,0]));
w.preview_param(DRUM_TRACK, P.P_SLEN, theka.matras); w.preview_param(DRUM_TRACK, P.P_SDIV, 1);   // 1 step per matra, 1/8
// tanpura: Pa Sa Sa Sa(low), one string every 1/4
const tanpura = [43, 48, 48, 36];
tanpura.forEach((nt, i) => setStep(0, i, [nt,0,0,0, 1, 0, 0, 100, 0, 0]));
w.preview_param(0, P.P_SLEN, 4); w.preview_param(0, P.P_SDIV, 0);
// sitar: a phrase in Bhairav, 32 steps of 1/8 (S r G m P - d P m G r S ...): C Db E F G Ab; MIDI C4 = 60
const phrase = [60,61,64,65,67,0,67,65, 64,65,64,61,60,0,0,0, 67,68,67,65,64,0,65,64, 61,64,61,60,0,0,60,0];
phrase.forEach((nt, i) => setStep(1, i, nt ? [nt,0,0,0, 1, 0, 0, 100, 0, 0] : [0,0,0,0, 0, 2, 0, 0, 0, 0]));
w.preview_param(1, P.P_SLEN, 32); w.preview_param(1, P.P_SDIV, 1);
const only = (process.env.TRACKS || '0,1,3').split(',').map(Number);
for (const k of [0, 1, 3]) w.preview_param(k, P.P_MUTE, only.includes(k) ? 0 : 1);
w.preview_play(1);
const total = Math.ceil(rate * +secs / n), L = new Float32Array(total * n), R = new Float32Array(total * n);
for (let b = 0; b < total; b++) { const p = w.preview_render() >> 2, f = new Float32Array(w.memory.buffer);
  for (let i = 0; i < n; i++) { L[b * n + i] = f[p + i * 2]; R[b * n + i] = f[p + i * 2 + 1]; } }
const pcm = new Int16Array(L.length * 2); let peak = 0;
for (let i = 0; i < L.length; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); pcm[2*i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2*i+1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
const h = Buffer.alloc(44); h.write('RIFF',0); h.writeUInt32LE(36+pcm.length*2,4); h.write('WAVEfmt ',8); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20);
h.writeUInt16LE(2,22); h.writeUInt32LE(rate,24); h.writeUInt32LE(rate*4,28); h.writeUInt16LE(4,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(pcm.length*2,40);
fs.writeFileSync(out, Buffer.concat([h, Buffer.from(pcm.buffer)]));
console.log(`wrote ${out}: ${(L.length / rate).toFixed(1)} s, peak ${peak.toFixed(2)}, ${thekaName} at ${bpm} BPM`);
