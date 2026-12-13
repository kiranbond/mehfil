#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Turns a loop of a MIDI file into a Mehfil "song file" (JSON) that the simulator's "Load song" button plays on the FM-1's tracks:
# three synth tracks and the drum track, up to 64 sixteenth-note steps each.
#   python3 tools/mehfil_song.py song.mid out.json --bars 12-16 --bpm 130 --root 7 --scale ASAV \
#       --track 1=PHYS:PLUCK_BASS --track 5=PHYS:SITAR --track 2=PHYS:STEEL_GTR
# --track MIDI_CHANNEL(1-16)=ENGINE:PRESET puts that channel on the next synth track (max 3); drums (channel 10) go to the drum track.
# Notes are rounded to the 16th grid; a longer note becomes a note plus ties. A copyrighted song is for your own use: don't commit its file.
import argparse, json, sys
import mido
ENG = {'PHYS': 10, 'TRIO': 6, 'FORMANT': 5}
LANE_NOTE = [36, 35, 38, 39, 42, 46, 44, 37, 40, 43, 48, 49, 51, 70, 63, 56]   # drums.c: the drum track's 16 lanes
NEAR = {54: 13, 64: 14, 62: 14, 60: 14, 69: 13, 82: 13, 57: 11, 52: 11, 55: 11, 59: 12, 41: 9, 45: 9, 47: 10, 50: 10, 53: 10}   # GM sounds with no lane of their own

def main():
    a = argparse.ArgumentParser(); a.add_argument('mid'); a.add_argument('out'); a.add_argument('--bars', default='0-4'); a.add_argument('--bpm', type=int)
    a.add_argument('--root', type=int, default=0); a.add_argument('--scale', default='ASAV'); a.add_argument('--name', default='song'); a.add_argument('--track', action='append', default=[])
    a.add_argument('--presets', help='the preset index table: "PHYS:SITAR=7,..." (see mehfil_lib.mjs presetsOf)')
    o = a.parse_args(); b0, b1 = map(int, o.bars.split('-'))
    m = mido.MidiFile(o.mid); tpb = m.ticks_per_beat; step = tpb // 4; n = (b1 - b0) * 16
    if n > 64: sys.exit('at most 4 bars (64 sixteenth steps)')
    t0 = b0 * 4 * tpb; ev = []; t = 0
    for x in mido.merge_tracks(m.tracks):
        t += x.time
        if x.type in ('note_on', 'note_off'): ev.append((t, x))
    tempo = o.bpm or 120
    song = {'name': o.name, 'bpm': tempo, 'root': o.root, 'scale': o.scale, 'len': n, 'tracks': [], 'drums': [0] * n}
    for spec in o.track[:3]:
        ch, vo = spec.split('=', 1); eng, name = vo.split(':'); ch = int(ch) - 1
        steps = [None] * n; on = {}
        for t, x in ev:
            if x.channel != ch: continue
            if x.type == 'note_on' and x.velocity > 0: on[x.note] = (t, x.velocity)
            elif x.note in on:
                s, vel = on.pop(x.note)
                if not (t0 <= s < t0 + n * step): continue
                i = round((s - t0) / step); d = max(1, round((t - s) / step))
                for j in range(i, min(n, i + d)):
                    cell = steps[j] or {'n': [], 'tie': j > i, 'vel': vel}
                    if j == i or cell['tie']:
                        cell['n'] = sorted(set(cell['n'] + [x.note]))[:4]; steps[j] = cell
        song['tracks'].append({'engine': ENG[eng], 'preset': name.replace('_', ' '), 'steps': steps})
    for t, x in ev:
        if x.channel == 9 and x.type == 'note_on' and x.velocity > 0 and t0 <= t < t0 + n * step:
            lane = LANE_NOTE.index(x.note) if x.note in LANE_NOTE else NEAR.get(x.note)
            if lane is not None: song['drums'][round((t - t0) / step) % n] |= 1 << lane
    json.dump(song, open(o.out, 'w'))
    print(f"{o.out}: {n} steps, {len(song['tracks'])} synth tracks, {sum(bool(d) for d in song['drums'])} drum steps")
main()
