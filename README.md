# Mehfil

Indian classical firmware for the M-VAVE FM-1 pocket synth: raga scales played in just intonation (shruti) around a movable Sa, with sitar, tanpura and hand-drum voices, built on [SLOOP](https://github.com/isod89/sloop-fm1).

**Status: early.** What works so far, measured in the browser audio build:
- Six Indian scales: Bhairav, Todi, Purvi and Marwa thaats, and ragas Malkauns and Durga. The other thaats are SLOOP's MAJ, LYD, MIX, DOR, MIN and PHRY.
- Just-intonation tuning for those scales around Sa (the track's ROOT), accurate to within 3 cents of the ratios.
- SLOOP's own SITAR, TANPURA and HAND DRUM sounds.

Planned: tabla thekas, bansuri / harmonium / sarangi presets, meend and gamak ornaments, Mehfil branding, a playable browser page.

## Try the tuning test
```
python3 tools/build_preview.py            # needs clang and wasm-ld
node tests/mehfil_pitch_test.mjs build/preview/sloop-preview.wasm
```

## Credits and licence
Mehfil is a fork of SLOOP by 3dSam (isod89), which is based on Felucca by Leo Kuroshita / Hugelton Instruments. GPL-3.0-only, see [LICENSE](LICENSE) and [LICENSING.md](LICENSING.md); the upstream README is kept as [SLOOP-README.md](SLOOP-README.md).
