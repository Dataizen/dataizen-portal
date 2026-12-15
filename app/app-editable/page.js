// Route /app-editable : la MÊME application ICI 2050 (moteur ProtoApp), mais peuplée par
// le back-office Payload (collections application territoriale) au lieu de config.js.
// /app et /ici2050 restent le modèle statique de référence, intacts.
// Drapeau par instance identique à /app (clé app-ici2050). Repli statique si Payload KO.
// ?preview=questions&id=<id> : cible de l'aperçu live Payload (iframe), focalisée sur la vue.
import { notFound } from 'next/navigation';
import ProtoApp from '../ici2050/ProtoApp';
import AppEditableClient from './AppEditableClient';
import { buildConfigFromPayload } from './adapter';

export const dynamic = 'force-dynamic';

function appActive(key) {
  return (process.env.PORTAL_APPS || '').split(',').map((s) => s.trim()).includes(key);
}

export const metadata = {
  title: 'ICI 2050 · application éditable (back-office)',
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }) {
  if (!appActive('app-ici2050')) notFound();
  const sp = (await searchParams) || {};
  const preview = sp.preview === 'questions';
  const previewId = sp.id || null;

  let built = null;
  try {
    built = await buildConfigFromPayload({ stableIds: preview });
    if (!built || !built.config || !built.config.TH || !built.config.TH.length) built = null;
  } catch (e) {
    built = null; // Payload indisponible : repli sur la config statique du moteur.
  }
  if (!built) return <ProtoApp config={null} />;

  return (
    <AppEditableClient
      config={built.config}
      codeById={built.codeById}
      themeLocator={built.themeLocator}
      preview={preview}
      previewId={previewId}
    />
  );
}
