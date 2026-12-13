#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Lessons for the FM-1's LEARN screen, kept in a user slot (USR1..USR4): the keys light up, you press them.
  mehfil_lessons.py ragas OUT.json                      the 12 Indian scales as lessons: up and down, and 3-note alankars
  mehfil_lessons.py midi SONG.mid OUT.json --name NAME --bars 12-16 --channel 6 [--sa 0]    a MIDI line as one lesson
  mehfil_lessons.py build LESSONS.json OUT_PREFIX       writes OUT_PREFIX.hdr / .bin (no device), for the editor or a test
  mehfil_lessons.py load SLOT LESSONS.json [LESSONS2.json ...]   put them in slot 1..4 over USB MIDI (the FM-1 running Mehfil / SLOOP)
JSON: a list of {"name": "BHRV UD" (8 letters), "sa": 0 (pitch class of Sa, 255 = follow the track), "notes": [60, 61, ..., 0 = rest]}.
The slot is an ordinary sample slot the editor already accepts (one zone on key 127, which nothing plays), its "audio" the lesson file:
"LRN1", count, then per lesson name[8], sa, n, n notes. A slot holds about 80 KB: hundreds of lessons. It takes one of the four sample slots.
Loading needs no reflash; the firmware must have LEARN (mehfil_learn.h) once."""
import json, struct, sys, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import sampleio as sio

SCALES = {'BHRV': 2483, 'TODI': 2507, 'PURV': 2515, 'MARW': 2771, 'MALK': 1321, 'DURG': 677, 'BILV': 2741, 'KALY': 2773, 'KHAM': 1717, 'KAFI': 1709, 'ASAV': 1453, 'BHRI': 1451}   # mehfil.h MEHFIL_SCALE_MASKS: bit i = i semitones above Sa

def ragas():
    out = []
    for code, mask in SCALES.items():
        deg = [i for i in range(12) if mask >> i & 1]
        up = [60 + d for d in deg] + [72]
        out.append({'name': code + ' UD', 'sa': 0, 'notes': up + up[-2::-1]})
        n = len(up)
        alk = []                                       # 3-note groups: S R G, R G M, G M P ...
        for i in range(n - 2):
            alk += up[i:i + 3]
        for i in range(n - 3, -1, -1):
            alk += up[i:i + 3][::-1]
        out.append({'name': code + ' ALK', 'sa': 0, 'notes': alk[:120]})
    return out

def midi_lesson(path, name, bars, channel, sa):
    import mido
    m = mido.MidiFile(path); b0, b1 = map(int, bars.split('-')); t0, t1 = b0 * 4 * m.ticks_per_beat, b1 * 4 * m.ticks_per_beat
    t = 0; notes = []
    for x in mido.merge_tracks(m.tracks):
        t += x.time
        if x.type == 'note_on' and x.velocity > 0 and x.channel == channel - 1 and t0 <= t < t1:
            notes.append((t, x.note))
    return {'name': name, 'sa': sa, 'notes': [n for _, n in sorted(notes)][:250]}

def pack(lessons):
    body = bytearray(b'LRN1' + bytes([len(lessons)]))
    for L in lessons:
        nm = ''.join(c for c in L['name'].upper() if ' ' <= c <= '~')[:8].encode().ljust(8, b' ')
        notes = [int(n) & 0x7F for n in L['notes']][:250]
        body += nm + bytes([L.get('sa', 255) & 0xFF, len(notes)]) + bytes(notes)
    if len(body) > sio.SLOT_MAX_DATA:
        raise ValueError(f'{len(body)} B: a slot holds {sio.SLOT_MAX_DATA} B')
    return bytes(body)

def slot(lessons, name='LESSONS'):
    data = pack(lessons)
    n = 2 * len(data)
    zone = struct.pack('<5I2h4B', 0, n, 0, n - 1, 1 << 16, 60 * 16, 0, 0, 127, 127, 0)   # key 127 only: no key plays it
    hdr = struct.pack('<IHBB8sII8x', 0x504D5346, 1, 1, 0, name.upper()[:8].encode().ljust(8, b'\0'), len(data), zlib.crc32(data)) + zone
    return hdr.ljust(sio.SLOT_HDR_LEN, b'\0'), data

def main():
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == 'ragas' and len(a) == 2:
        Path(a[1]).write_text(json.dumps(ragas())); print(f'{a[1]}: {len(ragas())} lessons'); return
    if a[0] == 'midi' and len(a) >= 3:
        o = {k: v for k, v in zip(a[3::2], a[4::2])}
        Path(a[2]).write_text(json.dumps([midi_lesson(a[1], o.get('--name', 'SONG'), o.get('--bars', '0-4'), int(o.get('--channel', 1)), int(o.get('--sa', 255)))])); return
    if a[0] == 'build' and len(a) == 3:
        hdr, data = slot(json.loads(Path(a[1]).read_text()))
        Path(a[2] + '.hdr').write_bytes(hdr); Path(a[2] + '.bin').write_bytes(data); print(f'{a[2]}: {len(data)} B'); return
    if a[0] == 'load' and len(a) >= 3 and a[1] in '1234':
        import fm1_sample_upload as up
        lessons = [L for f in a[2:] for L in json.loads(Path(f).read_text())]
        hdr, data = slot(lessons); k = int(a[1]) - 1; link = up.Link()
        if link.req(11, [k])[1]: sys.exit('begin failed')
        for off in range(0, len(data), 256):
            at = sio.SLOT_DATA_OFF + off
            r = link.req(12, [k, at & 0x7F, (at >> 7) & 0x7F, (at >> 14) & 0x7F] + up.pack7(data[off:off + 256]))
            if r[4]: sys.exit(f'write at {at:#x} failed ({r[4]})')
        r = link.req(13, [k] + up.pack7(hdr), 5)
        print(f'USR{k + 1}: {len(lessons)} lessons,', 'ok' if r[1] == 0 else f'FAILED ({r[1]})'); return
    sys.exit(__doc__)
main()
