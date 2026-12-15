/* SPDX-License-Identifier: GPL-3.0-only */
/* Mehfil's browser simulator of the FM-1: the firmware's own UI (screen, 27 keys, 7 knobs, 14 buttons, lights) and
 * sound engine, built for the browser. It follows the native UI test (tests/ui_pages_test.c): the panel, flash and
 * storage are replaced by RAM and by what the page sends (sim_btn, sim_key, sim_enc). Nothing is saved. */
#include <stdint.h>
#include <string.h>
#define memset felucca_memset
#define memcpy felucca_memcpy
#define memcmp felucca_memcmp
#include "../src/libc.c"
#undef memset
#undef memcpy
#undef memcmp
#include "felucca_tables.h"
static uint8_t user_flash[4][0x14000];
#define SMP_USER_XIP(k) (user_flash[(k) & 3u])
static struct { volatile uint32_t notes, buttons; } fm1_in;
static volatile uint32_t fm1_remote_btn;
static void fm1_irq_off(void) {}
static void fm1_irq_on(void) {}
#define FELUCCA_ARRANGER 1
#include "../src/core.h"
#include "../src/engines.c"
#include "../src/drums.c"
#include "../src/params.c"
#include "../src/voice.c"
#include "../src/slicer.c"
#include "../src/cpu1.h"
static int cpu1_run(cpu1_job_t fn, uint32_t arg) { (void)fn; (void)arg; return 0; }
static int cpu1_wait(void) { return 0; }
static int cpu1_on(void) { return 0; }
static uint32_t cpu1_ticks(void) { return 0; }
#include "../src/fx.c"
static void fm1_delay_ms(uint32_t ms) { (void)ms; }
#include "../src/usb.c"
#include "../src/midi_uart.c"
#include "../src/arranger.c"
#include "../src/seq.c"
/* the key matrix as the FM-1 has it (hal/fm1_input.h): ui_input.c finds each light's place from it */
#define FM1_NCOL 11u
static const int8_t FM1_KEYMAP[6][FM1_NCOL] = {
    {-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1},
    { 5, 11,  4, 10,  3,  9,  2,  8, -1, -1, -1},
    {34, 35, 36, 37, 38, 40, 39, 13,  7,  6, 12},
    {23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33},
    { 0,  1, 15, 14, 17, 16, 19, 18, 20, 21, 22},
    {-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1},
};
static uint16_t screen[240*240];
static void lcd_sync(void) {}
static void lcd_blit(uint32_t x, uint32_t y, uint32_t w, uint32_t h, const uint16_t *p)
{ uint32_t i,j; for(j=0;j<h;j++) for(i=0;i<w;i++) screen[(y+j)*240+x+i]=p[j*w+i]; }
#include "../src/gfx.c"
static void lcd_fill(uint32_t x,uint32_t y,uint32_t w,uint32_t h,uint16_t c)
{ uint32_t i,j; for(j=0;j<h;j++)for(i=0;i<w;i++)screen[(y+j)*240+x+i]=swap16(c); }
static int32_t encs[7];
static uint32_t fm1_ticks(void) { return fm1_ms * 1000u * 24u; }
#define FM1_TICKS_PER_US 24u
static int32_t enc_late[7];                         /* a detent the timer ISR counts just after a read (as on the FM-1, where the
                                                     * scan runs while a UI pass does): it lands in the same pass */
static int32_t fm1_enc_take(uint32_t e) { int32_t s = encs[e]; encs[e] = enc_late[e]; enc_late[e] = 0; return s; }
static uint8_t fm1_led[16], fm1_led_dim[16], fm1_led_bg[16];
static volatile uint16_t fm1_led_bg_ns;


