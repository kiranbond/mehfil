#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Rebuilds a loop (assets/loops/NN_name.song.json) from an audio-to-MIDI transcription of a recording (events at their real
# times, nominal 120 BPM, the lead and the harmony on channel 0, a bass on channel 1, drums on channel 10).
#   python3 tools/mehfil_loops_from_midi.py MIDI_DIR assets/loops
# For each existing loop of the same name it keeps the voices, the kit, the step count and the tempo as a hint and then:
#  1. finds the step length (a sixteenth) that the drum or note onsets fall on, so the loop plays at the recording's tempo;
#  2. takes the window of len steps that repeats most in the recording (the hook / the chorus / the cycle);
#  3. makes the lead from the highest notes, the bass from channel 1 (or a Sa-Pa drone), a chord track from the notes between,
#     the drums from channel 10 (kick, snare, hat), and finds the root and scale that fit the lead.
import cmath, glob, json, math, os, sys
import mido
LANE_NOTE = [36, 35, 38, 39, 42, 46, 44, 37, 40, 43, 48, 49, 51, 70, 63, 56]
NEAR = {54: 13, 64: 14, 62: 14, 60: 14, 69: 13, 82: 13, 57: 11, 52: 11, 55: 11, 59: 12, 41: 9, 45: 9, 47: 10, 50: 10, 53: 10}
SCALES = {'MAJ': [0, 2, 4, 5, 7, 9, 11], 'MIN': [0, 2, 3, 5, 7, 8, 10], 'DOR': [0, 2, 3, 5, 7, 9, 10], 'MIX': [0, 2, 4, 5, 7, 9, 10],
          'PEN': [0, 2, 4, 7, 9], 'MPEN': [0, 3, 5, 7, 10], 'HARM': [0, 2, 3, 5, 7, 8, 11], 'PHRY': [0, 1, 3, 5, 7, 8, 10],
          'BHRV': [0, 1, 4, 5, 7, 8, 11], 'TODI': [0, 1, 3, 6, 7, 8, 11], 'PURV': [0, 1, 4, 6, 7, 8, 11], 'MARW': [0, 1, 4, 6, 7, 9, 11],
          'MALK': [0, 3, 5, 8, 10], 'DURG': [0, 2, 5, 7, 9], 'KALY': [0, 2, 4, 6, 7, 9, 11], 'KHAM': [0, 2, 4, 5, 7, 9, 10],
          'ASAV': [0, 2, 3, 5, 7, 8, 10], 'BHRI': [0, 1, 3, 5, 7, 8, 10], 'BILV': [0, 2, 4, 5, 7, 9, 11], 'KAFI': [0, 2, 3, 5, 7, 9, 10]}


INDIAN = {k: v for k, v in SCALES.items() if k in ('BHRV', 'TODI', 'PURV', 'MARW', 'MALK', 'DURG', 'BILV', 'KALY', 'KHAM', 'KAFI', 'ASAV', 'BHRI')}   # (the scales the device and the page have)


def load(f):
    m = mido.MidiFile(f); sec = 0.0; tempo = 500000; on = {}; out = []
    for x in mido.merge_tracks(m.tracks):
        sec += mido.tick2second(x.time, m.ticks_per_beat, tempo)
        if x.type == 'set_tempo': tempo = x.tempo
        if x.type == 'note_on' and x.velocity > 0: on[(x.channel, x.note)] = (sec, x.velocity)
        elif x.type in ('note_off', 'note_on') and (x.channel, x.note) in on:
            s, v = on.pop((x.channel, x.note)); out.append((x.channel, x.note, s, max(sec - s, 0.02), v))
    return sorted(out, key=lambda e: e[2])


def grid(ev, hint_bpm, span):
    """the step length L (s) and phase: the comb of the onsets, weighted (drums first), near the hinted tempo"""
    on = [(e[2], 1.0 if e[0] == 9 else 0.6) for e in ev if e[0] in (0, 1, 9)]
    Lh = 15.0 / hint_bpm; best = None
    for k in range(int(span[0] * Lh * 1000), int(span[1] * Lh * 1000)):
        L = k / 1000.0
        if not 0.06 <= L <= 0.30: continue
        z = sum(w * cmath.exp(2j * math.pi * t / L) for t, w in on)
        # a slight pull toward the hint (the comb has octave ambiguities)
        sc = abs(z) / len(on) * (1.0 - 0.15 * abs(math.log(L / Lh)))
        if best is None or sc > best[0]: best = (sc, L, cmath.phase(z))
    _, L, ph = best
    return L, ph / (2 * math.pi) * L


