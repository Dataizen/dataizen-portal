// Client API CKAN côté serveur (SSR). Le portail ne duplique aucune donnée :
// tout vient de package_search / package_show / datastore_search.
import { getPays, profil } from './territoires';
import { themeSolrValues, themeCode } from './metadata';

const CKAN = process.env.CKAN_INTERNAL_URL || 'http://ckan:5000';
export const CKAN_PUBLIC = process.env.NEXT_PUBLIC_CKAN_URL || 'https://data.core.dataizen.eu';

async function action(name, params = {}) {
  const url = new URL(`${CKAN}/api/3/action/${name}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`CKAN ${name}: HTTP ${res.status}`);
  const data = await res.json();
  if (!data.success) throw new Error(`CKAN ${name}: échec`);
  return data.result;
}

// Périmètre du catalogue de l'instance (réglé dans Directus, Réglages du portail) :
// null = toutes les données ; sinon liste des organisations exposées.
export function catalogueOrgs(settings) {
  const scope = settings?.catalogue_scope || 'toutes';
  if (scope === 'organisation') return [process.env.INSTANCE_NAME].filter(Boolean);
  if (scope === 'selection') {
    const l = settings?.catalogue_organisations;
    return Array.isArray(l) ? l : [];
  }
  return null;
}

// Construit la liste des filtres Solr (fq) commune au catalogue public et à la
// recherche des jeux restreints. Isolée pour que les deux appliquent exactement
// les mêmes filtres (périmètre, thème, territoire, etc.).
function buildFq({ organization = '', format = '', theme = '', tags = '', territoire = '', territoireRegion = '', perime = '', harmonise = '', utilise = '', orgs = null }) {
  const fq = [];
  // Périmètre d'organisations : null = toutes (aucun filtre) ; [] = sélection vide, on
  // n'expose AUCUN jeu (filtre impossible, distinct de null) ; [...] = ces organisations.
  if (Array.isArray(orgs) && orgs.length === 0) fq.push('organization:__aucune__');
  else if (orgs && orgs.length) fq.push(`organization:(${orgs.map((o) => `"${o}"`).join(' OR ')})`);
  if (organization) fq.push(`organization:"${organization}"`);
  if (format) fq.push(`res_format:"${format}"`);
  // thème = code EU (data-theme). On normalise d'abord (un ancien libellé FR ou un vieux
  // marque-page -> code), puis filtre rétro-compatible sur le code ET ses anciens libellés
  // FR (jeux non encore migrés), pour ne rien perdre pendant la transition.
  if (theme) {
    const vals = themeSolrValues(themeCode(theme) || theme);
    fq.push(`extras_theme:(${vals.map((v) => `"${v}"`).join(' OR ')})`);
  }
  if (tags) fq.push(`tags:"${tags}"`);
  // territoire : facette sur vocab_territoires (champ STRING, codes verbatim, cf. ckanext-ogc
  // before_dataset_index) pour supporter les codes alphanumériques (GSS UK, ITL2, Corse).
  if (territoire) fq.push(`vocab_territoires:"${territoire}"`);
  // filtre « région » (niveau intermédiaire du pays : régions FR, ITL2 UK) : les jeux
  // couvrant au moins un territoire de base de cette région.
  if (territoireRegion) {
    const dd = profil(getPays()).deptsDeRegion(territoireRegion);
    if (dd.length) fq.push(`vocab_territoires:(${dd.map((d) => `"${d}"`).join(' OR ')})`);
  }
  // validité : périmé = date de fin strictement avant aujourd'hui (comme le badge).
  if (perime === 'cacher' || perime === 'seuls') {
    const hier = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    fq.push(`${perime === 'cacher' ? '-' : ''}extras_validite_fin:[* TO ${hier}]`);
  }
  // harmonisation DOLFIN : présence (ou absence) de l'extra dolfin_mapping.
  if (harmonise === 'oui') fq.push('extras_dolfin_mapping:[* TO *]');
  else if (harmonise === 'non') fq.push('-extras_dolfin_mapping:[* TO *]');
  // utilisation : le jeu apparaît (ou non) sur une page publiée d'un portail
  // (extra usages_instances, stampé périodiquement par dtz-rag).
  if (utilise === 'oui') fq.push('extras_usages_instances:[* TO *]');
  else if (utilise === 'non') fq.push('-extras_usages_instances:[* TO *]');
  return fq;
}

export async function searchDatasets({ q = '', start = 0, rows = 10, ...filters }) {
  return action('package_search', {
    q,
    fq: buildFq(filters).join(' AND '),
    start,
    rows,
    'facet.field': '["organization","res_format","tags","vocab_territoires"]',
    'facet.limit': 100,
  });
}

// Jeux RESTREINTS (private=true + extra `groupes`) à afficher dans le catalogue
// même pour un non-membre (fiche verrouillée). Recherche privilégiée (jeton de
// service) filtrée aux mêmes critères que le catalogue public, limitée aux jeux
// portant l'extra `groupes` : ne surface PAS les brouillons privés sans groupe.
export async function searchRestricted({ q = '', rows = 200, ...filters } = {}) {
  const token = process.env.CKAN_EDIT_TOKEN;
  // orgs = [] : sélection vide, on n'expose rien (comme le catalogue public).
  if (!token || (Array.isArray(filters.orgs) && filters.orgs.length === 0)) return { count: 0, results: [] };
  const fq = buildFq(filters);
  fq.push('private:true', 'extras_groupes:[* TO *]');
  const url = new URL(`${CKAN}/api/3/action/package_search`);
  url.searchParams.set('include_private', 'true');
  url.searchParams.set('q', q || '');
  url.searchParams.set('fq', fq.join(' AND '));
  url.searchParams.set('rows', String(rows));
  try {
    const r = await fetch(url, { headers: { Authorization: token }, next: { revalidate: 60 } });
    if (!r.ok) return { count: 0, results: [] };
    const d = await r.json();
    return d.success ? d.result : { count: 0, results: [] };
  } catch { return { count: 0, results: [] }; }
}

// Chemins de groupes autorisés d'un jeu restreint (extra `groupes`), [] si non
// restreint. Accepte le paquet CKAN brut (extras = tableau {key,value}) ou un
// extras déjà normalisé. La valeur stockée est un JSON de chemins, ex.
// ["/demo/partenaires"] ; tolère aussi une liste séparée par des virgules.
export function groupesDataset(d) {
  let raw;
  if (Array.isArray(d?.extras)) raw = (d.extras.find((e) => (e.key || e.name) === 'groupes') || {}).value;
  else raw = d?.extras?.groupes ?? d?.groupes;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean).map(String);
  try {
    const v = JSON.parse(raw);
    if (Array.isArray(v)) return v.filter(Boolean).map(String);
    if (typeof v === 'string' && v) raw = v;
  } catch { /* pas du JSON : liste séparée par des virgules */ }
  return String(raw).split(',').map((s) => s.trim()).filter(Boolean);
}

// Pose ou retire l'extra `groupes` (chemins de groupes autorisés) dans un tableau
// d'extras CKAN. Liste vide => retire l'extra (le jeu n'est plus restreint). Stockage
// en JSON, cohérent avec groupesDataset().
export function poserGroupesExtra(extras, chemins) {
  const base = (Array.isArray(extras) ? extras : []).filter((e) => (e.key || e.name) !== 'groupes');
  if (Array.isArray(chemins) && chemins.length > 0) {
    base.push({ key: 'groupes', value: JSON.stringify(chemins) });
  }
  return base;
}

export const getDataset = (name) => action('package_show', { id: name });
export const listOrganizations = () => action('organization_list', { all_fields: true });

// Lecture privilégiée (jeton d'édition) : permet de voir un jeu PRIVÉ (brouillon
// déposé, en attente de publication) au déposant ou à un admin. Renvoie null si
// introuvable ou jeton absent. Ne jamais exposer le résultat sans vérifier le droit.
export const getDatasetPrivileged = async (name) => {
  const token = process.env.CKAN_EDIT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`${CKAN}/api/3/action/package_show?id=${encodeURIComponent(name)}`,
      { headers: { Authorization: token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return d.success ? d.result : null;
  } catch { return null; }
};

// Dépôts d'un utilisateur (privés inclus) : ses propres jeux ; pour un admin,
// tous les brouillons privés de l'org (modération). Via le jeton d'édition.
export const listDeposits = async ({ email, admin, org, adminAll = false }) => {
  const token = process.env.CKAN_EDIT_TOKEN;
  if (!token || (!email && !admin)) return [];
  try {
    // NB : filtrer par le NOM d'organisation via le champ Solr `organization` ; `owner_org`
    // est l'ID (UUID) de l'org, pas son nom (sinon la requête admin renvoie 0).
    const r = await fetch(
      `${CKAN}/api/3/action/package_search?include_private=true&rows=500`
      + (admin && org ? `&fq=organization:${encodeURIComponent(org)}` : ''),
      { headers: { Authorization: token }, cache: 'no-store' });
    if (!r.ok) return [];
    const res = (await r.json()).result?.results || [];
    const dep = (p) => (p.extras || []).find((e) => e.key === 'depose_par')?.value;
    // Admin : par défaut on ne montre que les dépôts (avec déposant) ; adminAll=true montre
    // TOUS les jeux de l'instance (ex. vue « jeux privés » : inclut les jeux importés sans déposant).
    return res
      .filter((p) => (admin ? (adminAll || !!dep(p)) : dep(p) === email))
      .map((p) => ({ name: p.name, title: p.title || p.name, private: !!p.private,
        depose_par: dep(p), org: (p.organization || {}).name }));
  } catch { return []; }
};

export async function listLicenses() {
  try {
    const all = await action('license_list');
    return all.map((l) => ({ id: l.id, title: l.title }));
  } catch {
    return [{ id: 'notspecified', title: 'Licence non renseignée' }];
  }
}

// ---- Indicateurs « data-driven » : valeur calculée depuis un jeu CKAN (datastore) ----
const _qId = (s) => `"${String(s).replace(/"/g, '""')}"`;       // identifiant SQL
const _qVal = (s) => `'${String(s).replace(/'/g, "''")}'`;      // littéral SQL
const _nombre = (v) => {
  const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// Résout le jeu/ressource en identifiant de ressource datastore (UUID -> tel quel ;
// slug de jeu -> 1re ressource datastore). null si introuvable.
async function _resolveRid(jeu) {
  const s = String(jeu || '').trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return s;
  try {
    const pkg = await action('package_show', { id: s });
    return (pkg.resources || []).find((r) => r.datastore_active)?.id || null;
  } catch { return null; }
}

// Agrégation via datastore_search_sql (exacte, quelle que soit la taille). Jette si KO.
async function _sqlAgg(rid, { colonne, agregation, colonne_tri, filtre_colonne, filtre_valeur }) {
  const conds = [];
  if (filtre_colonne && filtre_valeur != null && String(filtre_valeur) !== '') {
    conds.push(`${_qId(filtre_colonne)} = ${_qVal(filtre_valeur)}`);
  }
  let sql;
  if (agregation === 'compte') {
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    sql = `SELECT COUNT(*)::float8 AS v FROM ${_qId(rid)} ${where}`;
  } else if (agregation === 'dernier') {
    const tri = colonne_tri || colonne;
    conds.push(`${_qId(colonne)} IS NOT NULL`);
    sql = `SELECT (${_qId(colonne)})::float8 AS v FROM ${_qId(rid)} WHERE ${conds.join(' AND ')} `
      + `ORDER BY ${_qId(tri)} DESC NULLS LAST LIMIT 1`;
  } else {
    const fn = { somme: 'SUM', moyenne: 'AVG', min: 'MIN', max: 'MAX' }[agregation] || 'SUM';
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    sql = `SELECT ${fn}((${_qId(colonne)})::float8) AS v FROM ${_qId(rid)} ${where}`;
  }
  const r = await fetch(`${CKAN}/api/3/action/datastore_search_sql`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }), next: { revalidate: 60 },
  });
  if (!r.ok) throw new Error('sql');
  const d = await r.json();
  if (!d.success) throw new Error('sql');
  const v = d.result.records?.[0]?.v;
  return v == null ? null : Number(v);
}

