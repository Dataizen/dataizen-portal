// Route front de l'application ICI 2050.
// Re-dérivation React native du prototype : composants pilotés par la config
// (config.js = futur contenu Payload) et la géométrie / les valeurs (geo.js =
// futurs contours et datastore CKAN). Données et contours fictifs à ce stade.
import ProtoApp from './ProtoApp';

export const metadata = {
  title: 'ICI 2050 · application territoriale',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ProtoApp />;
}
