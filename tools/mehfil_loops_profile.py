#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Gives each loop in assets/loops its own sound: the lead, bass and third voices and the drum kit (the files came with the same
# PLUCK BASS / SITAR / STEEL GTR and the 808 kit everywhere). Idempotent; the choices are the table below. Needs a firmware
# build for the kit names (build/gen/felucca_drumkits.h) and docs/mehfil-data.json for the voices.
#   python3 tools/mehfil_loops_profile.py assets/loops
import glob, json, os, re, sys
root = os.path.join(os.path.dirname(__file__), '..')
data = json.load(open(os.path.join(root, 'docs/mehfil-data.json')))
hdr = open(os.path.join(root, 'build/gen/felucca_drumkits.h')).read()
KITS = ['ACOUSTIC', 'DEEP', 'TIGHT', 'BRIGHT', 'DUST'] + re.findall(r'"([^"]*)"', re.search(r'#define DS_KIT_NAME_LIST (.*)', hdr).group(1))
VOICE = {n: int(e) for e, v in data['presets'].items() for n in v}
# (the sarangi, shehnai, bansuri, santoor and harmonium voices were dropped: on the device only the sitar and veena sounded good)
SHIFT = {}
# file prefix: (kit, lead, bass track, third track)
PROFILE = {
    '01_kalinga':    ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '02_dhanashree': ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '03_vatapi':     ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '04_raghuvamsa': ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '05_bho':        ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '06_krishna':    ('DHOLAK', 'VEENA',      'TANPURA',    'NYLON GTR'),
    '07_raga_jog':   ('TABLA',  'SITAR',      'TANPURA',    'NYLON GTR'),
    '08_babul':      ('TABLA',  'SITAR MEND', 'TANPURA',    'NYLON GTR'),
    '09_dhun':       ('DHOLAK', 'SITAR MEND', 'TANPURA',    'NYLON GTR'),
    '10_tabla':      ('TABLA',  'SITAR',      'TANPURA',    'NYLON GTR'),
    '01_naatu':      ('DHOLAK', 'SITAR',      'FAT BASS',   'STEEL GTR'),
    '02_chaiyya':    ('DHOLAK', 'SITAR MEND', 'PLUCK BASS', 'NYLON GTR'),
    '03_kala':       ('DHOLAK', 'SITAR',      'FAT BASS',   'MUTED GTR'),
    '04_vaathi':     ('DHOLAK', 'SITAR',      'FAT BASS',   'BANJO'),
    '05_arabic':     ('DEMBOW', 'VEENA',      'FAT BASS',   'MUTED GTR'),
    '06_why':        ('BOOMBAP', 'SITAR',     'PLUCK BASS', 'NYLON GTR'),
    '07_dum':        ('VINTAGE', 'SITAR',     'PLUCK BASS', 'STEEL GTR'),
    '08_dholi':      ('DHOLAK', 'SITAR',      'FAT BASS',   'BANJO'),
    '09_urvasi':     ('80S',    'VEENA',      'PLUCK BASS', 'MUTED GTR'),
    '10_dola':       ('DHOLAK', 'SITAR',      'FAT BASS',   'STEEL GTR'),
}
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.song.json'))):
    b = os.path.basename(f)
    k = [p for p in PROFILE if b.startswith(p)][0]
    kit, lead, bass, third = PROFILE[k]
    d = json.load(open(f))
    # the files list the lead on track 2 and the bass on track 1, as the song format does (tracks: bass, lead, third)
    for t, name in zip(d['tracks'], (bass, lead, third)):
        t['preset'], t['engine'] = name, VOICE[name]
    d['kit'] = KITS.index(kit)
    sh = SHIFT.get(k, 0)
    if sh and not d.get('lead_shift'):                  # (once: the file remembers it)
        for x in d['tracks'][1]['steps']:
            if x:
                x['n'] = [v + sh for v in x['n']]
        d['lead_shift'] = sh
    json.dump(d, open(f, 'w'), separators=(',', ':'))
    print(f'{b[:28]:28s} {kit:8s} lead {lead:10s} bass {bass:10s} third {third}')
