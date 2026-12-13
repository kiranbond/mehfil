// SPDX-License-Identifier: GPL-3.0-only
// The audio thread owns the firmware's sound engine (a wasm build of SLOOP's DSP and sequencer, with Mehfil's changes).
// The page sends it calls: {fn, args} runs preview_<fn>(...args); {fn, args, put} first copies bytes to the transfer buffer.
class Mehfil extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.w = new WebAssembly.Instance(options.processorOptions.module, {}).exports;
    this.w._initialize?.();
    this.w.preview_init();
    this.frames = this.w.preview_frames();
    this.pos = this.frames;
    this.port.onmessage = (e) => {
      for (const m of e.data) {
        if (m.put) new Uint8Array(this.w.memory.buffer).set(m.put, this.w.preview_buffer());
        this.w['preview_' + m.fn](...(m.args || []));
      }
    };
  }
  process(_in, outputs) {
    const [l, r] = outputs[0];
    for (let i = 0; i < l.length; i++) {
      if (this.pos >= this.frames) { this.audio = new Float32Array(this.w.memory.buffer, this.w.preview_render(), this.frames * 2); this.pos = 0; }
      l[i] = this.audio[this.pos * 2]; r[i] = this.audio[this.pos * 2 + 1]; this.pos++;
    }
    return true;
  }
}
registerProcessor('mehfil', Mehfil);
