// ICI 2050 : géométrie des territoires (CONTOURS RÉELS) et valeurs (fictives).
// Contours : dérivés des communes open-data (IGN/gregoiredavid) fusionnées selon
// l'appartenance réelle extraite de l'application historique (EPCI/SCOT/TSF, typologie).
// Fichiers statiques /geo/ici2050/*.geojson (phase front). À terme, mêmes contours
// servis depuis le référentiel CKAN via une route API.
// VALEURS : lues depuis les CSV (format large AAAA_xxx) sous /data/ici2050/ pour les
// familles disponibles (population, revenus, emplois, énergie, logements, projection
// Omphale), avec repli déterministe sur le catalogue pour le reste. À terme : datastore CKAN.
import { IND, GROUPS } from './config';

// d3 auto-hébergé : centroïdes, voisinage (Delaunay), rattachement par proximité.
function loadD3() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.d3) return Promise.resolve(window.d3);
  return new Promise((resolve) => {
    const ex = document.getElementById('ici-d3-lib');
    if (ex) { ex.addEventListener('load', () => resolve(window.d3)); return; }
    const s = document.createElement('script');
    s.id = 'ici-d3-lib'; s.src = '/vendor/d3.min.js';
    s.onload = () => resolve(window.d3); s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

export const LVLS = { epci: { l: 'EPCI', f: 'epci' }, scot: { l: 'SCOT', f: 'scot' }, tsf: { l: 'TSF', f: 'tsf' }, commune: { l: 'Commune', f: 'communes' } };
export const TYPOS = ['Urbain', 'Rural aux salaires élevés', 'Rural à forts revenus patrimoniaux', 'Rural de classe moyenne ou plutôt aisée', 'Rural peu dense à faibles revenus'];
export const UP = { commune: ['epci', 'scot', 'tsf'], epci: [], scot: [], tsf: [] };
export const DOWN = { epci: 'commune', scot: 'commune', tsf: 'commune', commune: null };
export let DEF = 0; // index de l'EPCI de référence (CC Bazois Loire Morvan)
export const W = 1, H = 1; // conservés pour compatibilité d'import (plus de projection)

export function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const norm = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// --- État construit (singleton client) ---------------------------------------
let d3 = null;
let GEO = null, LOOKUP = {}, ALLOPTS = [], REAL = null, FLUXOD = null;
const KIDS = {};

async function fetchFC(f) { const r = await fetch(`/geo/ici2050/${f}.geojson`); if (!r.ok) throw new Error('geojson ' + f); return r.json(); }

// CSV (format large AAAA_xxx) : 3 premières colonnes texte (niveau, code, nom), le reste numérique.
function splitCsv(line) { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else { if (ch === '"') q = true; else if (ch === ';') { out.push(cur); cur = ''; } else cur += ch; } } out.push(cur); return out; }
async function fetchCSV(url) {
  try {
    const r = await fetch(url); if (!r.ok) return [];
    let t = await r.text(); if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    const lines = t.split(/\r?\n/).filter((l) => l.length); if (!lines.length) return [];
    const head = splitCsv(lines[0]);
    return lines.slice(1).map((l) => { const c = splitCsv(l), o = {}; head.forEach((h, k) => { const v = c[k]; o[h] = k < 3 ? v : (v === '' || v == null ? null : parseFloat(v)); }); return o; });
  } catch (e) { return []; }
}

// Centroïde pondéré par aire (anneau externe le plus grand d'un Multi/Polygon).
function centroid(geom) {
  let rings = [];
  if (geom.type === 'Polygon') rings = [geom.coordinates[0]];
  else if (geom.type === 'MultiPolygon') rings = geom.coordinates.map((p) => p[0]);
  let best = rings[0], ba = -1;
  for (const r of rings) { const a = Math.abs(d3.polygonArea(r)); if (a > ba) { ba = a; best = r; } }
  return d3.polygonCentroid(best);
}

export async function initGeo() {
  if (GEO) return true;
  d3 = await loadD3();
  if (!d3) return false;
  const [epci, scot, tsf, communes] = await Promise.all([fetchFC('epci'), fetchFC('scot'), fetchFC('tsf'), fetchFC('communes')]);
  GEO = {};
  const build = (fc, nomOf, typoOf) => {
    const feats = fc.features;
    const names = feats.map((f, i) => nomOf(f.properties, i));
    const typo = feats.map((f, i) => typoOf(f.properties, i));
    const cent = feats.map((f) => centroid(f.geometry));
    const delaunay = d3.Delaunay.from(cent);
    return { feats, names, typo, cent, delaunay, n: feats.length };
  };
  GEO.epci = build(epci, (p) => p.nom, (p) => p.typo_lib || '—');
  GEO.scot = build(scot, (p) => p.nom, () => 'SCOT');
  GEO.tsf = build(tsf, (p) => p.nom, () => 'TSF');
  // Index de rattachement
  const sirenToEpci = {}; GEO.epci.feats.forEach((f, i) => { sirenToEpci[String(f.properties.code)] = i; });
  const codeToScot = {}; GEO.scot.feats.forEach((f, i) => { codeToScot[String(f.properties.code)] = i; });
  const codeToTsf = {}; GEO.tsf.feats.forEach((f, i) => { codeToTsf[String(f.properties.code)] = i; });
  // Communes : nom + rattachement + typologie héritée de l'EPCI
  const comParent = communes.features.map((f) => ({
    epci: sirenToEpci[String(f.properties.epci)], scot: codeToScot[String(f.properties.scot)], tsf: codeToTsf[String(f.properties.tsf)],
  }));
  GEO.commune = build(communes, (p) => p.nom, (p, i) => { const e = comParent[i].epci; return e != null ? GEO.epci.typo[e] : '—'; });
  GEO.commune.parent = comParent;
  // Enfants (niveau de regroupement -> communes)
  const kidsEpci = GEO.epci.feats.map(() => []), kidsScot = GEO.scot.feats.map(() => []), kidsTsf = GEO.tsf.feats.map(() => []);
  comParent.forEach((p, i) => { if (p.epci != null) kidsEpci[p.epci].push(i); if (p.scot != null) kidsScot[p.scot].push(i); if (p.tsf != null) kidsTsf[p.tsf].push(i); });
  GEO.epci.kids = kidsEpci; GEO.scot.kids = kidsScot; GEO.tsf.kids = kidsTsf;
  // EPCI de référence
  DEF = GEO.epci.names.findIndex((n) => /Bazois Loire Morvan/i.test(n)); if (DEF < 0) DEF = 0;
  // Recherche
  for (const k of ['epci', 'commune', 'scot', 'tsf']) GEO[k].names.forEach((n, i) => { const lab = n + ' · ' + LVLS[k].l; LOOKUP[lab] = [k, i]; ALLOPTS.push(lab); });
  // Données réelles (CSV format large). Jointure : EPCI par SIREN, SCOT/TSF par nom.
  const CSVS = ['population', 'revenus', 'emplois', 'energie', 'logements', 'projections-omphale', 'co2', 'artificialisation', 'logements-type', 'logements-periode', 'communes-demo', 'communes-structure', 'mobilite'];
  const parsed = await Promise.all(CSVS.map((f) => fetchCSV(`/data/ici2050/ici2050-${f}.csv`)));
  REAL = { epci: {}, scot: {}, tsf: {}, commune: {} };
  for (const rows of parsed) for (const r of rows) { const lvl = r.niveau; if (!REAL[lvl]) continue; const key = (lvl === 'scot' || lvl === 'tsf') ? norm(r.nom) : String(r.code); REAL[lvl][key] = Object.assign(REAL[lvl][key] || {}, r); }
  // Flux domicile-travail agrégé par territoire (entrant/sortant), pour la visu O-D
  try { FLUXOD = await fetch('/data/ici2050/ici2050-flux-od-agg.json').then((r) => r.ok ? r.json() : null); } catch { FLUXOD = null; }
  return true;
}
const realKey = (lvl, i) => (lvl === 'scot' || lvl === 'tsf') ? norm(GEO[lvl].names[i]) : String(GEO[lvl].feats[i].properties.code);
// Flux O-D : { out:[[nom,flux]...], in:[[nom,flux]...] } pour le territoire, ou null (niveau sans flux : région, département)
export function fluxOD(lvl, i) { if (!FLUXOD || !FLUXOD[lvl]) return null; return (FLUXOD[lvl].top || {})[realKey(lvl, i)] || null; }
export const centroidOf = (lvl, i) => GEO && GEO[lvl] && GEO[lvl].cent[i];
export const hasFlux = (lvl) => !!(FLUXOD && FLUXOD[lvl] && FLUXOD[lvl].mat);
let KEY2I = {};
function keyIndex(lvl) { if (!KEY2I[lvl]) { const m = {}; for (let i = 0; i < GEO[lvl].n; i++) m[realKey(lvl, i)] = i; KEY2I[lvl] = m; } return KEY2I[lvl]; }
// Flux O-D pour la carte : principaux partenaires (indices + flux + centroïde), direction 'out' (travail) ou 'in' (résidence)
export function fluxFlows(lvl, i, dir, n = 6) {
  if (!FLUXOD || !FLUXOD[lvl] || !FLUXOD[lvl].mat) return [];
  const mat = FLUXOD[lvl].mat, ki = realKey(lvl, i), k2i = keyIndex(lvl), res = [];
  if (dir === 'out') { const row = mat[ki]; if (row) for (const kj in row) { const j = k2i[kj]; if (j != null && j !== i) res.push([j, row[kj]]); } }
  else { for (const rk in mat) { const f = mat[rk][ki]; if (f) { const j = k2i[rk]; if (j != null && j !== i) res.push([j, f]); } } }
  res.sort((a, b) => b[1] - a[1]);
  return res.slice(0, n).map(([j, f]) => ({ j, f, c: GEO[lvl].cent[j] }));
}

export const geoReady = () => !!GEO;
export const names = (lvl) => (GEO && GEO[lvl]) ? GEO[lvl].names : [];
export const typoOf = (lvl, i) => GEO[lvl].typo[i];
export const count = (lvl) => GEO[lvl].n;
export const allOptions = () => ALLOPTS;
export const lookup = (lab) => LOOKUP[lab];
export const findByName = (lvl, v) => GEO[lvl].names.indexOf(v);
export const neighbors = (lvl, i) => [...GEO[lvl].delaunay.neighbors(i)].filter((j) => j >= 0);

export function parentOf(from, i, to) {
  if (to === 'region') return 0;
  if (from === to) return i;
  if (from === 'commune') { const p = GEO.commune.parent[i]; const v = p ? p[to] : null; return v == null ? -1 : v; }
  const c = GEO[from].cent[i];
  return GEO[to].delaunay.find(c[0], c[1]);
}
export function childrenOf(lvl, i, to) {
  if (to === 'commune' && GEO[lvl].kids) return GEO[lvl].kids[i] || [];
  const k = lvl + ':' + i + ':' + to;
  if (!KIDS[k]) KIDS[k] = GEO[to].feats.map((f, j) => j).filter((j) => parentOf(to, j, lvl) === i);
  return KIDS[k];
}
export function mapTo(to, i, from) {
  if (to === from) return i;
  if (from === 'commune' && GEO.commune.parent[i] && GEO.commune.parent[i][to] != null) return GEO.commune.parent[i][to];
  const c = GEO[from].cent[i];
  return GEO[to].delaunay.find(c[0], c[1]);
}

// Classement réel des communes d'un territoire par poids de population (données commune réelles).
export function communeRanking(lvl, i, y, topN = 4) {
  let plvl = lvl, pi = i;
  if (lvl === 'commune') { plvl = 'epci'; pi = parentOf('commune', i, 'epci'); }
  if (pi == null || pi < 0) return null;
  const kids = childrenOf(plvl, pi, 'commune');
  if (!kids || !kids.length) return null;
  const rows = kids.map((idx) => ({ idx, name: GEO.commune.names[idx], pop: val('pop_tot', 'commune', idx, y) || 0 }));
  const tot = rows.reduce((a, r) => a + r.pop, 0) || 1;
  rows.sort((a, b) => b.pop - a.pop);
  const top = rows.slice(0, topN).map((r) => ({ idx: r.idx, name: r.name, pop: r.pop, share: r.pop / tot * 100 }));
  const restRows = rows.slice(topN);
  const restPop = restRows.reduce((a, r) => a + r.pop, 0);
  return { total: tot, perimetre: plvl, perimetreIdx: pi, top, rest: { n: restRows.length, pop: restPop, share: restPop / tot * 100 } };
}

// --- Valeurs RÉELLES (CSV format large) avec repli sur le synthétique ---------
// Millésimes disponibles par famille ; l'année demandée est calée sur le plus proche.
const POPOBS = [1968, 1975, 1982, 1990, 1999, 2009, 2014, 2022];
const POPPROJ = [2025, 2030, 2035, 2040, 2045, 2050];
const EMPYR = [2008, 2021];
const ARTYRS = [2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021];
const LOGYRS = [2007, 2014, 2020];
const snap = (y, arr) => arr.reduce((b, v) => Math.abs(v - y) < Math.abs(b - y) ? v : b, arr[0]);
// indicateur -> colonne CSV (ou fonction de la ligne pour les cas calculés).
const RMAP = {
  pop_tot: (y) => `${snap(y, POPOBS)}_pop_total`,
  pop_0_19: (y) => `${snap(y, POPOBS)}_pop_moins20`,
  pop_20_64: (y) => `${snap(y, POPOBS)}_pop_20_64`,
  pop_65p: (y) => `${snap(y, POPOBS)}_pop_65plus`,
  rev_ret: () => '2021_revenu_retraites', rev_pre: () => '2021_revenu_prestations_sociales',
  rev_ai: () => '2021_revenu_activite_interne', rev_ae: () => '2021_revenu_activite_externe', rev_pat: () => '2021_revenu_patrimoine',
  emp_g1: (y) => `${snap(y, EMPYR)}_emplois_G1`, emp_g2: (y) => `${snap(y, EMPYR)}_emplois_G2`,
  emp_g3: (y) => `${snap(y, EMPYR)}_emplois_G3`, emp_g4: (y) => `${snap(y, EMPYR)}_emplois_G4`,
  en_pet: () => '2021_energie_petrole', en_elec: () => '2021_energie_elec', en_gaz: () => '2021_energie_gaz', en_enr: () => '2021_energie_renouv',
  log_rp: (y) => `${snap(y, POPOBS)}_logements_res_principales`, log_rs: (y) => `${snap(y, POPOBS)}_logements_res_secondaires`, log_vac: (y) => `${snap(y, POPOBS)}_logements_vacants`,
  pop_proj: (y) => y <= 2022 ? `${snap(y, POPOBS)}_pop_total` : `${snap(y, POPPROJ)}_pop_total`,
  log_maison: (y) => `${snap(y, LOGYRS)}_logtype_maison`, log_appart: (y) => `${snap(y, LOGYRS)}_logtype_appartement`,
  art_hab: (y) => `${snap(y, ARTYRS)}_artif_habitat`, art_act: (y) => `${snap(y, ARTYRS)}_artif_activite`, art_inf: (y) => `${snap(y, ARTYRS)}_artif_infrastructure`,
  mob_co2: () => '2023_co2_navetteurs',
};
// Colonnes réelles disponibles au niveau commune (le reste reste synthétique).
// Colonnes réelles disponibles au niveau commune (données validées : démographie + ENAF).
const COMMUNE_MAP = {
  pop_tot: () => '2023_population', pop_proj: () => '2023_population',
  pop_0_19: () => '2022_pop_moins20', pop_20_64: () => '2022_pop_20_64', pop_65p: () => '2022_pop_65plus',
  solde_mig: () => '2020_solde_migratoire',
};
function realRaw(ind, lvl, i, y) {
  if (!REAL) return null;
  const row = REAL[lvl] && REAL[lvl][realKey(lvl, i)]; if (!row) return null;
  if (lvl === 'commune') {
    if (ind === 'solde_nat') { const n = row['2020_naissances'], d = row['2020_deces']; return n == null ? null : (n - (d || 0)); }
    if (ind === 'art_flux') { const e = row['2023_conso_enaf']; return e == null ? null : e / 10000; } // m² -> ha
    const cm = COMMUNE_MAP[ind]; if (!cm) return null; const col = cm(y); if (!col) return null; const v = row[col]; return v == null ? null : v;
  }
  if (ind === 'pop_proj_evol') { const a = row['2022_pop_total'], b = row['2050_pop_total']; return a && b != null ? (b - a) / a * 100 : null; }
  if (ind === 'art_flux') { const ay = snap(y, ARTYRS); const h = row[`${ay}_artif_habitat`], a = row[`${ay}_artif_activite`], i2 = row[`${ay}_artif_infrastructure`]; return h == null ? null : (h + a + i2) / 10000; } // m² -> ha
  if (ind === 'flux_out' || ind === 'flux_in') {
    if (!FLUXOD || !FLUXOD[lvl] || !FLUXOD[lvl].mat) return null;
    const mat = FLUXOD[lvl].mat, ki = realKey(lvl, i); let s = 0;
    if (ind === 'flux_out') { const row = mat[ki]; if (row) for (const kj in row) if (kj !== ki) s += row[kj]; }
    else { for (const rk in mat) if (rk !== ki && mat[rk][ki]) s += mat[rk][ki]; }
    return s;
  }
  if (ind === 'log_av46' || ind === 'log_4690' || ind === 'log_ap90') { const py = snap(y, LOGYRS); const g = (s) => row[`${py}_logper_${s}`]; if (g('avant1946') == null) return null; if (ind === 'log_av46') return g('avant1946'); if (ind === 'log_4690') return g('1946_1970') + g('1971_1990'); return g('1991_2005') + g('2006_2020'); }
  const f = RMAP[ind]; if (!f) return null;
  const v = row[f(y)]; return v == null ? null : v;
}

// --- Valeurs déterministes (du catalogue), repli quand pas de donnée réelle ----
const VCACHE = {};
function raw(ind, lvl, i, y) {
  const rv = realRaw(ind, lvl, i, y); if (rv != null) return rv;
  const I = IND[ind], G = GEO[lvl], amp = I.amp || 0.3;
  let n = 0;
  if (!(lvl === 'epci' && i === DEF)) { const to = ((hash(ind + G.typo[i]) % 1000) / 1000 - 0.5); const rr = ((hash(ind + lvl + i) % 1000) / 1000 - 0.5); n = 0.9 * to + 0.8 * rr; }
  const t = (I.tr || 0) * ((y - 2021) / 10) * (1 + (lvl === 'epci' && i === DEF ? 0 : ((hash(ind + i + 't') % 100) / 100 - 0.5)));
  return I.b * (1 + amp * n) * (1 + t);
}
export function val(ind, lvl, i, y) { const I = IND[ind]; if (I.g) { const s = GROUPS[I.g].reduce((a, k) => a + raw(k, lvl, i, y), 0); return raw(ind, lvl, i, y) / s * 100; } return raw(ind, lvl, i, y); }
export function all(ind, lvl, y) { const k = ind + lvl + y; if (!VCACHE[k]) { const out = new Array(GEO[lvl].n); for (let i = 0; i < out.length; i++) out[i] = val(ind, lvl, i, y); VCACHE[k] = out; } return VCACHE[k]; }
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const min = (a) => Math.min(...a); const max = (a) => Math.max(...a);
export function stats(ind, lvl, i, y, c) {
  const a = all(ind, lvl, y), G = GEO[lvl], ty = G.typo[i];
  const same = a.filter((v, j) => G.typo[j] === ty);
  const sorted = [...same].sort((x, z) => z - x);
  const idx = a.map((v, j) => j).filter((j) => G.typo[j] === ty);
  const tminI = idx.reduce((m, j) => a[j] < a[m] ? j : m, idx[0]), tmaxI = idx.reduce((m, j) => a[j] > a[m] ? j : m, idx[0]);
  return { v: a[i], typo: mean(same), tmin: min(same), tmax: max(same), tminI, tmaxI, bfc: mean(a), rank: sorted.indexOf(a[i]) + 1, n: same.length, all: a, cv: c >= 0 ? a[c] : null };
}
export function fmt(ind, v) { const I = IND[ind]; const d = I.d != null ? I.d : 0; const s = v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d }); return I.u === '%' ? s + ' %' : s + ' ' + I.u; }
export const short = (n) => (n && n.length > 22 ? n.slice(0, 21) + '…' : n);
export { norm };

// --- GeoJSON pour MapLibre (contours réels, propriété i = index) -------------
const GJCACHE = {};
export function geojson(lvl) {
  if (GJCACHE[lvl]) return GJCACHE[lvl];
  const G = GEO[lvl];
  const features = G.feats.map((f, i) => ({
    type: 'Feature', properties: { i, nom: G.names[i], typo: G.typo[i] }, geometry: f.geometry,
  }));
  GJCACHE[lvl] = { type: 'FeatureCollection', features };
  return GJCACHE[lvl];
}
