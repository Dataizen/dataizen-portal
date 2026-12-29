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

// Filtre les chemins de groupes demandés pour poser une restriction, selon qui agit.
// `demandes` : chemins souhaités. `tousChemins` : chemins de groupes valides de
// l'instance. Un admin peut réserver à n'importe quel groupe de l'instance ; un
// déposant (non-admin) uniquement aux groupes dont il est lui-même membre, pour qu'il
// ne puisse pas enfermer la donnée dans un groupe auquel il n'a pas accès. Renvoie la
// liste dédupliquée des chemins retenus (au plus 20).
export function filtrerCheminsGroupes(session, admin, demandes, tousChemins) {
  const valides = new Set(Array.isArray(tousChemins) ? tousChemins : []);
  const miens = (session && Array.isArray(session.groups)) ? session.groups : [];
  const liste = Array.isArray(demandes) ? demandes
    : String(demandes || '').split(',').map((s) => s.trim());
  const retenus = [];
  for (const c of liste) {
    if (!c || retenus.includes(c)) continue;
    if (!valides.has(c)) continue;
    if (!admin && !miens.includes(c)) continue;
    retenus.push(c);
  }
  return retenus.slice(0, 20);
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
