// Renders a demo of Mehfil through the browser audio build: a tanpura drone, the lead (LEAD, default SITAR) playing a phrase in raga Bhairav (just
// tuning around Sa) and a tabla theka. usage: node mehfil_demo.mjs REPO_DIR THEKA BPM SECONDS OUT.wav
import fs from 'node:fs';
const [repo, thekaName = 'TEENTAAL', bpm = '100', secs = '24', out = 'mehfil-demo.wav'] = process.argv.slice(2);
const read = f => fs.readFileSync(`${repo}/${f}`, 'utf8');
import { load, presets, presetsOf, useTrack, ENG } from './mehfil_lib.mjs';
const lib = await load(repo), { w, P, G } = lib;
const rate = lib.rate, n = lib.frames, PH = presets(repo, 'eng_phys.c', 'PHYS_PRESETS[] = {'), ph = name => PH.find(p => p.name === name);
w.preview_init();
const mem = () => new Uint8Array(w.memory.buffer);
const put = bytes => mem().set(bytes, w.preview_buffer());
// tracks: 0 tanpura, 1 sitar, 3 drums (the factory TABLA kit: P_E0 = DRUM_SAMPLED (5) + its place in DS_KIT_NAME_LIST)
w.preview_global(G.G_BPM, +bpm);
useTrack(lib, 0, ENG.PHYS, ph('TANPURA'), PH);
const LEADS = { SITAR: ENG.PHYS, 'SITAR MEND': ENG.PHYS, VEENA: ENG.PHYS, SARANGI: ENG.PHYS, SANTOOR: ENG.PHYS, BANSURI: ENG.FORMANT, SHEHNAI: ENG.FORMANT, HARMONIUM: ENG.TRIO };
const lead = process.env.LEAD || 'SITAR', leadEng = LEADS[lead], leadAll = presetsOf(repo, leadEng);
useTrack(lib, 1, leadEng, leadAll.find(p => p.name === lead), leadAll);
const scale = +(process.env.SCALE || 16);   // 16 BHRV (Bhairav), 20 MALK (Malkauns): Sa = C, just tuning
for (const k of [0, 1]) { w.preview_param(k, P.P_ROOT, 0); w.preview_param(k, P.P_SCALE, scale); }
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
w.preview_param(0, P.P_SLEN, 4); w.preview_param(0, P.P_SDIV, 6);   // one string every half note
// sitar: a phrase in Bhairav, 32 steps of 1/8 (S r G m P - d P m G r S ...): C Db E F G Ab; MIDI C4 = 60
const phrase = scale === 20
  ? [60,63,65,68,70,0,68,65, 63,65,63,60,0,0,0,0, 70,72,70,68,65,0,68,65, 63,65,63,60,0,0,60,0]    // Malkauns: S g m d n
  : [60,61,64,65,67,0,67,65, 64,65,64,61,60,0,0,0, 67,68,67,65,64,0,65,64, 61,64,61,60,0,0,60,0];  // Bhairav: S r G m P d
const leadLen = Math.floor(32 / theka.matras) * theka.matras;
phrase.slice(0, leadLen).forEach((nt, i) => setStep(1, i, nt ? [nt,0,0,0, 1, 0, 0, 100, 0, 0] : [0,0,0,0, 0, 2, 0, 0, 0, 0]));
w.preview_param(1, P.P_SLEN, leadLen); w.preview_param(1, P.P_SDIV, 1);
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
