// Route /app-editable : la MÊME application ICI 2050 (moteur ProtoApp), mais peuplée par
// le back-office Payload (collections application territoriale) au lieu de config.js.
// /app et /ici2050 restent le modèle statique de référence, intacts.
// Drapeau par instance identique à /app (clé app-ici2050). Repli statique si Payload KO.
import { notFound } from 'next/navigation';
import ProtoApp from '../ici2050/ProtoApp';
import { buildConfigFromPayload } from './adapter';

export const dynamic = 'force-dynamic';

function appActive(key) {
  return (process.env.PORTAL_APPS || '').split(',').map((s) => s.trim()).includes(key);
}

export const metadata = {
  title: 'ICI 2050 · application éditable (back-office)',
  robots: { index: false, follow: false },
};

export default async function Page() {
  if (!appActive('app-ici2050')) notFound();
  let config = null;
  try {
    config = await buildConfigFromPayload();
    if (!config || !config.TH || !config.TH.length) config = null;
  } catch (e) {
    config = null; // Payload indisponible : repli sur la config statique du moteur.
  }
  return <ProtoApp config={config} />;
}
