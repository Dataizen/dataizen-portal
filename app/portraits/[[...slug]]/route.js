// Proxy de l'app « portraits de territoires » sous la route /portraits de l'instance.
// Le generateur vit dans un service separe (dtz-portraits, FastAPI) joignable sur le
// reseau docker interne. Ce handler :
//   - lit le drapeau par instance au runtime (PORTAL_APPS doit contenir `portraits`),
//     sinon 404 : l'app n'est exposee que sur les instances ou elle est activee ;
//   - retire le prefixe /portraits et relaie le reste a dtz-portraits (qui emet ses
//     liens avec le meme prefixe via PORTRAITS_BASE, et des URLs de cartes relatives).
// force-dynamic : env et requete lus au runtime (meme image pour toutes les instances).
import { notFound } from 'next/navigation';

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
