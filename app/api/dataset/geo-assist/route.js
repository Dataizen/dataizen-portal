import { NextResponse } from 'next/server';
import { getSession } from '../../../../lib/session';
import { detectGeo } from '../../../../lib/geonorm';

// Assistant geo au depot (volet A). Deux actions :
//  - detect  : diagnostic faisant autorite sur le fichier complet (CRS, geometries, precision).
//  - preview : produit la version web (WGS84, reparee, simplifiee, arrondie) via mapshaper et
//              renvoie les metriques avant/apres + un petit apercu SVG. Ne stocke rien.
// Le choix de l'utilisateur (opt-in + niveau de simplification) est ensuite porte par le
// formulaire de depot en extras du jeu, honores par la chaine CKAN (volet B).
export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BYTES = 80 * 1024 * 1024; // garde-fou : 80 Mo de GeoJSON en entree

function buildCommand({ fromEpsg, simplify, precision, svg }) {
  const p = ['-i in.geojson'];
  p.push(fromEpsg && fromEpsg !== 4326 ? `-proj from=EPSG:${fromEpsg} crs=EPSG:4326` : '-proj crs=EPSG:4326');
  p.push('-clean');
  if (simplify) p.push(`-simplify ${simplify} keep-shapes`);
  if (svg) p.push('-style fill=#5eead4 stroke=#0d1421 stroke-width=0.6 -o format=svg out.svg');
  else p.push(`-o precision=${precision} format=geojson out.geojson`);
  return p.join(' ');
}

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'connexion requise' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { action = 'detect', geojson, simplify = '8%', fromEpsg, withSvg } = body;
  if (typeof geojson !== 'string' || !geojson.length) {
    return NextResponse.json({ error: 'geojson manquant' }, { status: 400 });
  }
  if (geojson.length > MAX_BYTES) {
    return NextResponse.json({ error: 'fichier trop volumineux pour l\'apercu (80 Mo max)' }, { status: 413 });
  }

  let fc;
  try { fc = JSON.parse(geojson); } catch {
    return NextResponse.json({ error: 'GeoJSON invalide (parse)' }, { status: 400 });
  }
  if (!fc || fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    return NextResponse.json({ error: 'attendu : FeatureCollection GeoJSON' }, { status: 400 });
  }

  const detection = detectGeo(fc);

  if (action === 'detect') {
    return NextResponse.json({ detection });
  }

  // preview : CRS source = force, sinon declare, sinon infere.
  const src = fromEpsg || detection.crs.declaredEpsg || detection.crs.inferred?.epsg;
  if (!src) {
    return NextResponse.json({ detection,
      error: 'CRS source indeterminable : precisez-le (ex. 3857, 2154).' }, { status: 422 });
  }

  let mapshaper;
  try { mapshaper = (await import('mapshaper')).default; } catch {
    return NextResponse.json({ detection, error: 'moteur de normalisation indisponible' }, { status: 501 });
  }

  const input = { 'in.geojson': Buffer.from(geojson) };
  try {
    const webOut = await mapshaper.applyCommands(
      buildCommand({ fromEpsg: src, simplify, precision: 0.00001 }), input);
    const web = webOut['out.geojson'];
    const afterFc = JSON.parse(web);
    const after = detectGeo(afterFc);

    let svg = null;
    if (withSvg) {
      const svgOut = await mapshaper.applyCommands(
        buildCommand({ fromEpsg: src, simplify, svg: true }), input);
      const b = svgOut['out.svg'];
      if (b && b.length < 400 * 1024) svg = b.toString('utf8');
    }

    const beforeBytes = Buffer.byteLength(geojson);
    const webBytes = web.length;
    return NextResponse.json({
      detection,
      fromEpsg: src,
      before: { bytes: beforeBytes, features: detection.features, vertices: detection.vertices, crs: detection.crs.epsg },
      web: {
        bytes: webBytes, features: after.features, vertices: after.vertices, crs: after.crs.epsg,
        reductionPct: Math.round((1 - webBytes / beforeBytes) * 100),
        vertexReductionPct: detection.vertices ? Math.round((1 - after.vertices / detection.vertices) * 100) : 0,
      },
      settings: { simplify, precision: 0.00001 },
      svg,
    });
  } catch (e) {
    return NextResponse.json({ detection, error: `echec normalisation : ${String(e?.message || e)}` }, { status: 500 });
  }
}
