// Route front de l'application ICI 2050.
// Re-dérivation React native du prototype : composants pilotés par la config
// (config.js = futur contenu Payload) et la géométrie / les valeurs (geo.js =
// futurs contours et datastore CKAN). Données et contours fictifs à ce stade.
import { notFound } from 'next/navigation';
import ProtoApp from './ProtoApp';

// Drapeau par instance : la route (et /app via la reecriture) n'existe que si
// l'app ici2050 est activee pour l'instance. PORTAL_APPS est une liste separee
// par des virgules, injectee par ansible depuis la cle `apps` du yaml d'instance.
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

export default function Page() {
  if (!appActive('ici2050')) notFound();
  return <ProtoApp />;
}
