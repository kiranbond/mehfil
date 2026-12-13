#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Mehfil: Indian percussion kits for the synthesised drum engine (firmware/src/drum_synth.c).

tools/gen_drumkits.py appends MEHFIL_KITS to its list (one line), so the factory kits and the web editor see them.
Each kit has 16 lanes, one per white key of the drum track, and the lane names are SLOOP's (KICK SNARE ...). What a
lane plays in these kits (the bols of the tabla, the dayan on the right, the bayan on the left):

  TABLA    KICK  ge (bayan, open)        KICK2 ke (bayan, flat slap)    SNARE  tin (dayan, rim, rings)
           SNARE2 na (dayan, rim, short)  CLAP  te (flat slap)           CHH    ta (dayan, closed)
           OHH   tun (dayan, centre)     TOMLO  dha low ring (bayan)    TOMHI  re (dayan, centre, short)
           CONGA ti (index, light)       RIM    kat (flat both)         SHAKER ghungroo
           COWBELL manjira               CLAVE  khartal                  CRASH/RIDE finger cymbals (open / ring)
  DHOLAK   KICK  ge  KICK2 ke  SNARE  na  SNARE2 tin  CLAP  clap  CHH  closed na  OHH  ring  TOMLO  open bass
           TOMHI  high head  CONGA  rim  RIM  stick  SHAKER ghungroo  COWBELL manjira  CLAVE khartal

The dayan is tuned to Sa = C (261.6 Hz, the ROOT of a new track): the drum track's per-lane TUNE moves it.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from gen_drumkits import S, enc, K808, kit, LANES   # noqa: E402

SA = 261.63

_COMMON = dict(
    CRASH=S(None, 6000, src="metal", nlev=70, ndec=900, filt=("bp", 6500, .6), hpf=4000, click=20, level=6),
    RIDE=S(None, 6000, src="metal", nlev=64, ndec=1600, filt=("bp", 7500, .7), hpf=5000, level=7),
    SHAKER=S(None, src="white", nlev=90, nhold=10, ndec=40, filt=("bp", 9000, .25), level=10),
    COWBELL=S("bell", 2200, 0, 5, 2, 360, 80, 1.5, 60, 20, level=3),          # manjira
    CLAVE=S("tri", 1500, 0, 5, 0, 30, 100, 2.1, 50, 70, "white", 50, 0, 8, ("bp", 3000, .5, "all")),   # khartal
)

TABLA = kit(K808, **_COMMON,
    KICK=S("sine", 98, 3, 80, 20, 520, 124, 2.0, 24, 30, "white", 20, 0, 14, ("lp", 900, .1), level=2),   # ge
    KICK2=S("sine", 150, 5, 20, 0, 70, 112, 1.5, 30, 70, "white", 50, 0, 20, ("lp", 1800, .1)),          # ke
    SNARE=S("sine", SA, 0, 5, 20, 900, 116, 2.0, 70, 40, "white", 24, 0, 10, ("bp", 3000, .3)),       # tin
    SNARE2=S("sine", SA, 0, 5, 0, 320, 114, 3.0, 60, 100, "white", 40, 0, 12, ("bp", 4000, .4)),      # na
    CLAP=S("sine", 220, 0, 5, 0, 55, 80, 1.5, 40, 80, "white", 90, 0, 40, ("bp", 2200, .4, "all"), level=9),        # te
    CHH=S("sine", SA, 0, 5, 0, 70, 108, 2.0, 40, 100, "white", 30, 0, 8, ("bp", 3500, .3)),            # ta
    OHH=S("sine", SA, 0, 5, 30, 1400, 120, 2.0, 60, 60, "white", 14, 0, 10, ("lp", 2500, .1), level=1),    # tun
    TOMLO=S("sine", 110, 4, 60, 10, 600, 122, 2.0, 30, 20, "white", 12, 0, 10, ("lp", 800, .1), level=2),  # dha low
    TOMHI=S("sine", SA, 0, 5, 0, 260, 112, 3.0, 30, 70, "white", 24, 0, 10, ("bp", 3000, .3)),          # re
    CONGA=S("sine", SA, 0, 5, 0, 110, 100, 2.0, 40, 90, "white", 20, 0, 6, ("bp", 3200, .3)),           # ti
    RIM=S("tri", 400, 0, 5, 0, 45, 100, 1.5, 50, 110, "white", 80, 0, 20, ("bp", 2600, .4, "all"), level=8),         # kat
)

DHOLAK = kit(K808, **_COMMON,
    KICK=S("sine", 85, 4, 70, 20, 480, 124, 2.0, 20, 24, "white", 18, 0, 14, ("lp", 800, .1), level=2),
    KICK2=S("sine", 130, 5, 20, 0, 80, 112, 1.5, 30, 70, "white", 50, 0, 20, ("lp", 1600, .1)),
    SNARE=S("sine", 330, 0, 5, 0, 260, 114, 2.0, 50, 70, "white", 40, 0, 14, ("bp", 2500, .3)),
    SNARE2=S("sine", 500, 0, 5, 0, 600, 112, 2.0, 60, 40, "white", 30, 0, 10, ("bp", 3500, .3)),
    CLAP=S(None, src="clap", nlev=110, ndec=130, filt=("bp", 1500, .35), hpf=700),
    CHH=S("sine", 330, 0, 5, 0, 70, 106, 2.0, 40, 100, "white", 34, 0, 8, ("bp", 3000, .3)),
    OHH=S("sine", 500, 0, 5, 20, 1000, 112, 2.0, 60, 40, "white", 14, 0, 10, ("lp", 3000, .1)),
    TOMLO=S("sine", 95, 3, 60, 16, 700, 122, 2.0, 24, 20, "white", 12, 0, 10, ("lp", 700, .1), level=2),
    TOMHI=S("sine", 420, 2, 20, 0, 300, 112, 2.0, 40, 60, "white", 24, 0, 10, ("bp", 3000, .3)),
    CONGA=S("sine", 700, 0, 5, 0, 120, 96, 2.0, 40, 90, "white", 30, 0, 6, ("bp", 3500, .3)),
    RIM=S("tri", 1200, 0, 5, 0, 30, 96, 1.47, 60, 100, "white", 70, 0, 10, ("bp", 3000, .4, "all")),
)

# name (8 at most), style (12 at most), crush, kit
MEHFIL_KITS = [
    ("TABLA", "TABLA", 0, TABLA),
    ("DHOLAK", "DHOLAK", 0, DHOLAK),
]


def write_bin(path, k):
    """one kit as a dsu_kit_t (364 bytes): the web editor and the browser audio load kits in this form"""
    name, _style, crush, lanes = k
    out = bytearray(name.encode().ljust(8, b"\0")) + bytes([crush, 0, 0, 0])
    for lane in LANES:
        out += bytes(x & 255 for x in enc(lanes[lane]))
    assert len(out) == 364
    Path(path).write_bytes(out)


if __name__ == "__main__":
    for k in MEHFIL_KITS:
        write_bin(f"{sys.argv[1]}/{k[0].lower()}.kit", k)
        print("wrote", k[0])
