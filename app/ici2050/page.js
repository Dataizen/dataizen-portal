// Route front de l'application ICI 2050.
// Re-dérivation React native du prototype : composants pilotés par la config
// (config.js = futur contenu Payload) et la géométrie / les valeurs (geo.js =
// futurs contours et datastore CKAN). Données et contours fictifs à ce stade.
import { notFound, redirect } from 'next/navigation';
import ProtoApp from './ProtoApp';
import { gardeApplication } from '../../lib/app-access';

// Drapeau par instance : la route (et /app via la reecriture) n'existe que si
// le module est active pour l'instance. PORTAL_APPS est une liste separee par
// des virgules, injectee par ansible depuis la cle `apps` du yaml d'instance.
// Cle de ce module : `app-ici2050` (l'application territoriale, routes /app et
// /ici2050). Le module portraits a sa propre cle `portraits` et son propre
// deploiement (portraits.code.dataizen.eu), independant de cette route.
// Absente par defaut : les instances standard renvoient 404 sur /ici2050 et /app.
// force-dynamic : l'env est lu au runtime (meme image pour toutes les instances).
export const dynamic = 'force-dynamic';

function appActive(key) {
  return (process.env.PORTAL_APPS || '')
    .split(',')
    .map((s) => s.trim())
    .includes(key);
}

export const metadata = {
  title: 'ICI 2050 · application territoriale',
  robots: { index: false, follow: false },
};

export default async function Page() {
  if (!appActive('app-ici2050')) notFound();

  // Accès par groupe, réglé dans le back-office (collection applications) par un admin
  // d'instance. Public par défaut (app non configurée = comportement historique).
  const { autorise, connecte } = await gardeApplication('app-ici2050');
  if (!autorise) {
    if (!connecte) redirect('/api/auth/login?returnTo=/ici2050');
    notFound();
  }
  return <ProtoApp />;
}
