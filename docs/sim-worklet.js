// SPDX-License-Identifier: GPL-3.0-only
// The audio thread owns the FM-1 simulator (wasm: the firmware's UI and sound engine). It makes the sound, runs a UI frame
// every few blocks, and posts the screen and the lights to the page ~30 times a second.
class Sim extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.w = new WebAssembly.Instance(options.processorOptions.module, {}).exports;
    this.w.sim_init();
    this.frames = this.w.sim_frames(); this.pos = this.frames; this.blocks = 0; this.uis = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.t === 'btn') this.w.sim_btn(m.b, m.d); else if (m.t === 'key') this.w.sim_key(m.k, m.d); else if (m.t === 'enc') this.w.sim_enc(m.e, m.n);
      else if (m.t === 'calls') for (const c of m.list) this.w['sim_' + c[0]](...c.slice(1));
      else if (m.t === 'slot') { const at = this.w.sim_slot(m.k); const u = new Uint8Array(this.w.memory.buffer); u.set(m.hdr, at); u.set(m.bin, at + 512); this.port.postMessage({ slot: m.k, nz: this.w.sim_slot_scan(m.k) }); }   // what the editor writes into a user slot
      else if (m.t === 'reset') this.w.sim_init();
    };
  }
  process(_in, outputs) {
    const [l, r] = outputs[0];
    for (let i = 0; i < l.length; i++) {
      if (this.pos >= this.frames) {
        this.audio = new Float32Array(this.w.memory.buffer, this.w.sim_audio(), this.frames * 2); this.pos = 0;
        if (++this.blocks % 12 === 0) {                // 12 blocks of 32 frames, ~8.7 ms: one UI frame
          this.w.sim_ui();
          if (++this.uis % 2 === 0) {
            const leds = new Uint8Array(41); for (let k = 0; k < 41; k++) leds[k] = this.w.sim_led(k < 14 ? k : k);
            this.port.postMessage({ screen: new Uint16Array(this.w.memory.buffer, this.w.sim_screen(), 240 * 240).slice(), leds, playing: this.w.sim_playing() });
          }
        }
      }
      l[i] = this.audio[this.pos * 2]; r[i] = this.audio[this.pos * 2 + 1]; this.pos++;
    }
    return true;
  }
}
registerProcessor('sim', Sim);
