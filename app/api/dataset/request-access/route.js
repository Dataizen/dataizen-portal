import { NextResponse } from 'next/server';
import { getSession } from '../../../../lib/session';
import { getDataset, getDatasetPrivileged, groupesDataset } from '../../../../lib/ckan';
import { notify } from '../../../../lib/notify';

// « Demander l'accès » à un jeu restreint : notifie les admins de l'instance.
// Session requise ; n'accepte que des jeux réellement restreints (avec groupes).
export const runtime = 'nodejs';

export async function POST(request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'connexion requise' }, { status: 401 });

  let body = {};
  try { body = await request.json(); } catch { /* corps vide */ }
  const dataset = String(body.dataset || '').trim();
  const message = String(body.message || '').slice(0, 1000);
  if (!/^[a-z0-9_-]{2,120}$/.test(dataset)) return NextResponse.json({ error: 'requête invalide' }, { status: 400 });

  let d = null;
  try { d = await getDataset(dataset); } catch { /* public introuvable */ }
  if (!d) d = await getDatasetPrivileged(dataset);
  const groupes = d ? groupesDataset(d) : [];
  if (!d || groupes.length === 0) return NextResponse.json({ error: 'jeu non restreint' }, { status: 400 });

  const admins = (process.env.PORTAL_ADMINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const instance = process.env.INSTANCE_NAME || '';
  const base = process.env.NEXT_PUBLIC_BASE_URL || '';
  const titre = d.title || dataset;
  await notify(
    admins,
    `Demande d'accès au jeu « ${titre} » (${instance})`,
    `${session.name || session.email} (${session.email}) demande l'accès au jeu restreint « ${titre} ».\n`
    + `Groupes autorisés : ${groupes.join(', ')}\n`
    + (message ? `Message : ${message}\n` : '')
    + (base ? `Fiche : ${base}/dataset/${dataset}\n` : ''),
  );
  return NextResponse.json({ ok: true });
}
