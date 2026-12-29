// Proxy de l'app « portraits de territoires » sous la route /portraits de l'instance.
// Le generateur vit dans un service separe (dtz-portraits, FastAPI) joignable sur le
// reseau docker interne. Ce handler :
//   - lit le drapeau par instance au runtime (PORTAL_APPS doit contenir `portraits`),
//     sinon 404 : l'app n'est exposee que sur les instances ou elle est activee ;
//   - retire le prefixe /portraits et relaie le reste a dtz-portraits (qui emet ses
//     liens avec le meme prefixe via PORTRAITS_BASE, et des URLs de cartes relatives).
// force-dynamic : env et requete lus au runtime (meme image pour toutes les instances).
import { notFound } from 'next/navigation';
import { usageEnabled, recordEvent } from '../../../lib/usage-db';
import { gardeApplication } from '../../../lib/app-access';

export const dynamic = 'force-dynamic';

const UPSTREAM = process.env.PORTRAITS_INTERNAL_URL || 'http://dtz-portraits:8000';

function portraitsActif() {
  return (process.env.PORTAL_APPS || '')
    .split(',')
    .map((s) => s.trim())
    .includes('portraits');
}

async function relayer(request, slug) {
  if (!portraitsActif()) notFound();

  // Accès par groupe, réglé dans le back-office (collection applications, slug portraits).
  // Public par défaut. Restreint : visiteur non connecté redirigé vers le login (sur le
  // chemin demandé), connecté hors groupe 404. Appliqué avant tout relais à l'amont.
  const { autorise, connecte } = await gardeApplication('portraits');
  if (!autorise) {
    if (!connecte) {
      const retour = new URL(request.url).pathname;
      return Response.redirect(new URL(`/api/auth/login?returnTo=${retour}`, request.url), 302);
    }
    notFound();
  }

  const chemin = (slug || []).map(encodeURIComponent).join('/');
  const { search } = new URL(request.url);
  const cible = `${UPSTREAM}/${chemin}${search}`;

  const init = { method: request.method, redirect: 'manual' };
  const ctype = request.headers.get('content-type');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
    if (ctype) init.headers = { 'content-type': ctype };
  }

  const amont = await fetch(cible, init);

  // On recopie les en-tetes utiles (type, piece jointe PDF, cache) en retirant ceux
  // qui ne valent plus apres decompression/retransmission par fetch.
  const entetes = new Headers(amont.headers);
  entetes.delete('content-encoding');
  entetes.delete('content-length');
  entetes.delete('transfer-encoding');

  // Suivi d'usage anonyme : on ne compte que les navigations de PAGE (reponse HTML sur un
  // GET reussi), pas les images de cartes, PDF ni appels d'etat. Sans ce traceur serveur,
  // les portraits (servis par le proxy, hors layout Next) resteraient invisibles dans les
  // stats. Respecte DNT / GPC. Fire-and-forget : le suivi ne doit jamais retarder ni casser
  // la navigation. Aucune donnee personnelle (ni IP, ni identifiant, ni cookie).
  try {
    const dnt = request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1';
    const html = (amont.headers.get('content-type') || '').includes('text/html');
    if (!dnt && html && request.method === 'GET' && amont.status < 400 && usageEnabled()) {
      recordEvent({ type: 'page', chemin: '/portraits' + (chemin ? '/' + chemin : '') }).catch(() => {});
    }
  } catch { /* silencieux */ }

  return new Response(amont.body, { status: amont.status, headers: entetes });
}

export async function GET(request, { params }) {
  const { slug } = await params;
  return relayer(request, slug);
}

export async function POST(request, { params }) {
  const { slug } = await params;
  return relayer(request, slug);
}
