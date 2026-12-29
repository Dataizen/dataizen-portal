// Garde d'accès à une application d'instance (route plein écran ou proxy), selon le
// réglage « Accès » de la collection « applications » du back-office : public par défaut,
// ou réservé aux membres d'un groupe Keycloak. L'activation reste pilotée par le drapeau
// PORTAL_APPS ; cette garde ajoute le contrôle par groupe, réglable par un admin
// d'instance sans toucher au code ni à l'env. Réutilise accesPage (admin ou membre).
import { getSession, accesPage } from './session';
import { getAppAcces } from './directus';

// `cle` = clé PORTAL_APPS de l'app (app-ici2050, portraits…). Renvoie
// { autorise, connecte, restreint }.
// - public (ou app non configurée) : autorise=true, restreint=false, aucun appel de
//   session supplémentaire (comportement historique).
// - connectes : réservé à tout utilisateur connecté (quel que soit le groupe).
// - groupe : admin OU membre d'un des groupes autorisés.
// `connecte` (session présente) permet à l'appelant de choisir entre redirection login
// et 404.
export async function gardeApplication(cle) {
  const { acces, groupes } = await getAppAcces(cle);
  if (acces === 'public' || (acces === 'groupe' && !groupes.length)) {
    return { autorise: true, connecte: null, restreint: false };
  }
  const session = await getSession();
  const autorise = acces === 'connectes' ? !!session : accesPage(session, groupes);
  return { autorise, connecte: !!session, restreint: true };
}
