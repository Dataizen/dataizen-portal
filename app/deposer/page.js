import { listOrganizations, listLicenses, listDeposits } from '../../lib/ckan';
import { getSession, isAdmin } from '../../lib/session';
import { getGroupes } from '../../lib/directus';
import { METADATA_FIELDS } from '../../lib/metadata';
import DepositForm from '../../components/DepositForm';
import { getLang, translate, LANGS } from '../../lib/i18n';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function Deposer() {
  const ck = (await cookies()).get('dtz_lang')?.value;
  const lang = ck && LANGS.includes(ck) ? ck : getLang();
  const t = (k, v) => translate(lang, k, v);
  const session = await getSession();
  if (!session) {
    return (
      <div>
        <h1>{t('deposit.title')}</h1>
        <p><a className="bouton-admin" href="/api/auth/login">{t('deposit.login_cta')}</a> {t('deposit.login_after')}</p>
      </div>
    );
  }
  const admin = isAdmin(session);
  const instanceOrg = process.env.INSTANCE_NAME || 'dataizen';
  const [organizations, licenses, depots, tousGroupes] = await Promise.all([
    admin ? listOrganizations() : Promise.resolve([]),
    listLicenses(),
    listDeposits({ email: session.email, admin, org: instanceOrg }),
    getGroupes(),
  ]);
  // Groupes proposables : tous pour un admin ; seulement les siens pour un déposant.
  const miens = Array.isArray(session?.groups) ? session.groups : [];
  const groupesDispo = admin ? tousGroupes : tousGroupes.filter((g) => miens.includes(g.chemin));

  return (
    <div>
      <h1>{t('deposit.title')}</h1>
      <p className="meta">
        {t('deposit.intro_before')} <strong>{t('deposit.intro_draft')}</strong>{t('deposit.intro_after')}{' '}
        {admin ? t('deposit.intro_admin') : t('deposit.intro_user')} {t('deposit.intro_end')}
      </p>
      <DepositForm
        admin={admin}
        organizations={organizations}
        instanceOrg={instanceOrg}
        licenses={licenses}
        fields={METADATA_FIELDS}
        depositor={{ name: session.name, email: session.email }}
        groupesDispo={groupesDispo}
      />

      {depots.length > 0 && (
        <section className="carte" style={{ marginTop: '1.5rem' }}>
          <h2>{admin ? t('deposit.list_admin') : t('deposit.list_mine')}</h2>
          <ul className="liste-depots">
            {depots.map((d) => (
              <li key={d.name}>
                <a href={`/dataset/${d.name}`}>{d.title}</a>{' '}
                <span className={`badge ${d.private ? 'perime' : ''}`}>
                  {d.private ? t('deposit.badge_draft') : t('deposit.badge_published')}
                </span>
                {admin && d.private && <span className="meta">{t('deposit.to_publish')}</span>}
                {admin && d.depose_par && <span className="meta">{t('deposit.deposited_by', { n: d.depose_par })}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
