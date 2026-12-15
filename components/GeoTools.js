'use client';
// Volet « Outils géo » (admin/déposant) sur la fiche d'un jeu : rejoue l'assistant géo du
// dépôt APRÈS coup sur une ressource GeoJSON déjà déposée. Aperçu avant/après (reprojection
// WGS84, réparation, simplification) via /api/dataset/geo-assist, puis (re)génération de la
// version web via /api/dataset/geo-derive (action CKAN dtz_geo_derive_web, même moteur).
// La ressource source reste inchangée.
import { useState } from 'react';
import { useT } from './I18nProvider';

const LEVELS = [
  { v: '12%', k: 'geo.assist.level_light' },
  { v: '8%', k: 'geo.assist.level_std' },
  { v: '4%', k: 'geo.assist.level_strong' },
];
const MAX_BYTES = 80 * 1024 * 1024;
const kb = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} Mo` : `${Math.round(b / 1024)} Ko`);

function ResourceGeoTool({ dataset, res }) {
  const t = useT();
  const [simplify, setSimplify] = useState(res.webSimplify || '8%');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function runPreview() {
    setBusy('preview'); setErr(''); setMsg(''); setPreview(null);
    try {
      const fr = await fetch(res.url);
      if (!fr.ok) throw new Error(t('geo.tools.fetch_error'));
      const text = await fr.text();
      if (text.length > MAX_BYTES) { setErr(t('geo.assist.too_big')); setBusy(''); return; }
      const r = await fetch('/api/dataset/geo-assist', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview', geojson: text, simplify, withSvg: true }),
      });
      const d = await r.json();
      if (!r.ok || d.error) { setErr(d.error || `erreur ${r.status}`); setBusy(''); return; }
      setPreview(d);
    } catch (e) { setErr(String(e?.message || e)); }
    setBusy('');
  }

  async function generate() {
    setBusy('gen'); setErr(''); setMsg(t('geo.tools.generating'));
    try {
      const r = await fetch('/api/dataset/geo-derive', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: dataset, resourceId: res.id, simplify }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        setMsg(t('geo.tools.done'));
        setTimeout(() => window.location.reload(), 4000);
      } else {
        setErr(d.error || `erreur ${r.status}`); setMsg(''); setBusy('');
      }
    } catch (e) { setErr(String(e?.message || e)); setMsg(''); setBusy(''); }
  }

  return (
    <div style={{ borderTop: '1px solid var(--line, #e5e7eb)', paddingTop: '.5rem', marginTop: '.5rem' }}>
      <p style={{ margin: '.2rem 0' }}>
        <strong>{res.name}</strong>{' '}
        <span className="meta">
          {res.webSimplify ? t('geo.tools.has_web', { s: res.webSimplify }) : t('geo.tools.no_web')}
        </span>
      </p>
      <p style={{ margin: '.3rem 0' }}>
        <label style={{ marginRight: '.5rem' }}>{t('geo.assist.level')}</label>
        <select value={simplify} onChange={(e) => setSimplify(e.target.value)}>
          {LEVELS.map((l) => <option key={l.v} value={l.v}>{t(l.k)}</option>)}
        </select>{' '}
        <button type="button" className="bouton-admin secondaire" disabled={!!busy} onClick={runPreview}>
          {busy === 'preview' ? t('geo.assist.previewing') : t('geo.assist.preview')}
        </button>{' '}
        <button type="button" className="bouton-admin" disabled={!!busy} onClick={generate}>
          {busy === 'gen' ? t('geo.tools.generating') : t('geo.tools.generate')}
        </button>
      </p>
      <p className="meta" style={{ margin: '.1rem 0' }}>{t('geo.tools.replace_note')}</p>
      {err && <p className="meta" style={{ color: '#b91c1c' }}>{err}</p>}
      {msg && !err && <p className="meta">{msg}</p>}
      {preview && (
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <table className="meta" style={{ borderSpacing: '.4rem 0' }}>
            <tbody>
              <tr><td /><td><strong>{t('geo.assist.source')}</strong></td><td><strong>{t('geo.assist.web')}</strong></td></tr>
              <tr><td>{t('geo.assist.weight')}</td><td>{kb(preview.before.bytes)}</td><td>{kb(preview.web.bytes)}</td></tr>
              <tr><td>{t('geo.assist.vertices')}</td><td>{preview.before.vertices}</td><td>{preview.web.vertices}</td></tr>
              <tr><td>CRS</td><td>{preview.before.crs}</td><td>{preview.web.crs}</td></tr>
              <tr><td colSpan={3}>{t('geo.assist.reduction', { p: preview.web.reductionPct, v: preview.web.vertexReductionPct })}</td></tr>
            </tbody>
          </table>
          {preview.svg && (
            <div style={{ width: 240, height: 130, overflow: 'hidden', background: '#0d1421', borderRadius: 6 }}
              dangerouslySetInnerHTML={{ __html: preview.svg }} />
          )}
        </div>
      )}
    </div>
  );
}

export default function GeoTools({ dataset, resources }) {
  const t = useT();
  if (!resources || resources.length === 0) return null;
  return (
    <section className="carte" style={{ marginTop: '.6rem', borderLeft: '3px solid #5eead4' }}>
      <strong>{t('geo.tools.title')}</strong>
      <p className="meta" style={{ margin: '.3rem 0' }}>{t('geo.tools.intro')}</p>
      {resources.map((r) => <ResourceGeoTool key={r.id} dataset={dataset} res={r} />)}
    </section>
  );
}
