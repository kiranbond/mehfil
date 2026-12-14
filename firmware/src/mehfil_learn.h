/* SPDX-License-Identifier: GPL-3.0-only */
/* Mehfil LEARN (a DRAFT: built and run in the simulator, not yet on an FM-1): the keys light one at a time and wait for you to
 * press them. The lesson is made from the selected track's raga and Sa (its SCALE and ROOT), so it needs no storage:
 *   0 UP DOWN   the raga up from Sa to the next Sa and back down
 *   1 PHRASE    a short practice phrase on the raga's degrees
 *   2 TRACK     the notes of the selected track's own pattern, in order (a song brought in with the editor's Import MIDI, or
 *               one you recorded): learn the part you are going to play along with
 * MENU > SEQ > LEARN, OCT+ opens it (the menu's state 3). Then: PRESETS picks the lesson, any key restarts it when it ends,
 * OCT- goes back to the menu, HOME closes the menu. The key to press is lit on the keyboard; the screen shows its swara name.
 * Hooks (one line each): ui_menu.c MI_LEARN, draw_menu, menu_input; ui_input.c keys_lit, ui_input. */
#define LEARN_MAX 128u
/* LESSONS FROM A USER SLOT. A sample slot that the editor already accepts (tools/mehfil_lessons.py makes one): FSMP header, version 1,
 * one zone on key 127 (nothing plays it), and as its "audio" a lesson file:  "LRN1", count u8, then per lesson
 * name[8], sa u8 (0..11 the pitch class of Sa, 255 = the selected track's), n u8, n notes (MIDI, 0 = rest, skipped). The lessons of
 * every such slot follow the built-in three in the PRESETS order. */
#define LEARN_NBUILTIN 9u         /* 0..2 above, 3..8 the alankars (LEARN_ALK) */
#define LEARN_MAXUSER 96u
static const uint8_t *learn_ul[LEARN_MAXUSER];    /* a user lesson: the pointer to its name[8] */
static uint8_t learn_nul;
UI_SMALL static void learn_scan(void)               /* find the lessons in the slots (at open: the editor may have loaded since) */
{
    uint32_t k;
    learn_nul = 0;
    for (k = 0; k < SMP_USER_SLOTS; k++) {
        const smp_user_hdr_t *h = (const smp_user_hdr_t *)smp_user_xip(k);
        const uint8_t *d = smp_user_xip(k) + SMP_USER_DATA, *p;
        uint32_t cnt, i;
        if (h->magic != SMP_USER_MAGIC || h->version != 1u || h->nz != 1u || h->zone[0].lo != 127u || h->data_len < 5u ||
            h->data_len > SMP_USER_SIZE - SMP_USER_DATA || d[0] != 'L' || d[1] != 'R' || d[2] != 'N' || d[3] != '1')
            continue;
        cnt = d[4];
        p = d + 5;
        for (i = 0; i < cnt && learn_nul < LEARN_MAXUSER; i++) {
            uint32_t n;
            if ((uint32_t)(p - d) + 10u > h->data_len)
                break;
            n = p[9];
            if ((uint32_t)(p - d) + 10u + n > h->data_len)
                break;                              /* cut short: the lessons before it still count */
            learn_ul[learn_nul++] = p;
            p += 10u + n;
        }
    }
}
static struct {
    uint8_t lesson;                /* 0 UP DOWN, 1 PHRASE, 2 TRACK, then the user lessons */
    uint8_t n, pos;                /* notes in the lesson, the one waiting */
    uint8_t key[LEARN_MAX];        /* key ids 0..26 (0 = F3), 0xFF = a rest (skipped) */
    uint8_t sw[LEARN_MAX];         /* semitones above Sa, for the swara name */
    uint16_t hit, miss;
    uint8_t done;
} learn;
static const char *const LEARN_LESSON[LEARN_NBUILTIN] = {"UP DOWN", "PHRASE", "TRACK", "SRG RGM", "SRS RGR", "SGRM", "SRGM", "SSRR", "SGRG"};
/* Alankars, the classic sargam drills: a short group of scale degrees (0 = Sa) played from each degree up the raga, then the
 * mirror image down from the top Sa. n = notes in the group. Built from the raga, so they follow the raga and Sa you set. */
static const struct { uint8_t n, d[4]; } LEARN_ALK[LEARN_NBUILTIN - 3u] = {
    {3, {0, 1, 2}}, {3, {0, 1, 0}}, {4, {0, 2, 1, 3}}, {4, {0, 1, 2, 3}}, {4, {0, 0, 1, 1}}, {4, {0, 2, 1, 2}}};
static const char LEARN_SWARA[12][3] = {"SA", "RE", "RE", "GA", "GA", "MA", "MA", "PA", "DH", "DH", "NI", "NI"};
static const uint8_t LEARN_PHRASE[32] = {0,1,2,3,4,255,4,3, 2,3,2,1,0,255,255,255, 4,5,4,3,2,255,3,2, 1,2,1,0,255,255,0,255};   /* degree numbers, 255 = rest */

