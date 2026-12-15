// Adaptateur : construit la config du moteur ICI 2050 (IND / TH / GROUPS, forme de
// config.js) à partir du back-office Payload (collections applications, app_themes,
// app_questions à tuiles, catalogue_indicateurs). Sert la route /app-editable : le vrai
// moteur ProtoApp, piloté par le back-office au lieu de config.js.
// Les VALEURS restent illustratives (geo.js, par code) tant que CKAN n'est pas branché :
// on fusionne la base statique (BASE_IND : b/amp/tendance) avec les champs édités.
import { BASE_IND } from '../ici2050/config';

const INTERNAL = process.env.PAYLOAD_INTERNAL_URL || 'http://payload:3000';

// slug local (export.js est 'use client', non appelable côté serveur).
const slug = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ici2050';

async function pget(path) {
  const r = await fetch(`${INTERNAL}/api/${path}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Payload ${path} -> ${r.status}`);
  return r.json();
}

// Conversion minimale d'un contenu Lexical (bloc texte) en HTML : paragraphes, gras,
// italique, listes. Éditeurs de confiance (SSO) ; texte échappé.
function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function lexInline(children) {
  return (children || []).map((n) => {
    if (n.type === 'linebreak') return '<br/>';
    let t = esc(n.text);
    if (n.format & 1) t = `<strong>${t}</strong>`;
    if (n.format & 2) t = `<em>${t}</em>`;
    return t;
  }).join('');
}
function lexToHtml(doc) {
  const root = doc && doc.root;
  if (!root || !root.children) return '';
  const out = [];
  for (const n of root.children) {
    if (n.type === 'paragraph') out.push(`<p>${lexInline(n.children)}</p>`);
    else if (n.type === 'heading') out.push(`<strong>${lexInline(n.children)}</strong>`);
    else if (n.type === 'list') {
      const tag = n.listType === 'number' ? 'ol' : 'ul';
      out.push(`<${tag}>${(n.children || []).map((li) => `<li>${lexInline(li.children)}</li>`).join('')}</${tag}>`);
    } else if (n.children) out.push(`<p>${lexInline(n.children)}</p>`);
  }
  return out.join('');
}

const codeOf = (x, byId) => (x && typeof x === 'object' ? (x.code || byId[x.id]) : byId[x]) || null;

function mapTile(t, byId) {
  const codes = (t.indicateurs || []).map((x) => codeOf(x, byId)).filter(Boolean);
  const span = t.largeur === 'pleine' ? '1 / -1' : t.largeur === 'gauche' ? '1 / 2' : t.largeur === 'droite' ? '2 / 3' : undefined;
  const base = { type: t.type, t: t.titre || '', span, ind: undefined };
  if (t.type === 'groupes') return { ...base, groups: [[t.titre || '', codes]] };
  if (t.type === 'flux') return { ...base, dir: t.direction === 'entrants' ? 'in' : 'out', ind: codes[0] };
  if (t.type === 'texte') return { ...base, html: lexToHtml(t.contenu) };
  return { ...base, items: codes };
}

// Alias d'icône de thème (ThemeIcon lit l'id ; sinon pastille neutre).
function themeId(titre) {
  const s = slug(titre);
  if (/logement|deplacement|mobilit/.test(s)) return 'mobilites';
  if (/revenu/.test(s)) return 'revenus';
  if (/population|demograph/.test(s)) return 'population';
  if (/emploi|economie/.test(s)) return 'emplois';
  return s;
}

export async function buildConfigFromPayload() {
  const [cat, themes] = await Promise.all([
    pget('catalogue_indicateurs?limit=500&depth=0'),
    pget('app_themes?limit=100&depth=0&sort=sort'),
  ]);

  // IND (fusion base statique + champs édités) + table id -> code.
  const byId = {}; const IND = {};
  for (const i of (cat.docs || [])) {
    const b = BASE_IND[i.code] || {};
    IND[i.code] = {
      ...b,
      l: i.libelle || b.l || i.code,
      u: i.unite != null ? i.unite : b.u,
      d: i.decimales != null ? i.decimales : b.d,
      g: i.groupe || b.g,
      c: i.couleur || b.c,
      tr: i.tendance != null ? i.tendance : b.tr,
      ph: i.phrase || b.ph,
    };
    byId[i.id] = i.code;
  }
  const GROUPS = {};
  for (const k in IND) { const g = IND[k].g; if (g) (GROUPS[g] = GROUPS[g] || []).push(k); }

  // TH : thèmes (actifs/en construction) -> vues -> tuiles.
  const TH = [];
  for (const th of (themes.docs || [])) {
    if (th.etat === 'masque') continue;
    const theme = { id: themeId(th.titre), l: th.titre, src: th.source_defaut || undefined };
    if (th.etat === 'construction') { theme.soon = th.message_construction || th.intro || 'Thème en préparation.'; TH.push(theme); continue; }
    const qs = await pget(`app_questions?where[theme][equals]=${th.id}&limit=100&depth=1&sort=sort`);
    theme.qs = [];
    for (const q of (qs.docs || [])) {
      const an = (q.annees || []).filter((a) => !a.masque);
      const years = an.map((a) => parseInt(a.annee, 10)).filter((n) => !Number.isNaN(n));
      const proj = an.filter((a) => a.projection).map((a) => parseInt(a.annee, 10)).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b)[0];
      const tiles = (q.tuiles || []).map((t) => mapTile(t, byId));
      const focus = (q.tuiles || []).map((t) => t.focus_defaut).find(Boolean)
        || tiles.map((t) => (t.items && t.items[0]) || (t.groups && t.groups[0][1][0]) || t.ind).find(Boolean);
      theme.qs.push({
        id: slug(q.question) || String(q.id), l: q.question,
        years: years.length ? years : [2021], proj, focus,
        cols: '1fr 1fr', src: q.source || undefined, tiles,
      });
    }
    if (theme.qs.length) TH.push(theme);
  }

  return { IND, TH, GROUPS };
}
