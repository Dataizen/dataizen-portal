import { NextResponse } from 'next/server';
import { getSession, isAdmin } from '../../../../lib/session';

// (Re)génère la version web (WGS84, réparée, simplifiée) d'une ressource GeoJSON source
// APRÈS le dépôt, depuis la fiche du jeu. Réservé à un administrateur ou au déposant.
// Remplace la version web existante dérivée de cette source, puis enfile l'action CKAN
// dtz_geo_derive_web (même moteur mapshaper que l'assistant du dépôt). La source reste
// inchangée.
export const runtime = 'nodejs';

const CKAN = process.env.CKAN_INTERNAL_URL || 'http://ckan:5000';

async function ckan(action, payload) {
  const r = await fetch(`${CKAN}/api/3/action/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: process.env.CKAN_EDIT_TOKEN },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  return { ok: r.ok, body: await r.json().catch(() => ({})) };
}

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'connexion requise' }, { status: 401 });

  const { name, resourceId, simplify, replace = true } = await request.json().catch(() => ({}));
  if (!/^[a-z0-9][a-z0-9_-]{0,110}$/.test(name || '')) {
    return NextResponse.json({ error: 'nom invalide' }, { status: 400 });
  }
  if (!resourceId || typeof resourceId !== 'string') {
    return NextResponse.json({ error: 'ressource manquante' }, { status: 400 });
  }
  const lvl = /^(4|8|12)%$/.test(String(simplify || '')) ? simplify : '8%';

  // Autorisation portail (le jeton CKAN est sysadmin, donc on gate ici) : admin OU déposant.
  const show = await ckan('package_show', { id: name });
  if (!show.ok || !show.body.success) {
    return NextResponse.json({ error: 'jeu introuvable' }, { status: 404 });
  }
  const pkg = show.body.result;
  const extras = pkg.extras || [];
  const deposePar = (extras.find((e) => e.key === 'depose_par') || {}).value;
  const owner = deposePar && session.email && deposePar.toLowerCase() === session.email.toLowerCase();
  if (!isAdmin(session) && !owner) {
    return NextResponse.json({ error: 'réservé à un administrateur ou au déposant' }, { status: 403 });
  }

  const resources = pkg.resources || [];
  const src = resources.find((r) => r.id === resourceId);
  if (!src) return NextResponse.json({ error: 'ressource introuvable dans ce jeu' }, { status: 404 });
  if (src.geo_role === 'web') {
    return NextResponse.json({ error: 'cette ressource est déjà une version web' }, { status: 400 });
  }
  const fmt = (src.format || '').toLowerCase();
  if (!['geojson', 'json'].includes(fmt)) {
    return NextResponse.json({ error: 'ressource non GeoJSON' }, { status: 400 });
  }

  // Remplacement : on retire les versions web déjà dérivées de cette source, pour ne pas
  // empiler des doublons « (web) » (l'action CKAN crée toujours une nouvelle ressource).
  let removed = 0;
  if (replace) {
    for (const r of resources) {
      if (r.geo_role === 'web' && r.geo_source === resourceId) {
        const del = await ckan('resource_delete', { id: r.id });
        if (del.ok && del.body.success) removed += 1;
      }
    }
  }

  // Le job CKAN marque la source `geo_role=source` après la 1re dérivation, et son garde
  // (« si geo_role défini -> skip ») bloquerait toute RE-génération. On neutralise ce
  // marquage avant de ré-enfiler, pour que l'action re-produise bien la version web.
  if (src.geo_role) await ckan('resource_patch', { id: resourceId, geo_role: '' });

  const res = await ckan('dtz_geo_derive_web', { resource_id: resourceId, simplify: lvl });
  if (!res.ok || !res.body.success) {
    return NextResponse.json({ error: `échec : ${JSON.stringify(res.body.error || res.body)}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true, removed, simplify: lvl, ...res.body.result });
}