UI_SMALL static void enc_drop(void);               /* ui_menu.c */
UI_SMALL static void learn_build(void)
{
    const track_t *t = TSEL;
    uint32_t mask = scale_mask(t), root = (uint32_t)t->p[P_ROOT] % 12u, deg[12], nd = 0, i, base;
    for (i = 0; i < 12u; i++)
        if ((mask >> i) & 1u)
            deg[nd++] = i;
    if (!nd)
        deg[nd++] = 0;
    base = 7u + root;                               /* key of Sa: middle C is key 7; a high Sa takes the octave below */
    if (base + 12u > 26u)
        base -= 12u;
    learn.n = 0;
    if (learn.lesson >= LEARN_NBUILTIN && learn.lesson - LEARN_NBUILTIN < learn_nul) {   /* a lesson from a slot */
        const uint8_t *e = learn_ul[learn.lesson - LEARN_NBUILTIN];
        uint32_t un = e[9], sa = e[8] == 255u ? root : e[8] % 12u;
        for (i = 0; i < un && learn.n < LEARN_MAX; i++) {
            int32_t note = e[10u + i], k;
            if (!note)
                continue;
            k = note - 53;
            while (k < 0)
                k += 12;
            while (k > 26)
                k -= 12;
            learn.sw[learn.n] = (uint8_t)(((note - (int32_t)sa) % 12 + 12) % 12), learn.key[learn.n++] = (uint8_t)k;
        }
    } else if (learn.lesson == 2u && !is_drum(t)) {          /* the track's notes: the first note of each step that plays */
        uint32_t len = trk_len(t);
        for (i = 0; i < len && i < NSTEP && learn.n < LEARN_MAX; i++) {
            const step_t *st = &t->step[i];
            int32_t note, k;
            if (st->time != ST_NOTE || !st->n)
                continue;
            note = st->note[0];
            k = note - 53;                          /* key 0 is F3 (53): into the keyboard's range by octaves */
            while (k < 0)
                k += 12;
            while (k > 26)
                k -= 12;
            learn.sw[learn.n] = (uint8_t)(((note - (int32_t)root) % 12 + 12) % 12), learn.key[learn.n++] = (uint8_t)k;
        }
    } else if (learn.lesson >= 3u) {                          /* an alankar */
        uint32_t g = LEARN_ALK[learn.lesson - 3u].n, st, j, top = 0;
        const uint8_t *gd = LEARN_ALK[learn.lesson - 3u].d;
        for (j = 0; j < g; j++)
            if (gd[j] > top)
                top = gd[j];
        for (st = 0; st + top <= nd; st++)                  /* up: the group from each degree, the top Sa (degree nd) included */
            for (j = 0; j < g && learn.n < LEARN_MAX; j++) {
                uint32_t d = st + gd[j], semi = deg[d % nd] + 12u * (d / nd);
                learn.sw[learn.n] = (uint8_t)(semi % 12u), learn.key[learn.n++] = (uint8_t)(base + semi);
            }
        for (st = nd; st >= top; st--) {                    /* down: the same group mirrored, from the top Sa */
            for (j = 0; j < g && learn.n < LEARN_MAX; j++) {
                uint32_t d = st - gd[j], semi = deg[d % nd] + 12u * (d / nd);
                learn.sw[learn.n] = (uint8_t)(semi % 12u), learn.key[learn.n++] = (uint8_t)(base + semi);
            }
            if (!st)
                break;
        }
    } else if (learn.lesson == 0u || learn.lesson == 2u) {
        for (i = 0; i < nd; i++)
            learn.sw[learn.n] = (uint8_t)deg[i], learn.key[learn.n++] = (uint8_t)(base + deg[i]);
        learn.sw[learn.n] = 0, learn.key[learn.n++] = (uint8_t)(base + 12u);
        for (i = nd; i-- > 1;)
            learn.sw[learn.n] = (uint8_t)deg[i], learn.key[learn.n++] = (uint8_t)(base + deg[i]);
        learn.sw[learn.n] = 0, learn.key[learn.n++] = (uint8_t)base;
    } else {
        for (i = 0; i < 32u && learn.n < LEARN_MAX; i++) {
            uint32_t d = LEARN_PHRASE[i], semi;
            if (d == 255u)
                continue;                           /* rests are skipped: this is wait-for-me */
            semi = deg[d % nd] + 12u * (d / nd);
            if (base + semi <= 26u)
                learn.sw[learn.n] = (uint8_t)(semi % 12u), learn.key[learn.n++] = (uint8_t)(base + semi);
        }
    }
    if (!learn.n && learn.lesson) {                 /* a track with no notes: the raga's scale */
        learn.lesson = 0;
        learn_build();
        return;
    }
    learn.pos = 0;
    learn.hit = learn.miss = 0;
    learn.done = 0;
    ui.force = 1;
}
UI_SMALL static void learn_open(void)
{
    ui.menu = 3;
    learn_scan();
    if (learn.lesson >= LEARN_NBUILTIN + learn_nul)
        learn.lesson = 0;
    learn_build();
}
UI_SMALL static uint32_t learn_lit(void)           /* the key to press (keys_lit) */
{
    return learn.done || learn.pos >= learn.n ? 0u : 1u << learn.key[learn.pos];
}
UI_SMALL static void learn_notes(uint32_t pressed)   /* keys just pressed (ui_input) */
{
    uint32_t k;
    if (learn.done) {
        if (pressed)
            learn_build();                          /* any key: again */
        return;
    }
    for (k = 0; k < 27u; k++) {
        if (!((pressed >> k) & 1u))
            continue;
        if (k == learn.key[learn.pos]) {
            learn.hit++;
            if (++learn.pos >= learn.n)
                learn.done = 1;
        } else {
            learn.miss++;
        }
        ui.force = 1;
    }
}
UI_SMALL static void learn_input(uint32_t pressed)   /* the buttons and knobs while it is open (menu_input) */
{
    int32_t s;
    if ((pressed >> panel.btn[B_OCTDN]) & 1u) {
        ui.menu = 1;                                /* back to the menu */
        ui.force = 1;
        return;
    }
    if ((s = panel_enc(EN_PRESET)) != 0) {
        uint32_t nl = LEARN_NBUILTIN + learn_nul;
        learn.lesson = (uint8_t)((learn.lesson + (s > 0 ? 1u : nl - 1u)) % nl);   /* the next / the one before, round */
        learn_build();
    }
    enc_drop();
}
UI_SMALL static void learn_draw(void)
{
    char b[28];
    uint32_t sig = ui.menu * 7u + learn.pos * 131u + learn.hit * 1009u + learn.miss * 7919u + learn.lesson * 104729u + learn.done * 1299709u + settings.palette * 15485863u;
    if (!ui.force && sig == ui.menu_sig)
        return;
    ui.menu_sig = sig;
    cv_begin(240, H_HEAD, C_BLACK);
    cv_text(4, 1, &FONT_S, "LEARN", C_HI);
    if (learn.lesson < LEARN_NBUILTIN) {
        str_cpy(b, LEARN_LESSON[learn.lesson], sizeof b);
    } else {                                        /* a user lesson: its name (8 letters) */
        const uint8_t *e = learn_ul[(learn.lesson - LEARN_NBUILTIN) % LEARN_MAXUSER];
        uint32_t q;
        for (q = 0; q < 8u && e[q] >= 32u && e[q] < 127u; q++)
            b[q] = (char)e[q];
        b[q] = 0;
    }
    str_cpy(b + str_len(b), " ", 2);
    fmt_int(b + str_len(b), (int32_t)learn.lesson + 1);   /* the lesson's number: UP DOWN 1/3 */
    str_cpy(b + str_len(b), "/", 2);
    fmt_int(b + str_len(b), (int32_t)(LEARN_NBUILTIN + learn_nul));
    cv_text(236 - text_w(&FONT_S, b), 1, &FONT_S, b, C_GRAY);
    cv_blit(0, Y_HEAD);
    lcd_fill(0, H_HEAD, 240, 1, C_LINE);
    cv_begin(240, 124, C_BLACK);
    if (learn.done) {
        char t[20];
        cv_text(4, 8, &FONT_L, "DONE", C_WHITE);
        fmt_int(t, learn.hit);
        str_cpy(t + str_len(t), " RIGHT", 7);
        cv_text(4, 52, &FONT_S, t, C_HI);
        fmt_int(t, learn.miss);
        str_cpy(t + str_len(t), " WRONG", 7);
        cv_text(4, 72, &FONT_S, t, C_AMB);
        cv_text(4, 100, &FONT_S, "ANY KEY: AGAIN", C_DIM);
    } else {
        uint32_t sw = learn.sw[learn.pos], i;
        char t[5];
        t[0] = LEARN_SWARA[sw][0];                  /* SA RE GA MA PA DH NI; komal (re, ga, dha, ni lowered) RE-, tivra Ma MA+ */
        t[1] = LEARN_SWARA[sw][1];
        t[2] = (char)(((0x50Au >> sw) & 1u) ? '-' : sw == 6u ? '+' : 0);   /* 0x50A: semitones 1 3 8 10 */
        t[3] = 0;
        cv_text(4, 6, &FONT_S, "PRESS", C_GRAY);
        cv_text(4, 24, &FONT_L, t, C_WHITE);
        for (i = 0; i < learn.n && i < 32u; i++)    /* the lesson as dots: done, next, to come */
            cv_rect(4 + (int32_t)(i % 20u) * 11, 86 + (int32_t)(i / 20u) * 10, 8, 6, i < learn.pos ? C_HI : i == learn.pos ? C_WHITE : C_DIM);
    }
    cv_blit(0, H_HEAD + 1);
    cv_begin(240, 95, C_BLACK);
    cv_text(4, 8, &FONT_S, "PRESETS: LESSON", C_DIM);
    cv_text(4, 28, &FONT_S, "OCT-: BACK", C_DIM);
    fmt_int(b, learn.hit);
    str_cpy(b + str_len(b), " / ", 4);
    fmt_int(b + str_len(b), learn.miss);
    cv_text(236 - text_w(&FONT_S, b), 8, &FONT_S, b, C_GRAY);
    cv_blit(0, H_HEAD + 1 + 124u);
}