static uint8_t led_force[48];
static void fm1_led_key(uint32_t id, int on) { if (id < 48u) led_force[id] = (uint8_t)on; }
static uint32_t edges_btn, notes_seen;
static uint32_t fm1_input_edges(int x) { uint32_t e = edges_btn; (void)x; edges_btn = 0; return e; }
static uint32_t fm1_input_note_edges(void) { uint32_t e = fm1_in.notes & ~notes_seen; notes_seen = fm1_in.notes; return e; }
static uint32_t wdt_tick_ms;                       /* (stress_test: 1, the blocking PANEL setup's clock runs out) */
static void fm1_wdt_feed(void) { fm1_ms += wdt_tick_ms; }
static int32_t fm1_adc_read(int c) { (void)c; return -1; }
static struct { uint32_t magic, stage, page, home, ui_frames; } felucca_dbg;
#define FELUCCA_ICONS 1
#define SCOPE_N 512u
static int16_t scope_buf[SCOPE_N], scope_bufr[SCOPE_N];
static uint32_t scope_w;
#include "../src/panel.c"
#include "../src/ui.c"
static uint32_t saves, loads, erases;
static int project_used(uint32_t i) { return i < 2; }
static void project_save(uint32_t i) { (void)i; saves++; ui_message("SAVED"); }
static void project_load(uint32_t i) { (void)i; loads++; }
static void project_erase(uint32_t i) { (void)i; erases++; ui_message("ERASED"); }
static void arrangement_save(void) {}
static uint32_t arrangement_ready(void) { return 3; }
static void arrangement_apply(uint32_t s) { (void)s; }
static uint32_t section_bars(uint32_t s) { return s == 1u ? 2u : 1u; }   /* (B: two bars) */
static void song_backup(void) {}
static void song_restore(void) {}
static uint32_t sec_stores, sec_loads;
static void section_store(uint32_t s) { sec_stores++; live_sec = (int8_t)s; }
static void section_load(uint32_t s) { sec_loads++; live_sec = (int8_t)s; }
static int up_used(uint32_t k) { return k < 2; }
static int up_load(uint32_t k) { (void)k; return 0; }
static int up_load_to(track_t *t, uint32_t k) { (void)t; (void)k; return 0; }
static int up_arp_of(uint32_t k, int16_t *a) { (void)k; (void)a; return 1; }
static uint32_t up_count(void) { return 2; }
static uint32_t up_nth(uint32_t n) { return n; }
static uint32_t up_rank(uint32_t s) { return s; }
static void up_name(uint32_t k, char *b) { str_cpy(b, k ? "MY PAD" : "MY LEAD", 13); }
static void up_slot_label(char *b, uint32_t k) { fmt_int(b, (int32_t)k + 1); }
static void up_ui(uint32_t op, uint32_t k) { (void)op; (void)k; }
static void settings_save(void) {}
#include "../src/ui_song.c"
#include "../src/ui_studio.c"
#include "../src/icons.c"
#include "../src/ui_draw.c"
#include "../src/ui_vis.c"
#include "../src/ui_layers.c"
#include "../src/ui_menu.c"
#include "../src/ui_input.c"
#include "../src/splash.c"
/* (2.7) the theme's CRC: storage.c's st_crc32 (its flash hooks unused here) */
static int st_read(uint32_t off, void *dst, uint32_t n) { (void)off, (void)dst, (void)n; return -1; }
static int st_erase(uint32_t off) { (void)off; return -1; }
static int st_prog(uint32_t off, const void *src, uint32_t n) { (void)off, (void)src, (void)n; return -1; }
#include "../src/storage.c"
/* (2.7) the editor's LIVE page (firmware/src/editor_live.c): its reply captured here */
static uint8_t lv_out[96];
static uint32_t lv_n;
static void ed_b(uint32_t v) { if (lv_n < sizeof lv_out) lv_out[lv_n++] = (uint8_t)(v & 0x7Fu); }
static void ed_v(int32_t v) { uint32_t u = (uint32_t)(clamp(v, -8192, 8191) + 8192); ed_b(u); ed_b(u >> 7); }
#include "../src/editor_live.c"
static void host_tracks_init(void)
{
    uint32_t i, k;
    for (i = 0; i < G_COUNT; i++) song.g[i] = GP[i].def;
    for (k = 0; k < NTRK; k++) {
        for (i = 0; i < P_E0; i++) trk[k].p[i] = TP[i].def;
        steps_clear(&trk[k]);
    }
    song.master_q12 = 4096;
}
static int32_t sim_block[CTL * 2];
static float sim_out[CTL * 2];
static uint32_t sim_ms_frac;
void sim_init(void)
{
    uint32_t i;
    memset(user_flash, 0xFF, sizeof user_flash);
    panel = PANEL_DEFAULT;
    layers_init();
    settings.palette = 4;
    palette_set(4);
    host_tracks_init();
    dsu_defaults();
    fm6_init();
    for (i = 0; i < NPART; i++) { set_engine_of(&trk[i], TRK_DEF[i][0]); apply_preset_to(&trk[i], TRK_DEF[i][1]); trk[i].engine = trk[i].eng_req; }
    TDRUM->p[P_E0] = DRUM_DEFAULT_KIT;
    ui.force = 1;
    go_home();
}
/* one block of sound (CTL frames, stereo floats); the clock the UI reads advances with it */
float *sim_audio(void)
{
    uint32_t i;
    fm6_poll();
    mix_block(sim_block, CTL);
    for (i = 0; i < CTL * 2; i++) sim_out[i] = clamp(sim_block[i], -32768, 32767) / 32768.0f;
    for (i = 1; i < CTL; i += 2u) {
        scope_bufr[scope_w & (SCOPE_N - 1u)] = vis_tap[2u * i + 1u];
        scope_buf[scope_w++ & (SCOPE_N - 1u)] = vis_tap[2u * i];
    }
    sim_ms_frac += CTL * 1000u;
    fm1_ms += sim_ms_frac / FS;
    sim_ms_frac %= FS;
    return sim_out;
}
/* one UI frame: input, lights, draw (the screen is then in sim_screen) */
void sim_ui(void) { ui_input(); ui_leds(); ui_draw(); }
uint16_t *sim_screen(void) { return screen; }
uint32_t sim_frames(void) { return CTL; }
uint32_t sim_rate(void) { return FS; }
/* inputs: a button by its label (B_*, panel.c), a note key 0..26, a knob (EN_*) turned n detents */
void sim_btn(uint32_t b, uint32_t down)
{
    uint32_t bit;
    if (b >= NB) return;
    bit = 1u << panel.btn[b];
    if (down) { edges_btn |= bit; fm1_in.buttons |= bit; } else fm1_in.buttons &= ~bit;
}
void sim_key(uint32_t k, uint32_t down)
{
    if (k >= 27u) return;
    if (down) fm1_in.notes |= 1u << k; else fm1_in.notes &= ~(1u << k);
}
void sim_enc(uint32_t e, int32_t n) { if (e < NE) encs[panel.enc[e]] += n * panel.dir[e]; }
/* the lights: a button label (0..13) or 14 + key: bit 0 lit, bit 1 guide (dim), bit 2 backlight */
uint32_t sim_led(uint32_t id)
{
    uint32_t pos;
    if (id < NB) id = panel.btn[id];   /* else: keys, 14 + k (NB == 14) */
    if (id >= 41u) return 0;
    pos = led_pos[id];
    if (pos == 0xFFu) return 0;
    return ((fm1_led[pos >> 3] >> (pos & 7u)) & 1u) | (((fm1_led_dim[pos >> 3] >> (pos & 7u)) & 1u) << 1) |
           (((fm1_led_bg[pos >> 3] >> (pos & 7u)) & 1u) << 2);
}
uint32_t sim_nb(void) { return NB; }
uint32_t sim_playing(void) { return song.playing; }

