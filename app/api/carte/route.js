import { NextResponse } from 'next/server';
import { getSession, isAdmin, accesDonnees } from '../../../lib/session';
import { groupesDataset } from '../../../lib/ckan';

// Points d'une ressource datastore pour la carte (proxy serveur : pas de CORS,
// pas de token exposé). Détecte latitude/longitude et renvoie les attributs
// (8 premiers champs) pour les infobulles et les couches.
// Accès : jeu public -> tout le monde ; jeu privé -> réservé (jeu restreint : membre
// d'un groupe autorisé, admin ou déposant ; brouillon : admin ou déposant).
const CKAN = process.env.CKAN_INTERNAL_URL || 'http://ckan:5000';
const TOKEN = process.env.CKAN_EDIT_TOKEN;
const LAT = ['latitude', 'lat', 'y_lat'];
const LON = ['longitude', 'lon', 'lng', 'x_lon'];
// Colonnes portant une géométrie (GeoJSON ou WKT) : une donnée du catalogue
// n'est pas forcément des points lat/lon, elle peut être des polygones/lignes.
const GEOM = ['geom', 'geometry', 'the_geom', 'geojson', 'shape', 'wkt', 'wkb_geometry'];

// Convertit une valeur de colonne géométrie en géométrie GeoJSON (objet déjà
// GeoJSON, chaîne GeoJSON, ou WKT POINT/LINESTRING/POLYGON simple). Renvoie null
// si non interprétable.
function versGeometrie(v) {
  if (!v) return null;
  if (typeof v === 'object') return v.type ? v : null;
  const s = String(v).trim();
  if (s.startsWith('{')) { try { const g = JSON.parse(s); return g && g.type ? g : null; } catch { return null; } }
  const m = s.match(/^(POINT|LINESTRING|POLYGON|MULTIPOLYGON)\s*(ZM?|M)?\s*\((.+)\)$/i);
  if (!m) return null;
  const type = m[1].toUpperCase();
  const nums = (t) => t.trim().split(/\s+/).slice(0, 2).map(Number);
  const ring = (t) => t.split(',').map(nums);
  try {
    if (type === 'POINT') return { type: 'Point', coordinates: nums(m[3]) };
    if (type === 'LINESTRING') return { type: 'LineString', coordinates: ring(m[3]) };
    if (type === 'POLYGON') return { type: 'Polygon', coordinates: m[3].replace(/^\(|\)$/g, '').split(/\)\s*,\s*\(/).map(ring) };
    if (type === 'MULTIPOLYGON') return { type: 'MultiPolygon',
      coordinates: m[3].replace(/^\(\(|\)\)$/g, '').split(/\)\)\s*,\s*\(\(/).map((poly) => poly.split(/\)\s*,\s*\(/).map(ring)) };
  } catch { return null; }
  return null;
}

export async function GET(request) {
  const rid = new URL(request.url).searchParams.get('rid') || '';
  if (!/^[a-f0-9-]{36}$/.test(rid)) {
    return NextResponse.json({ error: 'ressource invalide' }, { status: 400 });
  }
  // Autorisation sur le jeu parent (verrou de la carte pour les jeux privés).
  const rs = await fetch(`${CKAN}/api/3/action/resource_show?id=${rid}`,
    { headers: { Authorization: TOKEN }, cache: 'no-store' });
  if (!rs.ok) return NextResponse.json({ error: 'ressource introuvable' }, { status: 404 });
  const resMeta = (await rs.json()).result;
  const ps = await fetch(`${CKAN}/api/3/action/package_show?id=${resMeta.package_id}`,
    { headers: { Authorization: TOKEN }, cache: 'no-store' });
  if (!ps.ok) return NextResponse.json({ error: 'jeu introuvable' }, { status: 404 });
  const pkg = (await ps.json()).result;
  if (pkg.private) {
    const session = await getSession();
    const deposant = (pkg.extras || []).find((e) => (e.key || e.name) === 'depose_par')?.value;
    const groupes = groupesDataset(pkg);
    const ok = groupes.length > 0
      ? accesDonnees(session, groupes, deposant)
      : (!!session && (isAdmin(session) || deposant === session.email));
    if (!ok) return NextResponse.json({ error: 'non autorisé' }, { status: 403 });
  }
  // titre lisible : celui du jeu plutôt que le nom du fichier
  const titre = pkg.title || resMeta.name || '';

  const r = await fetch(`${CKAN}/api/3/action/datastore_search?resource_id=${rid}&limit=2000`,
    pkg.private ? { headers: { Authorization: TOKEN }, cache: 'no-store' } : { next: { revalidate: 300 } });
  if (!r.ok) return NextResponse.json({ error: 'datastore indisponible' }, { status: 502 });
  const { result } = await r.json();
  const fields = result.fields.map((f) => f.id).filter((f) => f !== '_id');
  const flat = fields.find((f) => LAT.includes(f.toLowerCase()));
  const flon = fields.find((f) => LON.includes(f.toLowerCase()));
  const fgeom = fields.find((f) => GEOM.includes(f.toLowerCase()));
  if (!flat && !flon && !fgeom) return NextResponse.json({ points: [], attrs: [] });

  // Priorité à une colonne géométrie (polygones/lignes/points) : la couche est
  // rendue en GeoJSON. Sinon on retombe sur des points lat/lon.
  if (fgeom) {
    const gattrs = fields.filter((f) => f !== fgeom).slice(0, 8);
    const features = result.records.map((rec) => {
      const geometry = versGeometrie(rec[fgeom]);
      if (!geometry) return null;
      const props = {};
      for (const a of gattrs) props[a] = rec[a] ?? '';
      return { type: 'Feature', geometry, properties: props };
    }).filter(Boolean);
    if (features.length) {
      const label = fields.find((f) => /^(nom|name|titre|libelle)/i.test(f)) || gattrs[0];
      return NextResponse.json({
        geojson: { type: 'FeatureCollection', features },
        attrs: gattrs, label, titre, total: result.total,
      });
    }
  }
  if (!flat || !flon) return NextResponse.json({ points: [], attrs: [], titre });
  const attrs = fields.filter((f) => f !== flat && f !== flon).slice(0, 8);
  const label = fields.find((f) => /^(nom|name|titre|libelle)/i.test(f)) || attrs[0];

  const points = result.records
    .map((rec) => {
      const lat = parseFloat(rec[flat]);
      const lon = parseFloat(rec[flon]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      const props = {};
      for (const a of attrs) props[a] = rec[a] ?? '';
      return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6, props };
    })
    .filter(Boolean);
  return NextResponse.json({ points, attrs, label, titre, total: result.total });
}
