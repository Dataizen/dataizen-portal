'use client';
// Bouton « Demander l'accès » sur la fiche d'un jeu restreint verrouillé.
// Notifie les admins de l'instance (route gardée /api/dataset/request-access).
import { useState } from 'react';
import { useT } from './I18nProvider';

export default function DemanderAcces({ dataset, connecte }) {
  const t = useT();
  const [etat, setEtat] = useState('idle'); // idle | envoi | envoye | erreur
  const [message, setMessage] = useState('');

  async function demander() {
    setEtat('envoi');
    try {
      const r = await fetch('/api/dataset/request-access', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataset, message }),
      });
      setEtat(r.ok ? 'envoye' : 'erreur');
    } catch { setEtat('erreur'); }
  }

  if (!connecte) {
    return <p className="meta"><a href="/api/auth/login">{t('dataset.requestAccessLogin')}</a></p>;
  }
  if (etat === 'envoye') {
    return <p className="meta">✔ {t('dataset.requestAccessSent')}</p>;
  }
  return (
    <div>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value.slice(0, 1000))}
        rows={2}
        style={{ width: '100%', maxWidth: 480, display: 'block', marginBottom: '.4rem' }}
        placeholder={t('dataset.requestAccess')}
      />
      <button className="bouton-admin" onClick={demander} disabled={etat === 'envoi'}>
        {etat === 'envoi' ? t('dataset.requestAccessSending') : t('dataset.requestAccess')}
      </button>
      {etat === 'erreur' && <span className="meta"> {t('dataset.requestAccessError')}</span>}
    </div>
  );
}
