// Measures a reference WAV (any 16/24-bit PCM or 32-bit float) and the same note through a Mehfil voice, side by side: fundamental error,
// harmonic levels, noise, attack and decay. The reference is only measured, never copied.
// usage: node tests/mehfil_ref_compare.mjs REPO ENGINE PRESET MIDI_NOTE REF.wav [trim]
import fs from 'node:fs';
import { load, presetsOf, useTrack } from './mehfil_lib.mjs';
const [repo, engine, preset, note, ref, trim] = process.argv.slice(2);
function wav(file) { const b = fs.readFileSync(file); let o = 12, fmt, data;
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') data = b.subarray(o + 8, o + 8 + n); o += 8 + n + (n & 1); }
  const by = fmt.bits / 8, N = Math.floor(data.length / by / fmt.ch), x = new Float32Array(N);
  for (let i = 0; i < N; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) { const p = (i * fmt.ch + c) * by; s += fmt.tag === 3 ? data.readFloatLE(p) : by === 3 ? (data.readIntLE(p, 3) / 8388608) : data.readInt16LE(p) / 32768; } x[i] = s / fmt.ch; }
  return { x, rate: fmt.rate }; }
function measure(x, rate, f0) {
  const at = (t0, t1) => x.slice(Math.floor(rate * t0), Math.floor(rate * t1));
  const peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0), win = 0.02, rms = [];
  for (let i = 0; i + rate * win < x.length; i += rate * win / 2) rms.push(Math.sqrt(x.slice(i, i + rate * win).reduce((a, v) => a + v * v, 0) / (rate * win)));
  const mx = Math.max(...rms), iPk = rms.indexOf(mx), tOn = rms.findIndex(v => v > .1 * mx) * win / 2, t90 = rms.findIndex(v => v > .9 * mx) * win / 2;
  const sus = iPk * win / 2 + 0.1, seg = at(sus, sus + 0.5);
  const mag = f => { let re = 0, im = 0; const wv = 2 * Math.PI * f / rate; for (let i = 0; i < seg.length; i++) { const hw = .5 - .5 * Math.cos(2 * Math.PI * i / seg.length); re += hw * seg[i] * Math.cos(wv * i); im += hw * seg[i] * Math.sin(wv * i); } return Math.hypot(re, im) / seg.length; };
  let best = 0, bc = 0; for (let c = -100; c <= 100; c += 1) { const m = mag(f0 * 2 ** (c / 1200)); if (m > best) { best = m; bc = c; } }
  const h = [1, 2, 3, 4, 5, 6, 7, 8].map(k => { let b = 0; for (let c = -40; c <= 40; c += 4) b = Math.max(b, mag(k * f0 * 2 ** ((bc + c) / 1200))); return b; });
  const r = Math.sqrt(seg.reduce((a, v) => a + v * v, 0) / seg.length), hr = Math.sqrt(h.reduce((a, v) => a + v * v / 2, 0));
  const lvl = t => { const s = at(t, t + .05); return s.length ? 20 * Math.log10(Math.sqrt(s.reduce((a, v) => a + v * v, 0) / s.length) / mx + 1e-9).toFixed(1) : '-'; };
  return { peak: peak.toFixed(2), centsOff: bc, attack_ms: ((t90 - tOn) * 1000) | 0, harm_dB: h.map(v => (20 * Math.log10(v / h[0] + 1e-9)).toFixed(0)).join(' '),
    noise_dB: (20 * Math.log10(Math.sqrt(Math.max(r * r - hr * hr, 0)) / h[0] + 1e-9)).toFixed(0), rms_peak: mx.toFixed(3), env_dB_at: [0.3, 0.8, 1.5, 2.5].map(t => t + 's ' + lvl(t)).join('  ') };
}
const f0 = 440 * 2 ** ((+note - 69) / 12), R = wav(ref);
console.log('REF ', JSON.stringify(measure(R.x, R.rate, f0)));
const lib = await load(repo), { w, P } = lib, n = lib.frames, rate = lib.rate;
const PH = presetsOf(repo, +engine), pr = PH.find(p => p.name === preset); if (!pr) throw new Error('no preset ' + preset);
w.preview_init(); useTrack(lib, 0, +engine, pr, PH, trim === undefined ? undefined : +trim);
for (const id of ['P_REV', 'P_DLY', 'P_CHOR', 'P_DIST']) w.preview_param(0, P[id], 0);
w.preview_param(0, P.P_LD_PIT, 0);
for (const kv of (process.env.OVR || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); w.preview_param(0, P[k], +v); }   // OVR=P_E3=120,P_DEC=60 tries a change without editing the preset
w.preview_note(0, +note, 1); const x = [];
for (let b = 0; b < Math.ceil(rate * 3.5 / n); b++) { const p = w.preview_render() >> 2, m = new Float32Array(w.memory.buffer); for (let i = 0; i < n; i++) x.push(m[p + i * 2]); }
console.log('MINE', JSON.stringify(measure(Float32Array.from(x), rate, f0)));
