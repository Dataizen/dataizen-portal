// Detection et controle de sante d'un GeoJSON, pour l'assistant de depot.
// Isomorphe (navigateur + serveur), aucune dependance : on l'exécute cote client
// pour un retour immediat, et cote serveur pour la version faisant autorite.
// Miroir de tools/geo-normalizer/src/detect.mjs (dataizen-services) : garder en phase.

const KNOWN_CRS = {
  4326: 'WGS84 (lon/lat)',
  3857: 'Web Mercator',
  2154: 'RGF93 / Lambert-93 (France)',
  27572: 'NTF / Lambert II etendu (France, ancien)',
  3763: 'ETRS89 / PT-TM06 (Portugal)',
};

export function parseCrsMember(fc) {
  const name = fc?.crs?.properties?.name;
  if (!name || typeof name !== 'string') return null;
  if (/CRS84/i.test(name)) return 4326;
  const m = name.match(/EPSG\D*?(\d{4,6})/i);
  return m ? parseInt(m[1], 10) : null;
}

function eachPosition(coords, cb) {
  if (!Array.isArray(coords)) return;
  if (typeof coords[0] === 'number') { cb(coords[0], coords[1]); return; }
  for (const c of coords) eachPosition(c, cb);
}

export function inferCrsFromBounds(minX, minY, maxX, maxY) {
  const within = (lo, hi, a, b) => a >= lo && b <= hi;
  if (within(-180, 180, minX, maxX) && within(-90, 90, minY, maxY)) {
    return { epsg: 4326, confidence: 'haute' };
  }
  if (within(-2.004e7, 2.004e7, minX, maxX) && within(-2.004e7, 2.004e7, minY, maxY) &&
      (Math.abs(maxX) > 180 || Math.abs(maxY) > 90)) {
    if (minX > 0 && maxX < 1.3e6 && minY > 5.9e6 && maxY < 7.25e6) {
      return { epsg: 2154, confidence: 'moyenne' };
    }
    return { epsg: 3857, confidence: 'moyenne' };
  }
  return null;
}

function decimals(n) {
  const s = String(n);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

const CODE_HINTS = ['code', 'code_insee', 'insee', 'code_scot', 'code_tsf', 'code_dat', 'siren'];

// Renvoie un diagnostic structure. Les `issues` portent un `code` (pour localiser cote UI)
// et un `msg` de secours en francais.
export function detectGeo(fc, opts = {}) {
  const issues = [];
  const features = fc?.features || [];
  const n = features.length;
  const declared = parseCrsMember(fc);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let maxDec = 0, nullGeom = 0, vertices = 0;
  const geomTypes = new Set();

  for (const f of features) {
    const g = f?.geometry;
    if (!g?.coordinates) { nullGeom++; continue; }
    geomTypes.add(g.type);
    eachPosition(g.coordinates, (x, y) => {
      if (typeof x !== 'number' || typeof y !== 'number') return;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      const d = Math.max(decimals(x), decimals(y));
      if (d > maxDec) maxDec = d;
      vertices++;
    });
  }

  const bounds = Number.isFinite(minX) ? [minX, minY, maxX, maxY] : null;
  const inferred = bounds ? inferCrsFromBounds(minX, minY, maxX, maxY) : null;
  const epsg = declared || inferred?.epsg || null;
  const crs = {
    declaredEpsg: declared,
    inferred,
    epsg,
    isWgs84: epsg === 4326,
    name: KNOWN_CRS[epsg] || null,
    needsConfirm: !declared && !!inferred,
  };

  if (epsg && epsg !== 4326) {
    issues.push({ level: 'bloquant', code: 'crs_non_wgs84',
      msg: `CRS ${epsg} (${crs.name || 'inconnu'}) : le GeoJSON doit etre en WGS84. Reprojection necessaire.` });
  }
  if (!epsg) {
    issues.push({ level: 'avertissement', code: 'crs_inconnu',
      msg: "CRS indeterminable : a confirmer." });
  }
  if (fc?.crs) {
    issues.push({ level: 'info', code: 'crs_member_present',
      msg: 'Membre `crs` present (non conforme RFC 7946, retire en sortie).' });
  }
  if (nullGeom > 0) {
    issues.push({ level: 'avertissement', code: 'geom_nulle', msg: `${nullGeom} objet(s) sans geometrie.` });
  }
  if (maxDec > 7) {
    issues.push({ level: 'avertissement', code: 'precision_excessive',
      msg: `Precision jusqu'a ${maxDec} decimales : arrondi recommande.` });
  }

  const codeProps = opts.codeProps || CODE_HINTS.filter((k) =>
    features[0]?.properties && k in features[0].properties);
  const emptyCodes = {};
  for (const k of codeProps) {
    const bad = features.filter((f) => {
      const v = f?.properties ? f.properties[k] : undefined;
      return v === '' || v === null || v === undefined;
    }).length;
    if (bad > 0) emptyCodes[k] = bad;
  }
  if (Object.keys(emptyCodes).length) {
    issues.push({ level: 'avertissement', code: 'code_vide',
      msg: `Codes vides : ${Object.entries(emptyCodes).map(([k, v]) => `${k}=${v}`).join(', ')}.` });
  }

  return {
    features: n,
    geometryTypes: [...geomTypes],
    nullGeometries: nullGeom,
    vertices,
    bounds,
    maxDecimals: maxDec,
    emptyCodes,
    crs,
    issues,
    ok: issues.every((i) => i.level === 'info'),
    // Vrai si une normalisation web apporterait quelque chose.
    normalizable: issues.some((i) => i.level === 'bloquant' || i.level === 'avertissement'),
  };
}

export { KNOWN_CRS };
