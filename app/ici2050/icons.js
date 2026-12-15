'use client';
// Pictos simples (ligne, currentColor) pour les thèmes ICI 2050.
// currentColor : l'icône suit la couleur du texte de l'onglet (gris inactif,
// blanc quand l'onglet est sélectionné sur fond bleu).
import React from 'react';

const PICTOS = {
  population: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5c0-3.2 2.4-5 5.5-5s5.5 1.8 5.5 5" />
      <circle cx="16.6" cy="9.5" r="2.3" />
      <path d="M15.2 14.9c2.8.2 4.8 1.8 4.8 4.6" />
    </>
  ),
  revenus: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M15 9.2c-.9-.9-2-1.3-3.1-1.3-2.3 0-3.8 1.8-3.8 4.1s1.5 4.1 3.8 4.1c1.1 0 2.2-.4 3.1-1.3" />
      <path d="M7.4 11.2h5M7.4 13.1h4.2" />
    </>
  ),
  emplois: (
    <>
      <rect x="3.5" y="8" width="17" height="11.5" rx="2" />
      <path d="M9 8V6.6c0-1 .7-1.6 1.6-1.6h2.8c.9 0 1.6.6 1.6 1.6V8" />
      <path d="M3.5 13h17" />
    </>
  ),
  logements: (
    <>
      <path d="M4 11.2 12 4l8 7.2" />
      <path d="M6 10.2V20h12v-9.8" />
      <path d="M10.3 20v-5.2h3.4V20" />
    </>
  ),
  mobilites: (
    <>
      <path d="M6 11l1.4-2.5c.2-.4.6-.6 1.1-.6h7c.5 0 .9.2 1.1.6L19 11" />
      <path d="M4.5 11h15c.8 0 1.3.5 1.3 1.3V15H3.2v-2.7C3.2 11.5 3.8 11 4.5 11Z" />
      <circle cx="8" cy="15.5" r="1.6" />
      <circle cx="16" cy="15.5" r="1.6" />
    </>
  ),
  artificialisation: (
    <>
      <path d="M3 20h18" />
      <rect x="4.5" y="10" width="6" height="10" rx=".5" />
      <rect x="12" y="5.5" width="7" height="14.5" rx=".5" />
      <path d="M6.6 13h1.8M6.6 16h1.8M14.3 9h2.4M14.3 12.5h2.4M14.3 16h2.4" />
    </>
  ),
  energie: <path d="M13 2.5 5.5 13.2H11l-1 8.3L18.5 10H13l.9-7.5Z" />,
  armatures: (
    <>
      <circle cx="12" cy="5" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="12" cy="19" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="M12 7 6.2 17M12 7v10M12 7 17.8 17" />
    </>
  ),
  lycees: (
    <>
      <path d="M12 5 3 9l9 4 9-4-9-4Z" />
      <path d="M7 11.2V15c0 1.5 2.2 2.6 5 2.6s5-1.1 5-2.6v-3.8" />
      <path d="M21 9v4" />
    </>
  ),
  dechets: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V5.6c0-.6.4-1 1-1h3c.6 0 1 .4 1 1V7" />
      <path d="M6 7l1 12.5c0 .6.5 1 1 1h8c.5 0 1-.4 1-1L18 7" />
      <path d="M10 10.5v7M14 10.5v7" />
    </>
  ),
  eau: <path d="M12 3.2c0 0-6.5 7.2-6.5 11.3a6.5 6.5 0 0 0 13 0C18.5 10.4 12 3.2 12 3.2Z" />,
};

export function ThemeIcon({ id, size = 22, emoji }) {
  const inner = PICTOS[id];
  if (!inner) {
    if (emoji) return <span className="tpic tpic-emoji" aria-hidden="true" style={{ fontSize: size - 4, lineHeight: 1 }}>{emoji}</span>;
    return <span className="tpic tpic-fallback" aria-hidden="true" />;
  }
  return (
    <svg className="tpic" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {inner}
    </svg>
  );
}
