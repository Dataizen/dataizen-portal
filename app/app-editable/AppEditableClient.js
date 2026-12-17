'use client';
// Enveloppe client de /app-editable. En mode normal : rend ProtoApp avec la config dérivée
// de Payload. En mode aperçu (preview=questions, iframe du Live Preview Payload) : écoute le
// postMessage `payload-live-preview`, reconstruit la vue éditée (buildQuestion) et la remplace
// en place dans la config, donc ProtoApp se met à jour à la frappe sans remontage.
import { useEffect, useRef, useState } from 'react';
import ProtoApp from '../ici2050/ProtoApp';
import { buildQuestion } from './map';

export default function AppEditableClient({ config: initialConfig, codeById, themeLocator, preview, previewId }) {
  const [config, setConfig] = useState(initialConfig);
  // Dernière question focalisée (id Payload) : sert à ne naviguer que lors d'un CHANGEMENT de
  // question, pas à chaque frappe sur la même.
  const focusedPid = useRef(previewId ? String(previewId) : null);

  useEffect(() => {
    if (!preview || typeof window === 'undefined') return undefined;
    // Focalisation initiale sur la question ciblée (previewId), DANS un effet et non pendant le
    // render : Next repose le hash au moment de l'hydratation, ce qui effaçait un hash posé trop
    // tôt (l'aperçu retombait sur la 1re question du 1er thème). Posé ici, il survit ; ProtoApp
    // le lit au démarrage, ou le capte via hashchange s'il est déjà monté.
    if (previewId) {
      for (const th of (initialConfig.TH || [])) {
        const q = (th.qs || []).find((qq) => qq.pid === String(previewId));
        if (q) { try { window.location.hash = `th=${th.id}&q=${q.id}`; } catch (e) { /* noop */ } break; }
      }
    }
    // On n'accepte que les messages de l'admin (admin.<notre hôte>).
    const adminOrigin = `${window.location.protocol}//admin.${window.location.host}`;
    const onMsg = (e) => {
      if (e.origin && e.origin !== adminOrigin) return;
      const d = e && e.data;
      if (!d || d.type !== 'payload-live-preview' || !d.data || !d.data.id) return;
      const doc = d.data;
      const cfgThemeId = themeLocator[String(doc.theme)];
      if (!cfgThemeId) return; // thème masqué/absent : rien à aperçu-er
      const newQ = buildQuestion(doc, codeById, true);
      setConfig((prev) => ({
        ...prev,
        TH: (prev.TH || []).map((th) => {
          if (th.id !== cfgThemeId) return th;
          const qs = (th.qs || []).slice();
          const i = qs.findIndex((q) => q.pid === String(doc.id));
          if (i >= 0) qs[i] = newQ; else qs.push(newQ);
          return { ...th, qs };
        }),
      }));
      // Naviguer l'aperçu vers la question en cours d'édition quand elle change (le message
      // porte toujours doc.id, même si l'iframe ne se recharge pas). ProtoApp écoute hashchange.
      const pid = String(doc.id);
      if (focusedPid.current !== pid) {
        focusedPid.current = pid;
        try { window.location.hash = `th=${cfgThemeId}&q=q${pid}`; } catch (err2) { /* noop */ }
      }
    };
    window.addEventListener('message', onMsg);
    // Handshake : signaler à Payload (fenêtre parente) que l'aperçu est prêt à recevoir les
    // données ; sans ce message, Payload n'émet jamais l'état du formulaire.
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'payload-live-preview', ready: true }, '*'); } catch (err) { /* noop */ }
    return () => window.removeEventListener('message', onMsg);
  }, [preview, previewId, initialConfig, codeById, themeLocator]);

  return <ProtoApp config={config} />;
}
