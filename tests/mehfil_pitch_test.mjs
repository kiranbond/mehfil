// Measures pitch under CHR/MAJ vs Indian scales through the real SLOOP DSP compiled to wasm.
import fs from 'node:fs';
const wasm = fs.readFileSync(process.argv[2]);
const { instance } = await WebAssembly.instantiate(wasm, {});
const w = instance.exports, P_ROOT = 25, P_SCALE = 26;
function measure(scale, note, root = 0) {
  w.preview_init();
  w.preview_track(0, 0, 0);
  w.preview_param(0, P_ROOT, root);
  w.preview_param(0, P_SCALE, scale);
  w.preview_note(0, note, 1);
  const rate = w.preview_rate(), n = w.preview_frames();
  const mem = () => new Float32Array(w.memory.buffer);
  let samples = [];
  for (let b = 0; b < Math.ceil(rate * 1.0 / n); b++) {
    const ptr = w.preview_render() >> 2;
    const m = mem();
    for (let i = 0; i < n; i++) samples.push(m[ptr + i * 2]);
  }
  w.preview_note(0, note, 0);
  samples = samples.slice(Math.floor(rate * 0.2));       // skip the attack
  // fundamental by a fine Goertzel scan around the equal-tempered pitch (robust to harmonics and filter noise)
  const f0 = 440 * Math.pow(2, (note - 69) / 12);
  let best = 0, bestMag = -1;
  for (let c = -60; c <= 60; c += 0.5) {
    const f = f0 * Math.pow(2, c / 1200), wv = 2 * Math.PI * f / rate;
    let re = 0, im = 0;
    for (let i = 0; i < samples.length; i++) { re += samples[i] * Math.cos(wv * i); im += samples[i] * Math.sin(wv * i); }
    const mag = re * re + im * im;
    if (mag > bestMag) { bestMag = mag; best = f; }
  }
  return best;
}
const cents = (a, b) => 1200 * Math.log2(a / b);
const cases = [[16, 61, 'BHRV r (komal Re) +12.5c'], [16, 64, 'BHRV G (shuddha Ga) -12.5c'], [16, 67, 'BHRV Pa 0c'],
               [16, 69, 'BHRV d (komal Dha) +12.5c'], [16, 71, 'BHRV N (shuddha Ni) -12.5c'], [16, 60, 'BHRV Sa 0c']];
for (const [sc, note, label] of cases) {
  const eq = measure(1, note), ind = measure(sc, note);
  console.log(label.padEnd(34), 'eq', eq.toFixed(2), 'hz  indian', ind.toFixed(2), 'hz  diff', cents(ind, eq).toFixed(1), 'cents');
}
console.log('transposed Sa=D(2): note 64 (degree 2, +3c expect) :', cents(measure(16, 64, 2), measure(1, 64, 2)).toFixed(1), 'cents');
