#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Mehfil: compile the FM-1 simulator (firmware/host/sim.c: the real UI and sound engine) to WebAssembly.
python3 tools/build_sim.py   -> build/sim/mehfil-sim.wasm.  Needs clang and wasm-ld (no Emscripten, no JieLi toolchain)."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GEN, OUT, SHIM = ROOT / 'build/gen', ROOT / 'build/sim', ROOT / 'tools/wasm_shim'
EXPORTS = ['init', 'audio', 'ui', 'screen', 'frames', 'rate', 'btn', 'key', 'enc', 'led', 'nb', 'playing', 'preset', 'param', 'global', 'select', 'step', 'stepn', 'drum_step', 'clear', 'play', 'slot', 'slot_scan', 'song_count', 'song_open', 'song_play']


def main():
    GEN.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for script, header in [('gen_tables.py', 'felucca_tables.h'), ('gen_samples.py', 'felucca_samples.h'),
                           ('gen_drumkits.py', 'felucca_drumkits.h'), ('gen_fm6_patches.py', 'felucca_fm6.h'),
                           ('gen_font.py', 'felucca_font.h'), ('gen_icons.py', 'felucca_icons.h'), ('gen_logo.py', 'sloop_logo.h')]:
        subprocess.run([sys.executable, str(ROOT / 'tools' / script), str(GEN / header)], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    mem = OUT / 'mem.o'
    subprocess.run(['clang', '--target=wasm32', '-O2', '-fno-builtin', '-ffreestanding', '-c', str(SHIM / 'mem.c'), '-o', str(mem)], cwd=ROOT, check=True)
    subprocess.run(['clang', '--target=wasm32', '-O2', '-fwrapv', '-fno-strict-aliasing', '-ffreestanding', '-nostdlib', '-w',
                    '-I' + str(SHIM), '-I' + str(GEN), '-I' + str(ROOT / 'firmware/src'), '-I' + str(ROOT / 'firmware/hal'),
                    str(ROOT / 'firmware/host/sim.c'), str(mem), '-Wl,--no-entry', '-Wl,--export-memory',
                    '-Wl,--initial-memory=33554432', '-Wl,-z,stack-size=262144']
                   + ['-Wl,--export=sim_' + n for n in EXPORTS] + ['-o', str(OUT / 'mehfil-sim.wasm')], cwd=ROOT, check=True)
    mem.unlink()
    print('Simulator built:', OUT / 'mehfil-sim.wasm')


if __name__ == '__main__':
    main()
