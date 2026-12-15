# Mehfil

Indian classical firmware for the M-VAVE FM-1 pocket synth, built on [SLOOP](https://github.com/isod89/sloop-fm1) (2.8.5): raga scales in just intonation around a movable Sa, Indian voices, a tabla and dholak kit with thekas.

**Try it in your browser: https://kiranbond.github.io/mehfil/** (the firmware's own sound engine, compiled to WebAssembly; pick a raga, Sa, theka, tempo and lead voice, or play the raga on the keys).

**Status: early, browser-only.** Nothing here has been flashed to an FM-1 yet, and the sounds were shaped by measurement (pitch, level, decay), not by ear. A flashable build needs JieLi's toolchain (see SLOOP's [BUILDING.md](BUILDING.md)).

## What is in it
- **Ten thaats and two ragas, in just tuning.** Bilawal, Kalyan, Khamaj, Kafi, Asavari, Bhairavi, Bhairav, Todi, Purvi, Marwa, and ragas Malkauns and Durga. They are in SLOOP's scale list (`SEL` > `SCL`). Notes are tuned in just intonation relative to Sa = the track's `ROOT` (komal re +12 cents, shuddha ga -14, tivra ma -10, and so on), within 3 cents of the ratios. SLOOP's own scales stay equal-tempered.
- **Voices** (in the PRESETS list): sarangi, santoor, veena, sitar meend (glide), bansuri, shehnai, harmonium, shruti box. SLOOP's own sitar, tanpura and tabla hand-drum are there too. Meend is a mono, legato voice with glide: play two keys together or use a SLIDE step.
- **TABLA and DHOLAK drum kits**, and **thekas** for teentaal, keherwa, dadra, rupak and jhaptaal (`tools/mehfil_thekas.py`; one step per matra, dha = na + ge). The kits' lane names are still SLOOP's (kick, snare, ...); `tools/mehfil_kits.py` says which bol is which.
- Not done: gamak (fast ornament) as a gesture, compound bols (ektaal), loading thekas from the device's own screens, a flashable build.

## How it is organised
Mehfil's code is in a few new files, and SLOOP's own files differ from upstream by one-line hooks:
- `firmware/src/mehfil.h`: scales, tuning, voice presets, levels. Hooks in `core.h`, `params.c`, `seq.c`, `voice.c`, `engines.c`, `eng_phys.c`, `eng_trio.c`, `eng_formant.c`, `ui.c`.
- `tools/mehfil_kits.py`, `tools/mehfil_thekas.py`, `tools/mehfil_site.mjs` (builds `docs/`), `web/mehfil/` (the page).
- `tests/mehfil_*`: pitch, voice and kit tests and a demo renderer, all through the wasm build.

## Build the demo and run the tests
```
python3 tools/build_preview.py                 # needs clang and wasm-ld
python3 tools/mehfil_kits.py build/mehfil && python3 tools/mehfil_thekas.py build/mehfil/thekas.json
node tests/mehfil_pitch_test.mjs build/preview/sloop-preview.wasm
node tests/mehfil_voice_test.mjs .
node tools/mehfil_site.mjs                     # writes docs/ (GitHub Pages: Settings > Pages > main, /docs)
LEAD=BANSURI SCALE=20 node tests/mehfil_demo.mjs . KEHERWA 110 30 demo.wav
```

## Credits and licence
Mehfil is a fork of SLOOP by 3dSam (isod89), which is based on Felucca by Leo Kuroshita / Hugelton Instruments. GPL-3.0-only: see [LICENSE](LICENSE) and [LICENSING.md](LICENSING.md). The upstream README is kept as [SLOOP-README.md](SLOOP-README.md).

## Browser simulator

`docs/index.html` is a simulator of the FM-1: the firmware's own screens, buttons, knobs and keys, and its sound engine, compiled to WebAssembly (`firmware/host/sim.c`, built by `tools/build_sim.py`). Play the keys with the mouse or the computer keyboard (A S D F G H J K L ; are the white keys from C4, W E T Y U O P the black ones, Z/X shift the octave, Space is PLAY). `docs/player.html` is the sound-only demo. Rebuild `docs/` with `python3 tools/build_preview.py && python3 tools/build_sim.py && python3 tools/mehfil_thekas.py build/mehfil/thekas.json && node tools/mehfil_site.mjs`.

### Song files

`tools/mehfil_song.py` turns a loop of a MIDI file (up to 4 bars, 64 sixteenth steps) into a JSON song file; the simulator's "Load a song file…" button plays it on the three synth tracks and the drum track. Example: `python3 tools/mehfil_song.py song.mid out.json --bars 12-16 --bpm 130 --root 7 --scale ASAV --track 2=PHYS:PLUCK_BASS --track 6=PHYS:SITAR --track 3=PHYS:STEEL_GTR` (`--track` takes a 1-16 MIDI channel). Songs under copyright are for your own use; don't commit their files.

### Learn mode

The simulator's Learn mode lights keys (blue) from a lesson, and you press them: **Wait for me** (the next key lights and waits), **Play along** (lights in time, with a score) or **Listen** (it plays the lesson with sound). Lessons are a raga's scale up and down, a practice phrase, or the lead of a loaded song file. It is done in the page (`web/mehfil/index.html`) so far; the firmware's key LEDs have a guide light that a device version would use.

