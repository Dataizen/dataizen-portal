'use client';
// Identifiant de ressource CKAN affiché sur la fiche, avec un bouton « Copier »
// (utile pour le sélecteur de jeu de données du back-office, l'API, les graphiques).
import { useState } from 'react';
import { useT } from './I18nProvider';

export default function CopierId({ id }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(id);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = id; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setOk(true);
    setTimeout(() => setOk(false), 2000);
  };
  return (
    <p className="meta dtz-res-id">
      {t('dataset.resourceId')} : <code>{id}</code>{' '}
      <button type="button" className="bouton-lien" onClick={copier}
              aria-label={t('dataset.copyResourceId')}>
        {ok ? t('dataset.copied') : t('dataset.copy')}
      </button>
      <span className="visually-hidden" role="status">{ok ? t('dataset.copied') : ''}</span>
    </p>
  );
}
