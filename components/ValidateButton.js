'use client';
// Validation en un clic (admin). Un jeu public est publié au catalogue ; un jeu réservé
// à des groupes est validé mais reste verrouillé (fiche visible, données aux membres),
// la route ne le déverrouille pas. Le libellé et les messages s'adaptent au cas `restreint`
// pour ne pas laisser croire qu'un jeu réservé devient public.
import { useState } from 'react';

export default function ValidateButton({ name, restreint = false }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const confirmer = restreint
    ? 'Valider ce jeu ? Il restera réservé à des groupes : sa fiche sera visible au catalogue, ses données accessibles aux seuls membres autorisés.'
    : 'Valider ce jeu et le publier au catalogue ?';
  const succes = restreint ? '✔ validé, accès réservé à des groupes' : '✔ validé et publié';
  async function run() {
    if (!window.confirm(confirmer)) return;
    setBusy(true); setMsg('validation…');
    try {
      const r = await fetch('/api/dataset/validate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (r.ok) { setMsg(succes); setTimeout(() => window.location.reload(), 900); }
      else { const d = await r.json().catch(() => ({})); setMsg(d.error || 'échec'); setBusy(false); }
    } catch { setMsg('échec'); setBusy(false); }
  }
  return (
    <>
      <button className="bouton-admin" onClick={run} disabled={busy}>
        {restreint ? '✔ Valider (réservé à des groupes)' : '✔ Valider et publier'}
      </button>{' '}
      <span className="meta">{msg}</span>
    </>
  );
}