/* ---- what the page's quick-start panel sets (the same things the editor sets) ---- */
void sim_preset(uint32_t k, uint32_t engine, uint32_t index)   /* a track's engine and preset, as the PRESETS knob does */
{
    track_t *t = &trk[k % NPART];
    set_engine_of(t, engine);
    apply_preset_to(t, index);
    t->engine = t->eng_req;
    ui.force = 1;
}
void sim_param(uint32_t k, uint32_t id, int32_t v) { if (k < NTRK && id < P_COUNT) trk[k].p[id] = (int16_t)v; ui.force = 1; }
void sim_global(uint32_t id, int32_t v) { if (id < G_COUNT) song.g[id] = (int16_t)v; ui.force = 1; }
void sim_select(uint32_t k) { song.sel = (uint8_t)(k % NTRK); ui.force = 1; }
void sim_step(uint32_t k, uint32_t i, int32_t note)           /* a synth step: one note, or a rest (note < 0) */
{
    step_t *s;
    if (k >= NPART || i >= NSTEP) return;
    s = &trk[k].step[i];
    memset(s, 0, sizeof *s);
    if (note < 0) { s->time = ST_REST; return; }
    s->note[0] = (uint8_t)note; s->n = 1; s->time = ST_NOTE; s->vel = 100;
}
void sim_stepn(uint32_t k, uint32_t i, uint32_t notes, uint32_t tie, uint32_t vel)   /* a step of up to 4 notes (one per byte); tie: it holds the note of the step before */
{
    step_t *s;
    uint32_t j;
    if (k >= NPART || i >= NSTEP) return;
    s = &trk[k].step[i];
    memset(s, 0, sizeof *s);
    for (j = 0; j < 4; j++)
        if ((notes >> (8 * j)) & 0x7Fu) s->note[s->n++] = (uint8_t)((notes >> (8 * j)) & 0x7Fu);
    if (!s->n) { s->time = ST_REST; return; }
    s->time = tie ? ST_TIE : ST_NOTE; s->vel = (uint8_t)(vel ? vel : 100);
}
void sim_drum_step(uint32_t i, uint32_t lanes)                /* a drum step: a bit per lane */
{
    if (i >= NSTEP) return;
    memset(&TDRUM->dstep[i], 0, sizeof TDRUM->dstep[i]);
    TDRUM->dstep[i].on[0] = (uint8_t)lanes; TDRUM->dstep[i].on[1] = (uint8_t)(lanes >> 8);
}
void sim_clear(void)                                          /* every pattern empty */
{
    uint32_t k;
    for (k = 0; k < NTRK; k++) steps_clear(&trk[k]);
    ui.force = 1;
}
void sim_play(uint32_t on) { transport_req = on ? 1 : 2; }
/* a user slot's flash image (a test or the page writes what the editor would: header at +0, data at +512), then scans it as the editor's end does */
uint8_t *sim_slot(uint32_t k) { return user_flash[k & 3u]; }
/* SONGS (mehfil_demo.h): open its screen on song i, or open it and load that song (as OCT+ does, stopping a song that plays) */
uint32_t sim_song_count(void) { return (uint32_t)SONG_N; }
void sim_song_open(uint32_t i) { demo_sel = (uint8_t)(i % SONG_N); demo_open(); }
void sim_song_play(uint32_t i) { demo_sel = (uint8_t)(i % SONG_N); demo_open(); song_request(demo_sel); }
uint32_t sim_slot_scan(uint32_t k) { smp_user_scan(k & 3u); return usr_nz[k & 3u]; }
