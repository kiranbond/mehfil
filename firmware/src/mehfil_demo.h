/* SPDX-License-Identifier: GPL-3.0-only */
/* Mehfil DEMO (a DRAFT, built and run in the simulator, not yet on an FM-1): ready-made starting points, the same as the
 * browser's Quick start: a drone, a lead phrase in a raga and a tabla theka, loaded into the tracks and started.
 *   MENU > SEQ > SONGS, OCT+ opens it. PRESETS picks one, OCT+ loads it and starts it (HOME closes the menu), OCT- goes back.
 * It replaces tracks 1 to 3 and the drums, like loading a project. While a song plays, OCT+ stops it and starts the next one
 * (demo_pending, started from demo_draw once the transport has stopped). After a song, HOME opens the menu on SONGS (demo_resume).
 * Nothing is stored: the pieces are a few hundred bytes of tables here. Hooks (one line each): ui_menu.c MI_DEMO, draw_menu,
 * mi_set, menu_input. Track 1 = drone, track 2 = lead phrase, track 3 = the same raga and Sa (free for you), drums = tabla. */
#define DEMO_STEPS 32u
#define DEMO_FORMANT 5u               /* engine numbers (the stores keep them): FORMANT, TRIO */
#define DEMO_TRIO 6u
typedef struct { const char *name; uint8_t matras; uint16_t lanes[16]; } demo_theka_t;     /* a bit per drum lane, per matra */
static const demo_theka_t DEMO_THEKA[] = {
    {"TEENTAAL", 16, {0x101, 0x05, 0x05, 0x101, 0x101, 0x05, 0x05, 0x101, 0x101, 0x04, 0x04, 0x10, 0x10, 0x05, 0x05, 0x101}},
    {"KEHERWA", 8, {0x101, 0x01, 0x100, 0x4000, 0x100, 0x02, 0x4001, 0x100}},
    {"DADRA", 6, {0x101, 0x4001, 0x100, 0x101, 0x20, 0x100}},
    {"RUPAK", 7, {0x04, 0x04, 0x100, 0x4001, 0x100, 0x4001, 0x100}},
    {"JHAPTAAL", 10, {0x4001, 0x100, 0x4001, 0x4001, 0x100, 0x4000, 0x100, 0x4001, 0x4001, 0x100}}
};
typedef struct {
    const char *name;
    uint8_t scale;                  /* offset from MEHFIL_SCALE_FIRST: 0 BHRV .. 11 BHRI (mehfil.h MEHFIL_SCALE_NAMES) */
    uint8_t root;                   /* Sa: 0 = C .. 11 = B */
    uint8_t bpm, theka;             /* DEMO_THEKA index */
    uint8_t lead_eng;               /* engine of the lead and the drone (a preset is found by its name) */
    const char *lead, *drone;
    uint8_t drone_eng;
} demo_t;
static const demo_t DEMO[] = {
    {"BHAIRAV", 0, 0, 80, 0, ENGI_PHYS, "SITAR", "TANPURA", ENGI_PHYS},
    {"YAMAN", 7, 2, 100, 1, ENGI_PHYS, "SANTOOR", "TANPURA", ENGI_PHYS},
    {"BHAIRAVI", 11, 0, 90, 2, ENGI_PHYS, "SARANGI", "TANPURA", ENGI_PHYS},
    {"KAFI", 9, 7, 80, 3, DEMO_FORMANT, "BANSURI", "SHRUTI BOX", DEMO_TRIO},
    {"DURGA", 5, 2, 110, 1, ENGI_PHYS, "VEENA", "TANPURA", ENGI_PHYS},
    {"MALKAUNS", 4, 4, 70, 4, DEMO_FORMANT, "SHEHNAI", "SHRUTI BOX", DEMO_TRIO},
};
/* LOOPS: ready-made loops from song files (tools/mehfil_loops.py packs assets/loops/*.song.json into mehfil_loops_data.h): up to 64
 * sixteenth steps on up to three synth tracks and the drums, played as they are. The notes of a step: see the tool. */
typedef struct {
    const char *name;
    uint8_t bpm, root, scale, len, ntr;     /* scale: the index in params.c N_SCALE; ntr synth tracks */
    uint8_t kit;                            /* the drum kit (DRUM_KIT_NAMES index) */
    uint8_t eng[3];
    const char *voice[3];
    const uint8_t *data;
} loop_t;
#include "mehfil_loops_data.h"
#define LOOP_N (sizeof LOOPS_PUBLIC / sizeof LOOPS_PUBLIC[0])
#define DEMO_N (sizeof DEMO / sizeof DEMO[0])
#define SONG_N (DEMO_N + LOOP_N)                /* the list: the starting points above, then the loops */
static uint8_t demo_sel;
static uint8_t demo_resume;     /* a song was loaded from SONGS: HOME opens the menu on SONGS (ui_input.c), so the next song is a knob turn away */
static uint8_t demo_pending;    /* 1 + the song to start once the sequencer has stopped (a load while it plays) */
/* the lead phrase: degree numbers of the raga, 255 = a rest (as LEARN's PHRASE) */
static const uint8_t DEMO_PHRASE[DEMO_STEPS] = {0,1,2,3,4,255,4,3, 2,3,2,1,0,255,255,255, 4,5,4,3,2,255,3,2, 1,2,1,0,255,255,0,255};

