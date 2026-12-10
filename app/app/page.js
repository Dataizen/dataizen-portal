// Alias de route `/app` pour l'application ICI 2050 (prototype branché sur données réelles).
// Rend le même composant que /ici2050 ; sert d'URL de prévisualisation sur l'instance ici2050
// (ex. https://ici2050.core.dataizen.eu/app) en attendant l'industrialisation Payload + CKAN.
import ProtoApp from '../ici2050/ProtoApp';

export const metadata = {
  title: 'ICI 2050 · application territoriale',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ProtoApp />;
}
