import { getSession, accesDonnees } from '../../../../lib/session';
import { groupesDataset } from '../../../../lib/ckan';

// Proxy de téléchargement GARDÉ d'une ressource. Sert les fichiers des jeux
// RESTREINTS (privés dans CKAN) à un membre autorisé : le portail récupère le
// fichier avec le token de service après contrôle du groupe du jeu parent. Pour
// un jeu public, on laisse le lien direct CKAN (cette route n'est utilisée que
// pour les ressources restreintes).
export const runtime = 'nodejs';

const CKAN = process.env.CKAN_INTERNAL_URL || 'http://ckan:5000';
const TOKEN = process.env.CKAN_EDIT_TOKEN;

async function ckan(action, id) {
  const r = await fetch(`${CKAN}/api/3/action/${action}?id=${encodeURIComponent(id)}`,
    { headers: { Authorization: TOKEN }, cache: 'no-store' });
  if (!r.ok) return null;
  const d = await r.json().catch(() => null);
  return d && d.success ? d.result : null;
}

export async function GET(request) {
  const rid = new URL(request.url).searchParams.get('rid') || '';
  if (!/^[0-9a-f-]{10,40}$/i.test(rid)) return new Response('rid invalide', { status: 400 });

  const res = await ckan('resource_show', rid);
  if (!res || !res.package_id) return new Response('introuvable', { status: 404 });
  const d = await ckan('package_show', res.package_id);
  if (!d) return new Response('introuvable', { status: 404 });

  // Contrôle d'accès : jeu restreint -> membre d'un groupe autorisé, admin ou déposant.
  const groupes = groupesDataset(d);
  const deposePar = (d.extras || []).find((e) => (e.key || e.name) === 'depose_par')?.value;
  const session = await getSession();
  if (!accesDonnees(session, groupes, deposePar)) return new Response('accès refusé', { status: 403 });

  const fileUrl = res.url;
  if (!fileUrl) return new Response('pas de fichier', { status: 404 });
  // Fichier téléversé : servi par CKAN, lisible avec le token. Lien externe : tel quel.
  const up = await fetch(fileUrl, res.url_type === 'upload' ? { headers: { Authorization: TOKEN } } : {});
  if (!up.ok || !up.body) return new Response('indisponible', { status: 502 });
  const headers = new Headers();
  const ct = up.headers.get('content-type'); if (ct) headers.set('content-type', ct);
  const cl = up.headers.get('content-length'); if (cl) headers.set('content-length', cl);
  const fname = (res.name || fileUrl.split('/').pop() || 'fichier').replace(/[^\w.\-]+/g, '_');
  headers.set('content-disposition', `attachment; filename="${fname}"`);
  return new Response(up.body, { status: 200, headers });
}
