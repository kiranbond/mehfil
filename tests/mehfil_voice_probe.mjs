// Probe a voice through the real engine: render one note and print its harmonic profile, noise and envelope, so a
// preset can be shaped without listening. usage: node mehfil_voice_probe.mjs REPO ENGINE PRESET_OR_- NOTE "E0,E1,...E7" [secs]
import fs from 'node:fs';
const [repo, engine, preset, note, params = '', secs = '1.5', trimArg] = process.argv.slice(2);
import { load, presetsOf, useTrack } from './mehfil_lib.mjs';
const lib = await load(repo), { w, P } = lib, rate = lib.rate, n = lib.frames;
const PH = presetsOf(repo, +engine);
w.preview_init();
if (/^\d+$/.test(preset) || preset === '-') w.preview_track(0, +engine, 0); else { const pr = PH.find(p => p.name === preset); if (!pr) throw new Error('no preset ' + preset); useTrack(lib, 0, +engine, pr, PH, trimArg === undefined ? undefined : +trimArg); }
if (params) params.split(',').forEach((v, k) => v !== '' && w.preview_param(0, P.P_E0 + k, +v));
w.preview_param(0, P.P_REV, 0); w.preview_param(0, P.P_DLY, 0); w.preview_param(0, P.P_CHOR, 0); w.preview_param(0, P.P_DIST, 0);
w.preview_note(0, +note, 1);
const x = [];
for (let b = 0; b < Math.ceil(rate * +secs / n); b++) { const p = w.preview_render() >> 2, m = new Float32Array(w.memory.buffer); for (let i = 0; i < n; i++) x.push(m[p + i * 2]); }
const f0 = 440 * Math.pow(2, (+note - 69) / 12);
const seg = x.slice(Math.floor(rate * 0.4), Math.floor(rate * 1.2));
const mag = (f) => { let re = 0, im = 0; const wv = 2 * Math.PI * f / rate; for (let i = 0; i < seg.length; i++) { re += seg[i] * Math.cos(wv * i); im += seg[i] * Math.sin(wv * i); } return Math.hypot(re, im) / seg.length; };
const scan = (f) => { let b = 0; for (let c = -40; c <= 40; c += 2) b = Math.max(b, mag(f * Math.pow(2, c / 1200))); return b; };
const h = [1, 2, 3, 4, 5, 6].map(k => scan(f0 * k)), rms = Math.sqrt(seg.reduce((a, v) => a + v * v, 0) / seg.length);
const hrms = Math.sqrt(h.reduce((a, v) => a + v * v / 2, 0)), noise = Math.sqrt(Math.max(rms * rms - hrms * hrms, 0));
const env = (t) => Math.sqrt(x.slice(Math.floor(rate * t), Math.floor(rate * (t + 0.02))).reduce((a, v) => a + v * v, 0) / (rate * 0.02));
const peak = Math.max(...x.map(Math.abs));
const db = v => (20 * Math.log10(v / h[0] + 1e-9)).toFixed(1);
console.log(`rms ${rms.toFixed(3)} f0 ${f0.toFixed(1)}  peak ${peak.toFixed(2)}  harmonics dB re h1: ${h.slice(1).map(db).join(' ')}  noise ${(20 * Math.log10(noise / h[0] + 1e-9)).toFixed(1)} dB  env@.05 ${env(0.05).toFixed(3)} @.3 ${env(0.3).toFixed(3)} @1.0 ${env(1.0).toFixed(3)}`);
