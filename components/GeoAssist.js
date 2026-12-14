'use client';
// Assistant geo au depot (volet A) : affiche le diagnostic d'un GeoJSON (CRS, geometries,
// precision), propose une version web (WGS84, reparee, simplifiee, arrondie) avec apercu
// avant/apres, et pose le choix de l'utilisateur en champs caches du formulaire de depot
// (geo_normalize, geo_simplify) honores ensuite par la chaine CKAN.
import { useState, useEffect, useMemo } from 'react';
import { useT } from './I18nProvider';
import { detectGeo } from '../lib/geonorm';

const LEVELS = [
  { v: '12%', k: 'geo.assist.level_light' },
  { v: '8%', k: 'geo.assist.level_std' },
  { v: '4%', k: 'geo.assist.level_strong' },
];

function kb(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
  return `${Math.round(bytes / 1024)} Ko`;
}

export default function GeoAssist({ geojsonText, filename }) {
  const t = useT();
  const [simplify, setSimplify] = useState('8%');
  const [optin, setOptin] = useState(true);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Detection instantanee cote client sur le fichier parse.
  const detection = useMemo(() => {
    try { return detectGeo(JSON.parse(geojsonText)); } catch { return null; }
  }, [geojsonText]);

  // Un changement de fichier annule l'apercu precedent.
  useEffect(() => { setPreview(null); setErr(''); }, [geojsonText]);

  if (!detection) return null;
  const { crs, features, vertices, issues, normalizable } = detection;

  const issueText = (i) => {
    const localized = t(`geo.issue.${i.code}`);
    return localized === `geo.issue.${i.code}` ? i.msg : localized;
  };

  async function runPreview() {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/dataset/geo-assist', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview', geojson: geojsonText, simplify, withSvg: true }),
      });
      const d = await r.json();
      if (!r.ok || d.error) { setErr(d.error || `erreur ${r.status}`); setBusy(false); return; }
      setPreview(d);
    } catch (e) { setErr(String(e?.message || e)); }
    setBusy(false);
  }

  return (
    <section className="carte" style={{ marginTop: '.6rem', borderLeft: '3px solid #5eead4' }}>
      <strong>{t('geo.assist.title')}</strong>
      <p className="meta" style={{ margin: '.3rem 0' }}>
        {t('geo.assist.summary', { n: features, v: vertices })}
        {' · '}
        {crs.isWgs84
          ? t('geo.assist.wgs84_ok')
          : t('geo.assist.crs_detected', { crs: crs.name || `EPSG:${crs.epsg || '?'}` })}
        {crs.needsConfirm ? ` (${t('geo.assist.crs_guess')})` : ''}
      </p>

      {issues.length > 0 && (
        <ul className="liste-depots" style={{ margin: '.2rem 0' }}>
          {issues.map((i, idx) => (
            <li key={idx}>
              <span className={`badge ${i.level === 'bloquant' ? 'perime' : ''}`}>{i.level}</span>{' '}
              <span className="meta">{issueText(i)}</span>
            </li>
          ))}
        </ul>
      )}

      {normalizable && (
        <>
          <p style={{ margin: '.4rem 0' }}>
            <label style={{ marginRight: '.5rem' }}>{t('geo.assist.level')}</label>
            <select value={simplify} onChange={(e) => setSimplify(e.target.value)}>
              {LEVELS.map((l) => <option key={l.v} value={l.v}>{t(l.k)}</option>)}
            </select>{' '}
            <button type="button" className="bouton-admin secondaire" onClick={runPreview} disabled={busy}>
              {busy ? t('geo.assist.previewing') : t('geo.assist.preview')}
            </button>{' '}
            {err && <span className="meta" style={{ color: '#b91c1c' }}>{err}</span>}
          </p>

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

          <label style={{ display: 'block', marginTop: '.5rem' }}>
            <input type="checkbox" checked={optin} onChange={(e) => setOptin(e.target.checked)} />{' '}
            {t('geo.assist.optin')}
          </label>
          <p className="meta" style={{ margin: '.1rem 0' }}>{t('geo.assist.optin_hint')}</p>

          {/* Portes au formulaire de depot : honores par la chaine CKAN (volet B). */}
          <input type="hidden" name="geo_normalize" value={optin ? '1' : ''} />
          <input type="hidden" name="geo_simplify" value={optin ? simplify : ''} />
        </>
      )}
    </section>
  );
}