### LEARN on the device (draft)

`firmware/src/mehfil_learn.h` adds MENU > SEQ > LEARN to the firmware (HOME held, SELECT to SEQ, PRESETS to LEARN, OCT+): the key to press lights, the screen names it in swara (SA RE- GA…), a right key moves on, a wrong key does nothing, and a score shows at the end. PRESETS picks the lesson: the selected track's raga up and down, a practice phrase, or the notes of the selected track's own pattern (bring a song in with the editor's Import MIDI). It runs in the simulator (`node tests/mehfil_learn_test.mjs build/sim/mehfil-sim.wasm`) and the host UI test passes; it has **not** been built for or run on an FM-1.

**Lessons in a user slot.** `tools/mehfil_lessons.py` makes a lesson library the FM-1 reads from a user sample slot: `ragas` writes 24 lessons (each of the 12 Indian scales up and down, and as 3-note alankars), `midi` turns a MIDI line into a lesson, `build` writes the slot image, `load SLOT FILE.json` sends it over USB MIDI with the editor's existing sample-slot protocol, so loading lessons needs **no reflash** (the firmware needs LEARN once). The slot is an ordinary sample slot with one zone on key 127 (nothing plays it) whose "audio" is the lesson file; it takes one of the four sample slots and holds hundreds of lessons. The lessons follow the nine built-in ones in the PRESETS order, and the screen shows the lesson's name and number (`BHRV UD 10/33`). The simulator's "Put the 24 raga lessons in slot 3" button does what the editor would. **Untested on a device:** the slot goes through the same checks the editor's upload does (`smp_zone_ok`, run by `tests/mehfil_learn_test.mjs`), but the upload itself, and Learn on an FM-1, are not.

**Built-in lessons (on the device).** `LEARN` has nine lessons without loading anything: UP DOWN, PHRASE, TRACK (the notes of the selected track), then six alankars, the classic sargam drills played from each degree of the raga up and mirrored down: SRG RGM, SRS RGR, SGRM, SRGM, SSRR, SGRG. They are made from the selected track's raga and Sa, so they follow what you set. (`tests/mehfil_learn_test.mjs`)

**SONGS on the device.** `MENU > SEQ > SONGS` has six ready-made starting points, the same idea as the browser's Quick start: BHAIRAV (teental, sitar), YAMAN (keherwa, santoor), BHAIRAVI (dadra, sarangi), KAFI (rupak, bansuri), DURGA (keherwa, veena), MALKAUNS (jhaptaal, shehnai). PRESETS picks one, OCT+ loads it into tracks 1 to 3 and the drums, and starts it. It replaces what is on those tracks (like loading a project). After a song, a long HOME press opens the menu **on SONGS** (not at the top), so the next song is: hold HOME, turn PRESETS, press OCT+. If a song is still playing, OCT+ stops it and starts the next one (NEXT SONG). The data is a few hundred bytes (`firmware/src/mehfil_demo.h`); to add one, add a row to `DEMO`. Run in the simulator by `tests/mehfil_demo_test.mjs`; **not yet tried on a device.**

**Loops in SONGS.** After the six starting points, `SONGS` lists 20 ready-made loops (`assets/loops/*.song.json`): ten classical (Carnatic tillanas and kritis, Hindustani Jog, Babul Mora, a Kaharwa dhun, a teentaal study) and ten Hindi, Tamil and Telugu film rhythms. Each is up to 64 sixteenth steps on three synth tracks and the drums; OCT+ loads and plays it. `tools/mehfil_loops.py assets/loops firmware/src/mehfil_loops_data.h` packs the song files into the firmware's table (about 600 bytes a loop); the song files are the same format as the simulator's "Load a song file", and `tests/mehfil_loops_test.mjs FOLDER` checks every file's format and plays it. To add a loop: put its `.song.json` in `assets/loops/`, run the tool, rebuild. A song file may carry `"kit"` (the drum kit number, default 5 = 808). `tools/mehfil_loops_profile.py` is the table that gives each loop its own instruments and kit (the files arrived with the same sitar, bass and guitar and the 808 kit everywhere).

**Copyright note.** The film loops are short pitch sketches of hooks, or rhythm studies with a newly written lead, of songs that are still under copyright (their composers and labels hold the rights), and Bho Shambho is a modern composition. They are in this repo at the owner's decision. If a rights holder objects, delete the file from `assets/loops/` and rerun the tool.

**Loops from recordings.** The loops were first sketches from published notation of each hook. `tools/mehfil_loops_from_midi.py` rebuilds them from audio-to-MIDI transcriptions of recordings (not in the repo): it finds the tempo from the drum or note onsets, takes the 4-bar window that repeats most, and makes the lead (highest notes, off-raga noise dropped), the bass (or a Sa-Pa drone), the chords, the drums (kick, snare, hat) and the raga from it. Transcriptions of recordings are rough (the lead can pick up overtones and neighbours); read a loop as a sketch of the recording, and edit it on the device. The sketch versions are in the git history (commit 84925f0). The tabla loop has no pitched part in its MIDI, so it keeps its sketch.