// Repli : agrégation en mémoire (tolère les colonnes texte « 1 234,5 »). Borné en lignes.
async function _memAgg(rid, { colonne, agregation, colonne_tri, filtre_colonne, filtre_valeur }) {
  const params = { resource_id: rid, limit: 20000 };
  if (filtre_colonne && filtre_valeur != null && String(filtre_valeur) !== '') {
    params.filters = JSON.stringify({ [filtre_colonne]: filtre_valeur });
  }
  let rows;
  try { rows = (await action('datastore_search', params)).records || []; } catch { return null; }
  if (!rows.length) return null;
  if (agregation === 'compte') return rows.length;
  if (agregation === 'dernier') {
    const tri = colonne_tri || colonne;
    const ok = rows.filter((r) => r[colonne] != null && r[colonne] !== '')
      .sort((a, b) => String(a[tri]).localeCompare(String(b[tri]), 'fr', { numeric: true }));
    return _nombre(ok[ok.length - 1]?.[colonne]);
  }
  const nums = rows.map((r) => _nombre(r[colonne])).filter((n) => n != null);
  if (!nums.length) return null;
  if (agregation === 'moyenne') return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (agregation === 'min') return Math.min(...nums);
  if (agregation === 'max') return Math.max(...nums);
  return nums.reduce((a, b) => a + b, 0); // somme
}

