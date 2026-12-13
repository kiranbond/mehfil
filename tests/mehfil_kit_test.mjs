// Renders every lane of a Mehfil kit through the real drum synth (wasm) and reports peak, dominant frequency and
// decay time, so a kit can be tuned without listening. usage: node mehfil_kit_test.mjs sloop-preview.wasm tabla.kit [out.wav]
import fs from 'node:fs';
const [wasmPath, kitPath, wavPath] = process.argv.slice(2);
const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath), {});
const w = instance.exports, LANES = ['KICK','SNARE','CLAP','CHH','OHH','TOMLO','TOMHI','CRASH','RIDE','SHAKER','CONGA','RIM','COWBELL','CLAVE','KICK2','SNARE2'];
// the lane order of preview_hit (drums.c LANE_NOTE) differs from the kit's (drum_synth.c DS_LANE_NOTE): map by GM note
const LANE_NOTE = [36,35,38,39,42,46,44,37,40,43,48,49,51,70,63,56], DS_NOTE = [36,38,39,42,46,43,48,49,51,70,63,37,56,75,35,40];
w.preview_init();
const rate = w.preview_rate(), n = w.preview_frames();
new Uint8Array(w.memory.buffer, w.preview_buffer(), 364).set(fs.readFileSync(kitPath));
w.preview_kit(0);
function hit(lane, secs = 1.5) {
  w.preview_panic(); for (let i = 0; i < 40; i++) w.preview_render();
  w.preview_hit(0, lane, 110);
  const out = [];
  for (let b = 0; b < Math.ceil(rate * secs / n); b++) {
    const p = w.preview_render() >> 2, m = new Float32Array(w.memory.buffer);
    for (let i = 0; i < n; i++) out.push(m[p + i * 2]);
  }
  return out;
}
function domFreq(x) {            // strongest bin of a zero-padded DFT scan over 60 Hz..6 kHz on the first 0.25 s
  const seg = x.slice(0, Math.floor(rate * 0.25)); let best = 0, bm = -1;
  for (let f = 60; f < 6000; f *= 1.004) { const wv = 2*Math.PI*f/rate; let re = 0, im = 0;
    for (let i = 0; i < seg.length; i += 2) { re += seg[i]*Math.cos(wv*i); im += seg[i]*Math.sin(wv*i); }
    if (re*re+im*im > bm) { bm = re*re+im*im; best = f; } }
  return best;
}
const all = [];
console.log('lane      peak   dom Hz   -30dB ms');
for (let l = 0; l < 16; l++) {
  const pl = LANE_NOTE.indexOf(DS_NOTE[l]); if (pl < 0) { console.log(LANES[l].padEnd(8), '(not reachable through preview_hit)'); continue; }
  const x = hit(pl), peak = Math.max(...x.map(Math.abs));
  let end = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak * 0.0316) end = i;
  console.log(LANES[l].padEnd(8), peak.toFixed(2).padStart(6), String(Math.round(domFreq(x))).padStart(8), String(Math.round(end / rate * 1000)).padStart(10));
  all.push(...x, ...new Array(Math.floor(rate * 0.2)).fill(0));
}
if (wavPath) {                    // 16-bit mono WAV of all lanes one after another
  const pcm = new Int16Array(all.map(v => Math.max(-1, Math.min(1, v)) * 32767)), h = Buffer.alloc(44);
  h.write('RIFF',0); h.writeUInt32LE(36+pcm.length*2,4); h.write('WAVEfmt ',8); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20);
  h.writeUInt16LE(1,22); h.writeUInt32LE(rate,24); h.writeUInt32LE(rate*2,28); h.writeUInt16LE(2,32); h.writeUInt16LE(16,34);
  h.write('data',36); h.writeUInt32LE(pcm.length*2,40); fs.writeFileSync(wavPath, Buffer.concat([h, Buffer.from(pcm.buffer)]));
}
