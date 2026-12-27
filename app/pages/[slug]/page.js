import { getPage, getPagePreview, renderContent, renderBlocs, getThematiques } from '../../../lib/directus';
import { getSession, isAdmin, accesPage } from '../../../lib/session';
import { assetUrl } from '../../../lib/themes';
import { notFound, redirect } from 'next/navigation';
import RapportLayout from '../../../components/RapportLayout';
import { t } from '../../../lib/i18n';

export const dynamic = 'force-dynamic';

export default async function PageEditoriale({ params }) {
  const { slug } = await params;
  // L'ancienne page « aide » (contenu repris de Directus, lien « Aide : construire le
  // portail » du pied de page) est remplacée par l'aide intégrée et illustrée du
  // back-office : on y redirige (connexion SSO demandée si besoin).
  const admin = process.env.NEXT_PUBLIC_ADMIN_URL || '';
  if (slug === 'aide' && admin) redirect(`${admin.replace(/\/$/, '')}/admin/aide`);
  let page = await getPage(slug);
  const session = await getSession();
  const estAdmin = !!(session && isAdmin(session));
  // Page publiée mais « réservée aux admins » : 404 pour tout non-admin.
  if (page && page.admin_seulement && !estAdmin) notFound();
  // Page réservée à des groupes : 404 pour qui n'est ni admin ni membre d'un groupe.
  if (page && Array.isArray(page.groupes) && page.groupes.length) {
    const chemins = page.groupes.map((g) => (g && typeof g === 'object' ? g.chemin : null)).filter(Boolean);
    if (!accesPage(session, chemins)) notFound();
  }
  // Aperçu Directus (oeil) d'un brouillon : si la page publiée n'existe pas mais
  // qu'un admin est connecté (aperçu depuis l'iframe même domaine), on rend le
  // brouillon avec un bandeau. Un visiteur non connecté garde un 404.
  let apercu = false;
  if (!page && estAdmin) {
    page = await getPagePreview(slug);
    apercu = !!page;
  }
  if (!page) notFound();

  // Modèle « rapport » : si le contenu est un JSON à sections, on rend la mise
  // en page dédiée (fil d'Ariane, pagination, 2 colonnes texte / visualisation).
  let rapport = null;
  try {
    const j = JSON.parse(page.content);
    if (j && Array.isArray(j.sections)) rapport = j;
  } catch { /* contenu HTML classique */ }
  const bandeauApercu = apercu ? (
    <div className="dtz-apercu" role="status">{t('page.previewBanner')}</div>
  ) : null;
  if (rapport) {
    return (
      <article className="carte page-editoriale page-rapport">
        {bandeauApercu}
        <RapportLayout title={page.title} intro={rapport.intro || []} sections={rapport.sections}
                       parent={{ title: t('page.reportsParent'), slug: 'rapports-analyse' }} />
      </article>
    );
  }
  // bannière : image de la page, sinon dégradé aux couleurs de la thématique
  const thematiques = await getThematiques();
  const th = thematiques.find((x) => x.slug === slug);
  const img = assetUrl(page.image);
  const hex = th?.couleur && /^#[0-9a-fA-F]{6}$/.test(th.couleur) ? th.couleur : null;
  const fond = img
    ? { backgroundImage: `linear-gradient(100deg, ${hex ? hex + 'e6' : 'rgba(29,58,95,0.85)'} 0%, transparent 72%), url(${img})` }
    : hex
      ? { background: `linear-gradient(115deg, ${hex} 0%, ${hex}b3 55%, ${hex}66 100%)` }
      : { background: 'linear-gradient(115deg, var(--bleu), var(--bleu-clair))' };
  return (
    <article className="carte page-editoriale">
      {bandeauApercu}
      <div className="banniere" style={fond}>
        <h1>{th?.icone && <span aria-hidden="true">{th.icone} </span>}{page.title}</h1>
      </div>
      {/* constructeur par blocs si la page en a ; sinon contenu classique (compat).
          En mode blocs, renderBlocs insère les points « ＋ Ajouter un bloc ici »
          (visibles seulement dans l'éditeur) entre les blocs. */}
      <div dangerouslySetInnerHTML={{
        __html: page.blocs?.length ? await renderBlocs(page.blocs, page.id) : renderContent(page.content),
      }} />
      {page.custom_js && (
        // JS de la page, écrit par l'admin dans Directus (champ custom_js) :
        // permet une mini-appli ou une interaction sans toucher au portail
        <script dangerouslySetInnerHTML={{ __html: page.custom_js }} />
      )}
    </article>
  );
}