// Valeur formatée (fr-FR) d'un indicateur data-driven, ou null si indisponible (le portail
// garde alors la valeur manuelle). SQL d'abord (exact), repli en mémoire si la colonne est
// typée texte. Tolérant aux pannes : ne jette jamais.
export async function computeIndicateur(ind = {}) {
  const agregation = ind.agregation || 'somme';
  if (!ind.jeu || (!ind.colonne && agregation !== 'compte')) return null;
  const rid = await _resolveRid(ind.jeu);
  if (!rid) return null;
  const cfg = {
    colonne: ind.colonne, agregation, colonne_tri: ind.colonne_tri,
    filtre_colonne: ind.filtre_colonne, filtre_valeur: ind.filtre_valeur,
  };
  let val = null;
  try { val = await _sqlAgg(rid, cfg); } catch { val = null; }
  if (val == null || !Number.isFinite(val)) {
    try { val = await _memAgg(rid, cfg); } catch { val = null; }
  }
  if (val == null || !Number.isFinite(val)) return null;
  const decimales = Math.max(0, Math.min(Number(ind.decimales) || 0, 4));
  return new Intl.NumberFormat('fr-FR',
    { maximumFractionDigits: decimales, minimumFractionDigits: decimales }).format(val);
}

export async function previewDatastore(resourceId, limit = 10) {
  try {
    // total_estimation_threshold : au-delà de ce nombre de lignes, CKAN renvoie un total ESTIMÉ
    // (stats PostgreSQL, instantané) au lieu d'un count exact (plusieurs secondes sur des millions
    // de lignes, qui plombait le chargement de la fiche). Exact pour les petites tables.
    return await action('datastore_search', { resource_id: resourceId, limit, total_estimation_threshold: 1000 });
  } catch {
    return null; // ressource pas (encore) chargée dans le datastore
  }
}

// Aperçu datastore d'une ressource PRIVÉE (jeton d'édition) : l'aperçu public ne peut
// pas lire une ressource privée, donc la fiche l'utilise pour un jeu privé qu'elle est
// déjà autorisée à montrer (déposant / admin, via getDatasetPrivileged). null sinon.
export async function previewDatastorePrivileged(resourceId, limit = 10) {
  const token = process.env.CKAN_EDIT_TOKEN;
  if (!token) return null;
  try {
    // total_estimation_threshold : total ESTIMÉ (instantané) au-delà de 1000 lignes, sinon un count
    // exact sur des millions de lignes ajoutait ~2 s au chargement de chaque fiche (cache no-store).
    const url = `${CKAN}/api/3/action/datastore_search?resource_id=${encodeURIComponent(resourceId)}&limit=${limit}&total_estimation_threshold=1000`;
    const r = await fetch(url, { headers: { Authorization: token }, cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json();
    return d.success ? d.result : null;
  } catch {
    return null;
  }
}
