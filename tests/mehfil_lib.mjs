// Shared by the Mehfil tests and demo: the browser audio build, parameter ids from core.h, and the presets of the
// PHYS engine applied to a track as the firmware does (ui.c apply_preset_to): preview_track alone does not load a
// preset's parameters, the editor (or this) sends them.
import fs from 'node:fs';
export async function load(repo) {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(`${repo}/build/preview/sloop-preview.wasm`), {});
  const w = instance.exports, core = fs.readFileSync(`${repo}/firmware/src/core.h`, 'utf8');
  const enumIds = (marker, re) => { const i = core.indexOf(marker), j = core.indexOf('};', i);
    return Object.fromEntries(core.slice(i + marker.length, j).replace(/\/\*[\s\S]*?\*\//g, '').match(re).map((x, n) => [x, n])); };
  const P = enumIds('per-track parameters */', /\bP_[A-Z0-9_]+/g), G = enumIds('global parameters */', /\bG_[A-Z0-9_]+/g);
  return { w, P, G, repo, rate: w.preview_rate(), frames: w.preview_frames() };
}
export const ENG = { PHYS: 10, TRIO: 6, FORMANT: 5 };
const TABLES = { 10: ['eng_phys.c', 'PHYS_PRESETS[] = {', 'MEHFIL_PHYS_PRESETS'], 6: ['eng_trio.c', 'TRIO_PRESETS[] = {', 'MEHFIL_TRIO_PRESETS'], 5: ['eng_formant.c', 'FORMANT_PRESETS[] = {', 'MEHFIL_FORMANT_PRESETS'] };
export const presetsOf = (repo, engine) => presets(repo, ...TABLES[engine]);
// every {"NAME", {e0..e7}, {a,d,s,r}, fenv, mono, FX(..), XP(..)} of a preset table in an engine source file
export function presets(repo, file, table, macro) {
  const src = fs.readFileSync(`${repo}/firmware/src/${file}`, 'utf8'), i = src.indexOf(table), end = src.indexOf('\n};', i);
  let body = src.slice(i, end);
  if (macro) {   // the presets Mehfil appends through a macro in mehfil.h
    const h = fs.readFileSync(`${repo}/firmware/src/mehfil.h`, 'utf8'), a = h.indexOf('#define ' + macro);
    if (a >= 0) { const b = h.indexOf('\n#define', a + 1), blk = h.slice(a, b < 0 ? h.length : b).replace(/\\\n/g, '\n').replace(/^#define \S+/, ''); body += '\n' + blk; }
  }
  body = body.replace(/\/\*[\s\S]*?\*\//g, '');
  const PM = { PM_MODAL: 0, PM_STRING: 1, PM_MEMB: 2, PM_SYMP: 3 }, out = [];
  for (const chunk of body.split(/(?=\n\s*\{")/)) {
    const m = /^\s*\{\s*"([A-Z0-9 +\-]+)"\s*,\s*\{([^}]*)\}\s*,\s*\{([^}]*)\}\s*,\s*(-?\d+)\s*,\s*(\d+)([\s\S]*)$/.exec(chunk);
    if (!m) continue;
    const e = m[2].split(',').map(x => x.trim()).map(x => x in PM ? PM[x] : +x);
    const fx = /FX\((-?\d+),\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\)/.exec(m[6]);
    const xp = [...m[6].matchAll(/P_([A-Z0-9_]+)\s*\+\s*1\s*,\s*(-?\d+)/g)].map(x => ['P_' + x[1], +x[2]]);
    out.push({ name: m[1], e, env: m[3].split(',').map(Number), fenv: +m[4], mono: +m[5], fx: fx ? fx.slice(1).map(Number) : [0, 24, 28, 36], xp });
  }
  return out;
}
// the level trim of a factory preset (preset_trim.h, 1/2 dB), 0 beyond the table
export function trimOf(repo, engine, index) {
  const rows = [...fs.readFileSync(`${repo}/firmware/src/preset_trim.h`, 'utf8').matchAll(/^\s*\{(.*)\},?$/gm)].map(m => m[1].replace(/\/\*.*?\*\//g, '').split(',').map(x => x.trim()).filter(Boolean).map(Number));
  const mh = fs.readFileSync(`${repo}/firmware/src/mehfil.h`, 'utf8'), l = /#define MEHFIL_TRIM_LIST\s*\\?\s*([^\n]*)/.exec(mh)?.[1] ?? '';
  const extra = [...l.matchAll(/\{(\d+),\s*(\d+),\s*(-?\d+)\}/g)].find(m => +m[1] === engine && +m[2] === index);
  return (rows[engine]?.[index] ?? 0) + (extra ? +extra[3] : 0);
}
export function applyPreset(lib, k, pr, trim = 0) {
  const { w, P } = lib;
  pr.e.forEach((v, i) => w.preview_param(k, P.P_E0 + i, v));
  ['P_ATK', 'P_DEC', 'P_SUS', 'P_REL'].forEach((id, i) => w.preview_param(k, P[id], pr.env[i]));
  w.preview_param(k, P.P_ED_FX, trim); w.preview_param(k, P.P_ED_FLT, pr.fenv); w.preview_param(k, P.P_VOICE, pr.mono ? 2 : 0);
  ['P_DIST', 'P_CHOR', 'P_DLY', 'P_REV'].forEach((id, i) => w.preview_param(k, P[id], pr.fx[i]));
  for (const [id, v] of pr.xp) w.preview_param(k, P[id], v);
}
export function useTrack(lib, k, engine, pr, all, trim) { const i = all.indexOf(pr); lib.w.preview_track(k, engine, i); applyPreset(lib, k, pr, trim ?? trimOf(lib.repo, engine, i)); }
