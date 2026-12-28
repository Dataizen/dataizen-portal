// Sessions signées HMAC (cookie httpOnly), sans dépendance.
// L'identité vient de Keycloak (voir app/api/auth) ; le rôle admin est décidé
// par la liste PORTAL_ADMINS de l'instance.
import crypto from 'crypto';
import { cookies } from 'next/headers';

const SECRET = process.env.PORTAL_SECRET || 'dev-secret';
export const COOKIE = 'dtz_session';

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verify(value) {
  if (!value || !value.includes('.')) return null;
  const [body, mac] = value.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (payload.exp && payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSession() {
  const jar = await cookies();
  return verify(jar.get(COOKIE)?.value);
}

export function isAdmin(session) {
  const admins = (process.env.PORTAL_ADMINS || '').split(',').map((s) => s.trim());
  return !!session && admins.includes(session.email);
}

// Vrai si l'utilisateur connecté appartient à au moins un des groupes requis
// (chemins Keycloak, ex. "/demo/partenaires"). Utilisé pour l'accès aux pages
// réservées. Sans groupe requis : non applicable (la page est publique).
export function membreDUnGroupe(session, cheminsRequis) {
  if (!Array.isArray(cheminsRequis) || cheminsRequis.length === 0) return true;
  const miens = (session && Array.isArray(session.groups)) ? session.groups : [];
  return cheminsRequis.some((c) => miens.includes(c));
}

// Accès à une page : publique (aucun groupe), ou admin, ou membre d'un des groupes.
export function accesPage(session, cheminsRequis) {
  if (!Array.isArray(cheminsRequis) || cheminsRequis.length === 0) return true;
  if (isAdmin(session)) return true;
  return membreDUnGroupe(session, cheminsRequis);
}

// Accès aux DONNÉES d'un jeu réservé à des groupes : non restreint (aucun groupe),
// ou admin, ou déposant du jeu, ou membre d'un des groupes. Sert à verrouiller la
// donnée (ressources, datastore, cartes, téléchargements) d'un dataset restreint
// tout en laissant ses métadonnées visibles.
export function accesDonnees(session, cheminsRequis, deposePar) {
  if (!Array.isArray(cheminsRequis) || cheminsRequis.length === 0) return true;
  if (isAdmin(session)) return true;
  if (deposePar && session && session.email === deposePar) return true;
  return membreDUnGroupe(session, cheminsRequis);
}
