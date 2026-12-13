/* SPDX-License-Identifier: GPL-3.0-only */
/* Mehfil: everything Indian that is added to SLOOP lives here, so the SLOOP files stay close to upstream. The
 * hooks in SLOOP's own files are one line each:
 *   params.c  N_SCALE      ... MEHFIL_SCALE_NAMES
 *   seq.c     SCALE_MASK   ... MEHFIL_SCALE_MASKS
 *   voice.c   voice_start  pitch16 = note * 16 + mehfil_pitch_off16(t, note)   (two places)
 * Include this after core.h (it needs track_t and P_SCALE / P_ROOT). */
#ifndef MEHFIL_H
#define MEHFIL_H

/* The scales from this index on are Indian and sound in just intonation (shruti) around Sa = the track's ROOT.
 * It is the number of SLOOP's own scales: update it when upstream adds one. */
#define MEHFIL_SCALE_FIRST 16

/* Names (params.c N_SCALE), after SLOOP's. Bilawal, Kalyan, Khamaj, Kafi, Asavari and Bhairavi repeat MAJ, LYD, MIX,
 * DOR, MIN and PHRY, so that all ten thaats are here and sound in just tuning (the Western names stay equal). */
#define MEHFIL_SCALE_NAMES "BHRV", "TODI", "PURV", "MARW", "MALK", "DURG", "BILV", "KALY", "KHAM", "KAFI", "ASAV", "BHRI"

/* Pitch-class masks (seq.c SCALE_MASK), bit n = n semitones above Sa. */
#define MEHFIL_SCALE_MASKS \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 8) | (1 << 11),   /* BHRV  Bhairav thaat: S r G m P d N */ \
    (1 << 0) | (1 << 1) | (1 << 3) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 11),   /* TODI  Todi thaat: S r g M P d N */ \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 11),   /* PURV  Purvi thaat: S r G M P d N */ \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 9) | (1 << 11),   /* MARW  Marwa thaat: S r G M P D N */ \
    (1 << 0) | (1 << 3) | (1 << 5) | (1 << 8) | (1 << 10),                         /* MALK  raga Malkauns: S g m d n */ \
    (1 << 0) | (1 << 2) | (1 << 5) | (1 << 7) | (1 << 9),                          /* DURG  raga Durga: S R m P D */ \
    (1 << 0) | (1 << 2) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 9) | (1 << 11),   /* BILV  Bilawal thaat: S R G m P D N */ \
    (1 << 0) | (1 << 2) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 9) | (1 << 11),   /* KALY  Kalyan thaat: S R G M P D N */ \
    (1 << 0) | (1 << 2) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 9) | (1 << 10),   /* KHAM  Khamaj thaat: S R G m P D n */ \
    (1 << 0) | (1 << 2) | (1 << 3) | (1 << 5) | (1 << 7) | (1 << 9) | (1 << 10),   /* KAFI  Kafi thaat: S R g m P D n */ \
    (1 << 0) | (1 << 2) | (1 << 3) | (1 << 5) | (1 << 7) | (1 << 8) | (1 << 10),   /* ASAV  Asavari thaat: S R g m P d n */ \
    (1 << 0) | (1 << 1) | (1 << 3) | (1 << 5) | (1 << 7) | (1 << 8) | (1 << 10),   /* BHRI  Bhairavi thaat: S r g m P d n */

/* Just intonation around Sa: the offset from equal temperament, in 1/16 semitone (6.25 cents), for each degree
 * S r R g G m M P d D n N (16/15 9/8 6/5 5/4 4/3 45/32 3/2 8/5 5/3 16/9 15/8). Within 3 cents of the ratios. */
static int32_t mehfil_pitch_off16(const track_t *t, int32_t note)
{
    static const int8_t OFF[12] = {0, 2, 1, 3, -2, 0, -2, 0, 2, -2, -1, -2};
    int32_t deg;
    if (t->p[P_SCALE] < MEHFIL_SCALE_FIRST)
        return 0;
    deg = (note - t->p[P_ROOT]) % 12;
    if (deg < 0)
        deg += 12;
    return OFF[deg];
}

/* ---- voices -------------------------------------------------------------------------------------------------
 * Presets appended to the end of an engine's table (the stored numbers of the old ones stay), and their entries in
 * the PRESETS list (ui.c BANK). Meend (the slide between notes) is a mono legato voice with GLIDE: play two keys
 * together, or a SLIDE step. Hooks: eng_phys.c, eng_trio.c, eng_formant.c (PRESETS tables), ui.c (BANK). */
