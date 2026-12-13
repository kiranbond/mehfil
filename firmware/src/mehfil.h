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

/* Names (params.c N_SCALE), after SLOOP's. Bilawal, Kalyan, Khamaj, Kafi, Asavari and Bhairavi are MAJ, LYD, MIX,
 * DOR, MIN and PHRY. */
#define MEHFIL_SCALE_NAMES "BHRV", "TODI", "PURV", "MARW", "MALK", "DURG"

/* Pitch-class masks (seq.c SCALE_MASK), bit n = n semitones above Sa. */
#define MEHFIL_SCALE_MASKS \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 8) | (1 << 11),   /* BHRV  Bhairav thaat: S r G m P d N */ \
    (1 << 0) | (1 << 1) | (1 << 3) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 11),   /* TODI  Todi thaat: S r g M P d N */ \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 11),   /* PURV  Purvi thaat: S r G M P d N */ \
    (1 << 0) | (1 << 1) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 9) | (1 << 11),   /* MARW  Marwa thaat: S r G M P D N */ \
    (1 << 0) | (1 << 3) | (1 << 5) | (1 << 8) | (1 << 10),                         /* MALK  raga Malkauns: S g m d n */ \
    (1 << 0) | (1 << 2) | (1 << 5) | (1 << 7) | (1 << 9),                          /* DURG  raga Durga: S R m P D */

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

#endif
