#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Mehfil: tabla thekas (the basic cycle of each tala) as drum-track patterns for the TABLA kit (mehfil_kits.py).

A matra (beat) is one step. Every bol is a set of drum-track lanes (the white keys; drums.c LANE_NOTE order):
  ge=KICK ke=KICK2 tin=SNARE te=CLAP ta=HAT tun=OPEN HAT kat=RIM na=SNARE 2 dha_low=LOW TOM re=HI TOM ti=CONGA
  ghungroo=SHAKER manjira=COWBELL
Dha = na + ge, dhin = tin + ge, dhi = ti + ge (the left and right hand together, as on the tabla).

  python3 tools/mehfil_thekas.py OUT.json      the thekas as lane lists
"""
import json
import sys

LANE = dict(ge=0, ke=1, tin=2, te=3, ta=4, tun=5, kat=7, na=8, dha_low=9, re=10, ti=14, ghungroo=13, manjira=15)
BOL = {
    "Dha": ["na", "ge"], "Dhin": ["tin", "ge"], "Dhi": ["ti", "ge"], "Dhe": ["te", "ge"],
    "Na": ["na"], "Tin": ["tin"], "Ta": ["ta"], "Ti": ["ti"], "Te": ["te"], "Tun": ["tun"], "Tu": ["tun"],
    "Ge": ["ge"], "Ke": ["ke"], "Ka": ["ke"], "Kat": ["kat"], "Re": ["re"],
}
# tala: (matras, the vibhag (bars) as lengths, the bols). One step per matra, so the compound bols (Ektaal's
# DhaGe TiRaKiTa) are not here yet
THEKAS = {
    "TEENTAAL": (16, [4, 4, 4, 4],
                 "Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha"),
    "KEHERWA": (8, [4, 4], "Dha Ge Na Ti Na Ka Dhi Na"),
    "DADRA": (6, [3, 3], "Dha Dhi Na Dha Tu Na"),
    "RUPAK": (7, [3, 2, 2], "Tin Tin Na Dhi Na Dhi Na"),
    "JHAPTAAL": (10, [2, 3, 2, 3], "Dhi Na Dhi Dhi Na Ti Na Dhi Dhi Na"),
}


def lanes(bol):
    return sorted({LANE[x] for x in BOL[bol]})


def build():
    out = {}
    for name, (n, vib, text) in THEKAS.items():
        bols = text.split()
        assert len(bols) == n, (name, len(bols), n)
        assert sum(vib) == n, name
        out[name] = {"matras": n, "vibhag": vib, "bols": bols, "steps": [lanes(b) for b in bols]}
    return out


def dstep_bytes(lane_list):
    """a drum-track step (core.h dstep_t, 10 bytes): a bit per lane, then the 2-bit levels and ratchets (0 = normal)"""
    mask = sum(1 << l for l in lane_list)
    return bytes([mask & 255, mask >> 8, 0, 0, 0, 0, 0, 0, 0, 0])


if __name__ == "__main__":
    json.dump(build(), open(sys.argv[1], "w"), indent=1)
    print("wrote", sys.argv[1], ", ".join(THEKAS))