def fit_scale(lead):
    w = [0.0] * 12
    for pc, d in lead: w[pc % 12] += d
    tot = sum(w) or 1; best = None
    for r in range(12):
        for name, mask in INDIAN.items():
            cov = sum(w[(r + d) % 12] for d in mask) / tot
            sc = cov - 0.02 * len(mask) + (0.01 if name in ('BHRV', 'ASAV', 'KAFI', 'KHAM', 'BILV', 'BHRI') else 0)
            if best is None or sc > best[0]: best = (sc, r, name)
    return best[1], best[2]


def convert(midi, hint, name):
    ev = load(midi); N = hint['len']; bpm0 = hint['bpm']
    L, ph = grid(ev, bpm0, (0.55, 1.8) if hint.get('classical') else (0.82, 1.22))   # (a film song's tempo is known: a narrow search)
    bpm = round(15.0 / L)
    while bpm < 40: bpm *= 2          # (a very slow grid: play the loop at double speed on a finer grid)
    while bpm > 240: bpm //= 2
    step = lambda t: round((t - ph) / L)
    last = max(step(e[2]) for e in ev) + 1
    # per-step features of a window: the pitched onsets, drum onsets
    pit = {}
    for ch, n, s, d, v in ev:
        if ch in (0,): pit.setdefault(step(s), []).append((n, d, v))
    drm = {}
    for ch, n, s, d, v in ev:
        if ch == 9: drm.setdefault(step(s), set()).add(n)
    bar = 16 if N % 16 == 0 else 12 if N == 48 else 28 if N == 56 else 16
    def feat(a):
        f = []
        for i in range(a, a + N):
            ns = pit.get(i, [])
            f.append((frozenset(n % 12 for n, d, v in ns), frozenset(drm.get(i, ()))))
        return f
    # the downbeat: the offset in the bar where the kicks (and the snare half a bar later) fall most, so a loop starts on a bar line
    q = 0
    if drm:
        sc = [sum(1 for i, ns in drm.items() if (i - q0) % bar == 0 and 36 in ns) * 2 + sum(1 for i, ns in drm.items() if (i - q0) % bar == bar // 2 and 38 in ns)
              for q0 in range(bar)]
        q = max(range(bar), key=lambda x: sc[x])
    starts = list(range(q, max(q + 1, last - N), bar))
    feats = {a: feat(a) for a in starts}
    def act(a):
        return sum(1 for i in range(a, a + N) if i in pit) / N, sum(1 for i in range(a, a + N) if i in drm) / N
    def sim(f, g):
        s = 0
        for (p, d), (q, e) in zip(f, g):
            if p or q: s += len(p & q) / max(1, len(p | q))
            if d or e: s += 0.5 * len(d & e) / max(1, len(d | e))
        return s / N
    best = None
    for a in starts:
        pa, da = act(a)
        if pa < 0.25: continue
        others = sorted((sim(feats[a], feats[b]) for b in starts if abs(b - a) >= N), reverse=True)[:3]
        rep = sum(others) / max(1, len(others))
        sc = rep * (0.5 + pa) * (0.6 + da)
        if best is None or sc > best[0]: best = (sc, a)
    if not best: raise SystemExit(f'{name}: no pitched window')
    a0 = best[1]
    # lead: the highest note at each onset in the window, kept between 55 and 84 by octaves; ties for the length of the note
    lead = [None] * N; harm = [None] * N
    notes = []
    for i in range(a0, a0 + N):
        ns = sorted(pit.get(i, []), key=lambda x: -x[0])
        if ns: notes.append((i - a0, ns))
    med = sorted(n for _, ns in notes for n, d, v in ns[:1])
    shift = 0
    if med:
        m = med[len(med) // 2]
        while m + shift > 76: shift -= 12
        while m + shift < 60: shift += 12
    pcs = [(top[0] % 12, top[1]) for _, ns in notes for top in ns[:1]]
    root, scale = fit_scale(pcs) if pcs else (hint['root'], hint['scale'])
    mask = {(root + d) % 12 for d in INDIAN[scale]}
    for i, ns in notes:
        top = ns[0]; n = top[0] + shift
        if top[0] % 12 not in mask and top[1] < 0.3: continue      # a short note outside the raga: transcription noise
        while n > 84: n -= 12                                        # a stray overtone: down an octave
        while n < 55: n += 12
        dur = max(1, min(8, round(top[1] / L)))
        vel = max(60, min(120, 40 + top[2] // 2 + 20))
        for j in range(i, min(N, i + dur)):
            if j == i or lead[j] is None:
                lead[j] = {'n': [n], 'tie': j > i, 'vel': vel}
        mids = sorted({x[0] + shift - 12 for x in ns[1:3] if 36 <= x[0] + shift - 12 <= 70 and x[0] != top[0] and x[0] % 12 in mask})[:3]
        if mids and i % 2 == 0: harm[i] = {'n': mids, 'tie': False, 'vel': 80}
    # bass: channel 1 in the window (folded into 30..52), else a Sa-Pa drone on the root
    bass = [None] * N; b = [(step(s) - a0, n, d, v) for ch, n, s, d, v in ev if ch == 1 and a0 <= step(s) < a0 + N]
    if len(b) >= 4:
        for i, n, d, v in b:
            n2 = n
            while n2 > 52: n2 -= 12
            while n2 < 30: n2 += 12
            for j in range(i, min(N, i + max(1, min(4, round(d / L))))):
                if j == i or bass[j] is None: bass[j] = {'n': [n2], 'tie': j > i, 'vel': 68}
    else:
        sa = 36 + root % 12
        for i in range(0, N, 16):
            bass[i] = {'n': [sa], 'tie': False, 'vel': 90}
            for j in range(i + 1, min(N, i + 8)): bass[j] = {'n': [sa], 'tie': True, 'vel': 90}
            if i + 8 < N: bass[i + 8] = {'n': [sa + 7], 'tie': False, 'vel': 85}
            for j in range(i + 9, min(N, i + 16)): bass[j] = {'n': [sa + 7], 'tie': True, 'vel': 85}
    for tr in (lead, bass, harm):                                   # a tie holds the note before it: cut the ones a later note interrupted
        prev = None
        for i, c in enumerate(tr):
            if c and c['tie'] and (prev is None or prev['n'] != c['n']): tr[i] = c = None
            prev = c
    drums = [0] * N; hasdrm = sum(1 for i in range(a0, a0 + N) if i in drm) >= 6
    if hasdrm:
        # the groove: for each step of the bar, how often each drum hits over the bars of the song that have drums; the loop
        # plays that repeating bar, and the last bar of the window as it was (the fill)
        nb = (last - q) // bar; cnt = {}; used = 0; per = {36: [], 38: [], 42: []}
        for k in range(nb):
            hits = [(i, n) for i in range(q + k * bar, q + (k + 1) * bar) for n in drm.get(i, ())]
            if len(hits) < 4: continue
            used += 1
            for n in per: per[n].append(sum(1 for i, m in hits if m == n))
            for i, n in hits: cnt[(i - q - k * bar, n)] = cnt.get((i - q - k * bar, n), 0) + 1
        groove = [0] * bar
        for n in (36, 38, 42):                                    # the usual number of hits of each drum in a bar, at the steps it falls on most
            if not used or not per[n]: continue
            k = round(sorted(per[n])[len(per[n]) // 2])
            top = sorted(range(bar), key=lambda pos: (-cnt.get((pos, n), 0), pos))[:k]
            for pos in top:
                if cnt.get((pos, n), 0) / used >= 0.2: groove[pos] |= 1 << LANE_NOTE.index(n)
        for pos in range(bar):
            for j in range(pos, N, bar): drums[j] = groove[pos]
        if N >= 2 * bar:                                          # the last bar: the window's own hits
            for i in range(a0 + N - bar, a0 + N):
                m = 0
                for n in drm.get(i, ()):
                    lane = LANE_NOTE.index(n) if n in LANE_NOTE else NEAR.get(n)
                    if lane is not None: m |= 1 << lane
                drums[i - a0] = m
    else:
        drums = hint['drums'][:N]
    return {'name': hint['name'], 'bpm': bpm, 'root': root, 'scale': scale, 'len': N, 'kit': hint.get('kit', 5),
            'tracks': [dict(hint['tracks'][0], steps=bass), dict(hint['tracks'][1], steps=lead), dict(hint['tracks'][2], steps=harm)],
            'drums': drums}, dict(window=a0, bpm=bpm, hint=bpm0, drums=hasdrm, notes=sum(1 for x in lead if x and not x['tie']), score=best[0])


def main():
    src, dst = sys.argv[1], sys.argv[2]
    for f in sorted(glob.glob(os.path.join(src, '*', '*.mid'))):
        base = os.path.basename(f)[:-4]
        j = os.path.join(dst, base + '.song.json')
        if not os.path.exists(j): continue
        hint = json.load(open(j))
        hint['classical'] = 'classical' in f
        try:
            song, info = convert(f, hint, base)
        except SystemExit as e:
            print(e, '(kept as it was)')
            continue
        json.dump(song, open(j, 'w'), separators=(',', ':'))
        print(f"{base[:28]:28s} bpm {info['bpm']:3d} (was {info['hint']:3d}) root {song['root']:2d} {song['scale']:5s} lead notes {info['notes']:2d} drums-from-midi {info['drums']}  window@{info['window']}")


main()
