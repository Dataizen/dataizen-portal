// Mapping pur Payload -> config du moteur ICI 2050, isomorphe (aucune API serveur) : donc
// réutilisable côté client pour l'aperçu live (merge d'une vue éditée reçue par postMessage).
// L'adaptateur serveur (adapter.js) fait les fetch puis appelle ces fonctions.

export const slug = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ici2050';

// --- Bloc texte : contenu Lexical -> HTML (paragraphes, gras, italique, listes). -----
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
export function lexToHtml(doc) {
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

// Indicateur d'une tuile : objet peuplé (depth>=1) ou simple id -> code via codeById.
const codeOf = (x, codeById) => (x && typeof x === 'object' ? (x.code || codeById[String(x.id)]) : codeById[String(x)]) || null;

// Alias d'icône de thème (ThemeIcon lit l'id ; sinon pastille neutre).
export function themeId(titre) {
  const s = slug(titre);
  if (/revenu/.test(s)) return 'revenus';
  if (/population|demograph/.test(s)) return 'population';
  if (/emploi|economie/.test(s)) return 'emplois';
  if (/logement/.test(s)) return 'logements';
  if (/deplacement|mobilit/.test(s)) return 'mobilites';
  return s;
}

export function mapTile(t, codeById) {
  const codes = (t.indicateurs || []).map((x) => codeOf(x, codeById)).filter(Boolean);
  const span = t.largeur === 'pleine' ? '1 / -1' : t.largeur === 'gauche' ? '1 / 2' : t.largeur === 'droite' ? '2 / 3' : undefined;
  const base = { type: t.type, t: t.titre || '', span, ind: undefined };
  if (t.type === 'groupes') return { ...base, groups: [[t.titre || '', codes]] };
  if (t.type === 'flux') return { ...base, dir: t.direction === 'entrants' ? 'in' : 'out', ind: codes[0] };
  if (t.type === 'texte') return { ...base, html: lexToHtml(t.contenu) };
  // Tuile dynamique : classement des communes du territoire affiché (calcul réel via
  // G.communeRanking, aucun indicateur à saisir). Suit le territoire, comme la prod /ici2050.
  if (t.type === 'communes') return { ...base, t: t.titre || 'Poids dans la population du territoire' };
  return { ...base, items: codes };
}

// Une vue (app_questions) -> objet question du moteur. `pid` = id Payload (stable, pour
// localiser la vue à remplacer en aperçu live). stableIds : id = q<pid> (ne bouge pas quand
// on édite l'intitulé, donc pas de remontage de ProtoApp à chaque frappe) ; sinon slug.
export function buildQuestion(q, codeById, stableIds) {
  const pid = String(q.id);
  // Vue en construction : onglet « à venir » (SoonBox), comme un thème soon.
  if (q.etat === 'construction') {
    return { id: stableIds ? `q${pid}` : (slug(q.question) || `q${pid}`), pid, l: q.question, soon: q.message_construction || 'À venir.' };
  }
  const an = (q.annees || []).filter((a) => !a.masque);
  const years = an.map((a) => parseInt(a.annee, 10)).filter((n) => !Number.isNaN(n));
  const proj = an.filter((a) => a.projection).map((a) => parseInt(a.annee, 10)).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b)[0];
  const tiles = (q.tuiles || []).map((t) => mapTile(t, codeById));
  const focus = (q.tuiles || []).map((t) => t.focus_defaut).find(Boolean)
    || tiles.map((t) => (t.items && t.items[0]) || (t.groups && t.groups[0][1][0]) || t.ind).find(Boolean);
  return {
    id: stableIds ? `q${pid}` : (slug(q.question) || `q${pid}`),
    pid, l: q.question,
    years: years.length ? years : [2021], proj, focus,
    cols: '1fr 1fr', src: q.source || undefined,
    reading: q.texte_lecture || undefined, // tokens {code} résolus par le moteur (subReading)
    tiles,
  };
}
