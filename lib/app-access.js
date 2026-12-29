// Garde d'accès à une application d'instance (route plein écran ou proxy), selon le
// réglage « Accès » de la collection « applications » du back-office : public par défaut,
// ou réservé aux membres d'un groupe Keycloak. L'activation reste pilotée par le drapeau
// PORTAL_APPS ; cette garde ajoute le contrôle par groupe, réglable par un admin
// d'instance sans toucher au code ni à l'env. Réutilise accesPage (admin ou membre).
import { getSession, accesPage } from './session';
import { getApplicationAcces } from './directus';

// Renvoie { autorise, connecte, restreint }.
// - app non configurée ou publique : autorise=true, restreint=false (comportement
//   historique, aucun appel de session supplémentaire quand c'est public).
// - restreinte : autorise = admin OU membre d'un des groupes ; connecte = session présente
//   (pour choisir entre redirection login et 404 côté appelant).
export async function gardeApplication(slug) {
  const { acces, groupes } = await getApplicationAcces(slug);
  if (acces !== 'groupe' || !groupes.length) {
    return { autorise: true, connecte: null, restreint: false };
  }
  const session = await getSession();
  return { autorise: accesPage(session, groupes), connecte: !!session, restreint: true };
}