UI_SMALL static int32_t demo_find(uint32_t eng, const char *name)       /* a preset by its name, -1 = none */
{
    const engine_t *e = ENGINES[eng % NENGINES];
    uint32_t i;
    for (i = 0; i < e->npresets; i++)
        if (str_eq(e->presets[i].name, name))
            return (int32_t)i;
    return -1;
}
UI_SMALL static void demo_voice(uint32_t k, uint32_t eng, const char *name)
{
    track_t *t = &trk[k];
    int32_t pi = demo_find(eng, name);
    set_engine_of(t, eng);
    apply_preset_to(t, pi < 0 ? 0u : (uint32_t)pi);
    t->engine = t->eng_req;
}
UI_SMALL static void demo_load(uint32_t i)
{
    const demo_t *d = &DEMO[i % DEMO_N];
    const demo_theka_t *th = &DEMO_THEKA[d->theka];
    uint32_t mask = SCALE_MASK[MEHFIL_SCALE_FIRST + d->scale], deg[12], nd = 0, k, len, n;
    static const uint8_t DRONE[4] = {43, 48, 48, 36};              /* Sa Pa Sa' Sa, low */
    int32_t kit = -1;
    for (k = 0; k < 12u; k++)
        if ((mask >> k) & 1u)
            deg[nd++] = k;
    for (k = 0; k < sizeof DRUM_KIT_NAMES / sizeof DRUM_KIT_NAMES[0]; k++)
        if (str_eq(DRUM_KIT_NAMES[k], "TABLA"))
            kit = (int32_t)k;
    panic_req = (1u << NTRK) - 1u;
    fm1_irq_off();                                      /* the audio ISR must not see half a song */
    for (k = 0; k < NTRK; k++)
        steps_clear(&trk[k]);
    song.g[G_BPM] = d->bpm;
    for (k = 0; k < NPART; k++) {
        trk[k].p[P_ROOT] = d->root;
        trk[k].p[P_SCALE] = (int16_t)(MEHFIL_SCALE_FIRST + d->scale);
    }
    fm1_irq_on();
    demo_voice(0, d->drone_eng, d->drone);
    demo_voice(1, d->lead_eng, d->lead);
    fm1_irq_off();
    for (k = 0; k < 4u; k++) {                           /* the drone: four long steps */
        step_t *s = &trk[0].step[k];
        s->note[0] = (uint8_t)(DRONE[k] + d->root), s->n = 1, s->time = ST_NOTE, s->vel = 100;
    }
    trk[0].p[P_SLEN] = 4, trk[0].p[P_SDIV] = 6;
    len = (DEMO_STEPS / th->matras) * th->matras;       /* the phrase, cut to whole turns of the theka */
    for (n = 0; n < len; n++) {
        uint32_t dg = DEMO_PHRASE[n];
        step_t *s = &trk[1].step[n];
        if (dg == 255u)
            continue;                                   /* (a REST step already) */
        s->note[0] = (uint8_t)(60u + d->root + deg[dg % nd] + 12u * (dg / nd)), s->n = 1, s->time = ST_NOTE, s->vel = 100;
    }
    trk[1].p[P_SLEN] = (int16_t)len, trk[1].p[P_SDIV] = 1;
    if (kit >= 0)
        trk[3].p[P_E0] = (int16_t)kit;
    for (n = 0; n < th->matras; n++) {
        TDRUM->dstep[n].on[0] = (uint8_t)th->lanes[n];
        TDRUM->dstep[n].on[1] = (uint8_t)(th->lanes[n] >> 8);
    }
    trk[3].p[P_SLEN] = th->matras, trk[3].p[P_SDIV] = 1;
    song.sel = 1;
    fm1_irq_on();
    sync_reload = 1;
    ui.menu = 0;
    ui.force = 1;
    transport_req = 1;
}
UI_SMALL static void loop_load(const loop_t *l)
{
    uint32_t k, i;
    const uint8_t *p = l->data;
    panic_req = (1u << NTRK) - 1u;
    fm1_irq_off();
    for (k = 0; k < NTRK; k++)
        steps_clear(&trk[k]);
    song.g[G_BPM] = l->bpm;
    for (k = 0; k < NPART; k++) {
        trk[k].p[P_ROOT] = l->root;
        trk[k].p[P_SCALE] = l->scale;
    }
    fm1_irq_on();
    for (k = 0; k < l->ntr; k++)
        demo_voice(k, l->eng[k], l->voice[k]);
    fm1_irq_off();
    for (k = 0; k < l->ntr; k++) {
        for (i = 0; i < l->len; i++) {
            step_t *s = &trk[k].step[i];
            uint32_t h = *p++, n = h & 7u, j;
            if (!h)
                continue;                               /* (a REST step already) */
            s->n = (uint8_t)n, s->time = (h & 8u) ? ST_TIE : ST_NOTE, s->vel = *p++;
            for (j = 0; j < n; j++)
                s->note[j] = *p++;
        }
        trk[k].p[P_SLEN] = l->len, trk[k].p[P_SDIV] = 2;
    }
    trk[3].p[P_E0] = l->kit;
    for (i = 0; i < l->len; i++, p += 2) {
        TDRUM->dstep[i].on[0] = p[0];
        TDRUM->dstep[i].on[1] = p[1];
    }
    trk[3].p[P_SLEN] = l->len, trk[3].p[P_SDIV] = 2;
    song.sel = 1;
    fm1_irq_on();
    sync_reload = 1;
    ui.menu = 0;
    ui.force = 1;
    transport_req = 1;
}
UI_SMALL static void song_load(uint32_t i)
{
    demo_resume = 1;
    if (i < DEMO_N)
        demo_load(i);
    else
        loop_load(&LOOPS_PUBLIC[i - DEMO_N]);
}
UI_SMALL static void song_request(uint32_t i)      /* OCT+: now, or once a running sequencer has stopped */
{
    if (song.playing || transport_req) {
        transport_req = 2;
        demo_pending = (uint8_t)(i + 1u);
        ui_message("NEXT SONG");
    } else {
        song_load(i);
    }
}
UI_SMALL static void demo_open(void)
{
    ui.menu = 4;
    ui.force = 1;
}
UI_SMALL static void demo_input(uint32_t pressed)
{
    int32_t s;
    if ((pressed >> panel.btn[B_OCTDN]) & 1u) {
        ui.menu = 1;                                    /* back to the menu */
        ui.force = 1;
        return;
    }
    if ((pressed >> panel.btn[B_OCTUP]) & 1u)
        song_request(demo_sel);
    else if ((s = panel_enc(EN_PRESET)) != 0) {
        demo_sel = (uint8_t)((demo_sel + (s > 0 ? 1u : (uint32_t)SONG_N - 1u)) % SONG_N);
        ui.force = 1;
    }
    enc_drop();
}
UI_SMALL static void demo_draw(void)
{
    char b[28];
    uint32_t sig = ui.menu * 7u + demo_sel * 131u + settings.palette * 1009u, loop = demo_sel >= DEMO_N;
    if (demo_pending && !song.playing && !transport_req) {   /* the sequencer has stopped: the song asked for starts */
        uint32_t i = (uint32_t)demo_pending - 1u;
        demo_pending = 0;
        song_load(i);
        return;
    }
    const demo_t *d = &DEMO[demo_sel % DEMO_N];
    const loop_t *l = &LOOPS_PUBLIC[(demo_sel - DEMO_N) % LOOP_N];
    if (!ui.force && sig == ui.menu_sig)
        return;
    ui.menu_sig = sig;
    cv_begin(240, H_HEAD, C_BLACK);
    cv_text(4, 1, &FONT_S, loop ? "SONGS: LOOP" : "SONGS", C_HI);
    fmt_int(b, (int32_t)demo_sel + 1);
    str_cpy(b + str_len(b), "/", 2);
    fmt_int(b + str_len(b), (int32_t)SONG_N);
    cv_text(236 - text_w(&FONT_S, b), 1, &FONT_S, b, C_GRAY);
    cv_blit(0, Y_HEAD);
    lcd_fill(0, H_HEAD, 240, 1, C_LINE);
    cv_begin(240, 124, C_BLACK);
    str_cpy(b, loop ? l->name : d->name, sizeof b);
    cv_text(4, 8, text_w(&FONT_L, b) > 228 ? &FONT_S : &FONT_L, b, C_WHITE);
    str_cpy(b, loop ? "" : DEMO_THEKA[d->theka].name, sizeof b);
    cv_text(4, 56, &FONT_S, b, C_HI);
    str_cpy(b, loop ? l->voice[1] : d->lead, sizeof b);
    cv_text(4, 76, &FONT_S, b, C_GRAY);
    fmt_int(b, loop ? l->bpm : d->bpm);
    str_cpy(b + str_len(b), " BPM", 5);
    cv_text(4, 96, &FONT_S, b, C_GRAY);
    cv_blit(0, H_HEAD + 1);
    cv_begin(240, 95, C_BLACK);
    cv_text(4, 8, &FONT_S, "PRESETS: PICK", C_DIM);
    cv_text(4, 28, &FONT_S, "OCT+: PLAY THIS SONG", C_DIM);
    cv_text(4, 48, &FONT_S, "OCT-: BACK", C_DIM);
    cv_blit(0, H_HEAD + 1 + 124u);
}