#define MEHFIL_PHYS_PRESETS \
    /* STRNG: {MODEL, STRC, BRIT, DAMP, POS, ACC, BOW, EXC}; BOW sustains the string like a bow */ \
    {"SARANGI", {PM_STRING, 44, 90, 94, 30, 90, 127, 0}, {40, 70, 120, 60}, 0, 1, FX(0, 10, 10, 40), \
     XP(P_GLIDE + 1, 30, P_LD_PIT + 1, 3, P_LRATE + 1, 60, P_LFADE + 1, 50)}, \
    {"SANTOOR", {PM_STRING, 6, 118, 96, 12, 110, 0, 14}, {0, 100, 0, 70}, 0, 0, FX(0, 30, 10, 45)}, \
    /* SYMP: {MODEL, CHRD, BRIT, DAMP, SYMP, ACC, BUZZ, EXC}; CHRD 127: sympathetic strings on Sa and Pa (ROOT) */ \
    {"VEENA", {PM_SYMP, 127, 70, 105, 30, 100, 40, 0}, {0, 100, 127, 100}, 0, 0, FX(0, 10, 10, 50)}, \
    {"SITAR MEND", {PM_SYMP, 127, 80, 88, 64, 100, 92, 0}, {0, 100, 127, 90}, 0, 1, FX(0, 10, 20, 50), \
     XP(P_GLIDE + 1, 28)},
#define MEHFIL_FORMANT_PRESETS \
    /* VOICE: {VOWL, VOWL2, TALK, SHIFT, BUZZ, BRTH, Q, RAND}: bansuri = a breathy "oo" with a slow vibrato */ \
    {"BANSURI", {110, 0, 0, 0, 25, 40, 55, 0}, {48, 70, 118, 50}, 0, 1, FX(0, 0, 10, 45), \
     XP(P_GLIDE + 1, 20, P_LD_PIT + 1, 2, P_LRATE + 1, 62, P_LFADE + 1, 55)}, \
    {"SHEHNAI", {74, 0, 24, 24, 127, 6, 95, 0}, {8, 70, 118, 30}, 0, 1, FX(10, 0, 10, 30), \
     XP(P_GLIDE + 1, 25, P_LD_PIT + 1, 2, P_LRATE + 1, 75, P_LFADE + 1, 40)},
#define MEHFIL_TRIO_PRESETS \
    /* TRIO: {WAVE, INT2, INT3, DTN, MODE, CUT, RES, PW}: harmonium = reeds at 8' and 4'; shruti box = Sa, Pa, Sa' */ \
    {"HARMONIUM", {0, 12, 12, 5, 0, 78, 10, 40}, {70, 70, 120, 22}, 0, 0, FX(0, 10, 0, 28)}, \
    {"SHRUTI BOX", {1, 7, 12, 3, 0, 62, 5, 40}, {70, 90, 125, 90}, 0, 0, FX(0, 20, 0, 55)},

/* ui.c BANK: {kind, engine, name} */
#define MEHFIL_BANK \
    {BK_PLUCK, ENGI_PHYS, "SARANGI"}, {BK_PLUCK, ENGI_PHYS, "SANTOOR"}, {BK_PLUCK, ENGI_PHYS, "VEENA"}, \
    {BK_PLUCK, ENGI_PHYS, "SITAR MEND"}, {BK_LEAD, 5, "BANSURI"}, {BK_LEAD, 5, "SHEHNAI"}, \
    {BK_ORGAN, 6, "HARMONIUM"}, {BK_PAD, 6, "SHRUTI BOX"},

/* Level trim of the new presets, 1/2 dB, as preset_trim.h gives the factory ones (engines.c preset_trim): set so each
 * comes out about as loud as its neighbours (tests/mehfil_voice_probe.mjs prints the RMS). Index = its place in its
 * engine's table: PHYS 26.., FORMANT 7.., TRIO 14.. (tests/mehfil_voice_test.mjs checks the places). */
#define MEHFIL_TRIM_LIST \
    {10, 26, -9}, {10, 27, 10}, {10, 28, 0}, {10, 29, 0}, {5, 7, -5}, {5, 8, -9}, {6, 14, -5}, {6, 15, -3},
static int16_t mehfil_trim(uint32_t e, uint32_t pi)
{
    static const struct { uint8_t e, pi; int8_t trim; } T[] = {MEHFIL_TRIM_LIST};
    uint32_t i;
    for (i = 0; i < sizeof T / sizeof T[0]; i++)
        if (T[i].e == e && T[i].pi == pi)
            return T[i].trim;
    return 0;
}

#endif
