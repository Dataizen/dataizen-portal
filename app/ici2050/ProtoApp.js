'use client';
// ICI 2050 : re-dérivation React native du prototype de navigation.
// Composants pilotés par la configuration (config.js = futur contenu Payload) et
// par la géométrie / les valeurs (geo.js = futurs contours et datastore CKAN).
// Rendu : HTML/CSS pour barres, compositions, chiffres clés, matrice ; ECharts
// pour les séries ; MapLibre (CarteChoro) pour les cartes.
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { setSelection } from '../../components/territoireBus';
import {
  IND, TH, GROUPS, RULES, RULE_ORDER, themeById, qOf, C1, C3, applyConfig,
} from './config';
import * as G from './geo';
import CarteChoro from './CarteChoro';
import { exporterNoeud, pleinEcran, slug } from './export';
import { ThemeIcon } from './icons';

// --- ECharts (auto-hébergé /echarts/echarts.min.js) --------------------------
function loadECharts() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.echarts) return Promise.resolve(window.echarts);
  return new Promise((resolve) => {
    const ex = document.getElementById('ici-echarts-lib');
    if (ex) { ex.addEventListener('load', () => resolve(window.echarts)); return; }
    const s = document.createElement('script');
    s.id = 'ici-echarts-lib'; s.src = '/echarts/echarts.min.js';
    s.onload = () => resolve(window.echarts); s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}
function EChart({ option, height = 210, onClick }) {
  const ref = useRef(null); const chart = useRef(null); const cb = useRef(onClick); cb.current = onClick;
  useEffect(() => {
    let dead = false;
    loadECharts().then((echarts) => {
      if (dead || !echarts || !ref.current) return;
      if (!chart.current) chart.current = echarts.init(ref.current, null, { renderer: 'svg' });
      chart.current.setOption(option, true);
      chart.current.off('click'); chart.current.on('click', (p) => cb.current && cb.current(p));
    });
    return () => { dead = true; };
  }, [option]);
  useEffect(() => {
    const r = () => chart.current && chart.current.resize();
    window.addEventListener('resize', r);
    return () => { window.removeEventListener('resize', r); if (chart.current) { chart.current.dispose(); chart.current = null; } };
  }, []);
  return <div ref={ref} style={{ width: '100%', height }} />;
}

// --- État / URL ---------------------------------------------------------------
function normalize(raw) {
  const st = { ...raw };
  if (!G.LVLS[st.lvl]) st.lvl = 'epci';
  if (!(st.t >= 0 && st.t < G.count(st.lvl))) st.t = 0;
  if (st.c >= G.count(st.lvl) || st.c === st.t) st.c = -1;
  const t = themeById(st.th) || TH[1]; st.th = t.id;
  if (t.qs) {
    const q = t.qs.find((x) => x.id === st.q) || t.qs.find((x) => x.id === t.q0) || t.qs[0]; st.q = q.id;
    if (!q.soon) { if (!st.f) st.f = q.focus; if (!q.years.includes(st.y)) st.y = q.years.filter((y) => !q.proj || y < q.proj).slice(-1)[0]; }
  } else { st.q = ''; st.f = ''; st.x = ''; }
  return st;
}
function parse(hash) {
  const p = new URLSearchParams((hash || '').replace(/^#/, ''));
  return normalize({
    lvl: p.get('lvl') || 'epci', t: +(p.get('t') ?? G.DEF), th: p.get('th') || 'revenus',
    q: p.get('q') || '', f: p.get('f') || '', y: +(p.get('y') || 0), x: p.get('x') || '',
    c: (p.get('c') === null || p.get('c') === '') ? -1 : +p.get('c'),
  });
}
const enc = (st) => '#' + new URLSearchParams({ lvl: st.lvl, t: st.t, th: st.th, q: st.q || '', f: st.f || '', y: st.y || '', x: st.x || '', c: st.c >= 0 ? st.c : '' }).toString();
function nearYear(q, y) { if (!q.years) return 0; if (q.years.includes(y)) return y; const obs = q.years.filter((v) => !q.proj || v < q.proj); return obs.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a, obs[obs.length - 1]); }

// =============================================================================
// Texte de lecture : remplace chaque {code} par la valeur de l'indicateur pour le territoire
// affiché (part % si l'indicateur appartient à un groupe, valeur brute sinon), formatée.
// Un code inconnu est laissé tel quel, pour que l'éditeur repère sa faute de frappe.
function subReading(text, S) {
  return String(text).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, code) => {
    try { return IND[code] ? G.fmt(code, G.val(code, S.lvl, S.t, S.y)) : m; } catch (e) { return m; }
  });
}

export default function ProtoApp({ config } = {}) {
  // Config injectable : /app-editable passe la config dérivée de Payload ; /app (sans
  // prop) revient à la config statique. Appliqué avant tout rendu des enfants (useMemo
  // synchrone), donc geo.js et les tuiles lisent la bonne config.
  useMemo(() => applyConfig(config || null), [config]);
  const [ready, setReady] = useState(false);
  const [S, setS] = useState(null);
  const [sel, setSel] = useState(null);   // { mode:'terr'|'cmp', lvl, q }
  const [help, setHelp] = useState(false);
  const [toast, setToast] = useState('');
  const sRef = useRef(null); sRef.current = S;
  const lastQ = useRef({});
  const recent = useRef([]);
  const toastT = useRef(null);
  const firstToast = useRef(false);

  const showToast = useCallback((html) => {
    if (!html) return;
    setToast(html); clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(''), 4200);
  }, []);
  const toastRule = useCallback((rule) => { if (rule && RULES[rule]) showToast(`<b>Règle</b> · ${RULES[rule]}`); }, [showToast]);

  // Géométrie (voronoï d3) chargée une fois.
  useEffect(() => {
    let on = true;
    (async () => { const ok = G.geoReady() || await G.initGeo(); if (on && ok) setReady(true); })();
    return () => { on = false; };
  }, []);

  // Premier état + bouton Précédent (popstate).
  useEffect(() => {
    if (!ready) return;
    const st = parse(window.location.hash);
    if (st.q) lastQ.current[st.th] = st.q;
    remember(st); setS(st);
    if (!window.location.hash) window.history.replaceState(null, '', enc(st));
    const onPop = () => { const s2 = parse(window.location.hash); if (s2.q) lastQ.current[s2.th] = s2.q; remember(s2); setS(s2); toastRule('back'); };
    window.addEventListener('popstate', onPop);
    // hashchange : seul un changement EXTERNE du hash le déclenche (les navigations internes
    // passent par history.pushState, qui n'émet pas l'événement). Sert l'aperçu live Payload,
    // qui pose window.location.hash pour focaliser la question en cours d'édition.
    const onHash = () => { const s2 = parse(window.location.hash); if (s2.q) lastQ.current[s2.th] = s2.q; remember(s2); setS(s2); };
    window.addEventListener('hashchange', onHash);
    if (!firstToast.current) {
      firstToast.current = true;
      setTimeout(() => showToast('<b>Navigation</b> · cliquez partout. Une bulle rappelle la règle appliquée. <b>T</b> : choisir un territoire · <b>?</b> : toutes les règles.'), 300);
    }
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onHash); };
  }, [ready, showToast, toastRule]);

  function remember(st) { const k = st.lvl + ':' + st.t; recent.current = [k, ...recent.current.filter((x) => x !== k)].slice(0, 8); }

  // Transition d'état + historique + bus territorial.
  const go = useCallback((patch, rule) => {
    const st = normalize({ ...sRef.current, ...patch });
    const h = enc(st);
    if (h !== window.location.hash) window.history.pushState(null, '', h);
    if (st.q) lastQ.current[st.th] = st.q;
    remember(st); setS(st);
    try { setSelection({ niveau: st.lvl, code: String(st.t), nom: G.names(st.lvl)[st.t] }); } catch { /* ignore */ }
    toastRule(rule);
  }, [toastRule]);

  // Actions (identiques au prototype).
  const setTerr = useCallback((i) => go({ t: i }, 'terr'), [go]);
  const setLevel = useCallback((l) => { const s = sRef.current; if (l === s.lvl) return; go({ lvl: l, t: G.mapTo(l, s.t, s.lvl), c: s.c >= 0 ? G.mapTo(l, s.c, s.lvl) : -1 }, 'level'); }, [go]);
  const pick = useCallback((l, i, rule) => { const s = sRef.current; if (l !== s.lvl) go({ lvl: l, t: i, c: s.c >= 0 ? G.mapTo(l, s.c, s.lvl) : -1 }, rule); else go({ t: i }, rule); }, [go]);
  const setTheme = useCallback((id) => { const s = sRef.current; const t = themeById(id); if (!t.qs) { go({ th: id, q: '', f: '', x: '' }, 'soon'); return; } const q = t.qs.find((x) => x.id === lastQ.current[id]) || t.qs.find((x) => x.id === t.q0) || t.qs[0]; go({ th: id, q: q.id, f: q.focus || '', y: nearYear(q, s.y), x: '' }, q.soon ? 'soon' : 'theme'); }, [go]);
  const setQuestion = useCallback((id) => { const s = sRef.current; const q = themeById(s.th).qs.find((x) => x.id === id); go({ q: id, f: q.focus || '', y: nearYear(q, s.y), x: '' }, q.soon ? 'soon' : 'question'); }, [go]);
  const setFocus = useCallback((f, y) => { const s = sRef.current; const q = qOf(s); const patch = { f }; let rule = 'focus'; if (y) { patch.y = y; rule = 'point'; } if (q && q.cross && s.x && s.x !== 'off') { patch.x = f; rule = 'cross'; } go(patch, rule); }, [go]);
  const setYear = useCallback((y) => go({ y }, 'year'), [go]);
  const openSel = useCallback((mode) => { const s = sRef.current; setSel({ mode, lvl: s.lvl, q: '' }); }, []);
  const closeSel = useCallback(() => setSel(null), []);
  const selPick = useCallback((l, i) => {
    const s = sRef.current; const se = sel;
    if (se && se.mode === 'cmp') { if (l !== s.lvl) { showToast('La comparaison se fait au même niveau que le territoire affiché.'); return; } if (i === s.t) { showToast('Choisissez un autre territoire que celui affiché.'); return; } setSel(null); go({ c: i }, 'cmp'); return; }
    setSel(null); pick(l, i, l === s.lvl ? 'terr' : 'search');
  }, [sel, go, pick, showToast]);

  // Clavier.
  useEffect(() => {
    if (!ready || !S) return;
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') { setSel(null); e.target.blur(); } return; }
      if (sel) { if (e.key === 'Escape') setSel(null); return; }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); openSel('terr'); return; }
      if (e.key === '?') { e.preventDefault(); setHelp((h) => !h); return; }
      if (e.key === 'Escape') { setHelp(false); return; }
      const n = +e.key; if (n >= 1 && n <= 9 && TH[n - 1]) { setTheme(TH[n - 1].id); return; }
      const t = themeById(sRef.current.th);
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && t.qs) { const i = t.qs.findIndex((q) => q.id === sRef.current.q); const j = Math.max(0, Math.min(t.qs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1))); if (j !== i) setQuestion(t.qs[j].id); }
      const q = qOf(sRef.current);
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && q && q.years) { e.preventDefault(); const i = q.years.indexOf(sRef.current.y); const j = Math.max(0, Math.min(q.years.length - 1, i + (e.key === 'ArrowUp' ? 1 : -1))); if (j !== i) setYear(q.years[j]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, S, sel, openSel, setTheme, setQuestion, setYear]);

  if (!ready || !S) {
    return (
      <div className="ici-app"><style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="booting">Chargement de l'application territoriale…</div>
      </div>
    );
  }

  const t = themeById(S.th); const q = qOf(S); const Gn = G.names(S.lvl);
  // Accent par thème (groupe a) : si le thème porte une couleur hex, elle devient l'accent de l'app.
  const accentStyle = (t && typeof t.c === 'string' && /^#[0-9a-fA-F]{6}$/.test(t.c)) ? { '--accent': t.c, '--accent-soft': t.c + '22' } : undefined;
  const copyLink = () => { try { navigator.clipboard && navigator.clipboard.writeText(window.location.href); } catch { /* ignore */ } showToast('<b>Lien copié</b> : il rouvre exactement cette vue (territoire, thème, question, focus, année).'); };
  // Export PNG / plein écran : capture par région du DOM (voir export.js).
  const expBase = `ici2050-${slug(Gn[S.t])}${S.f ? '-' + slug(IND[S.f].l) : ''}-${S.y}`;
  const SEL = { carte: '.ici-app .focus .mapbox', fiche: '.ici-app .focus', panneau: '.ici-app .main', page: '.ici-app .app' };

  return (
    <div className="ici-app" style={accentStyle}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="app">
        <header className="hd">
          <div className="logo">ICI 2050</div>
          <TerrSearch lvl={S.lvl} t={S.t} onPick={pick} />
          <span className="chip typo">{S.lvl === 'epci' ? G.typoOf(S.lvl, S.t) : G.LVLS[S.lvl].l}</span>
          <span className="ibtn" onClick={() => openSel('terr')} title="Choisir un territoire sur la carte">Choisir sur la carte</span>
          <span className="seg">
            {Object.keys(G.LVLS).map((k) => (
              <span key={k} className={k === S.lvl ? 'on' : ''} onClick={() => setLevel(k)}>{G.LVLS[k].l}</span>
            ))}
          </span>
          <div className="sp" />
          <span className="ibtn" onClick={() => window.history.back()} title="Retour arrière">↶ Retour</span>
          <span className="ibtn" onClick={() => setHelp(true)}>? Règles</span>
        </header>

        <nav className="themes">
          {TH.map((x, i) => (
            <div key={x.id} className={`th ${x.id === S.th ? 'on' : ''} ${x.soon ? 'soon' : ''}`} onClick={() => setTheme(x.id)} title={x.soon ? 'À venir' : 'Thème ' + x.l}>
              {i < 9 && <kbd>{i + 1}</kbd>}<ThemeIcon id={x.id} emoji={x.icon} />{x.l}
            </div>
          ))}
        </nav>

        <div className="body">
          <section className="main">
            {!t.qs ? <SoonBox title={t.l} txt={t.soon} />
              : (
                <>
                  <div className="qtabs">
                    {t.qs.map((x) => (
                      <div key={x.id} className={`qtab ${x.id === S.q ? 'on' : ''}`} onClick={() => setQuestion(x.id)}>
                        {x.l}{x.soon && <span className="badge">à venir</span>}{x.proj && <span className="badge">projection</span>}
                      </div>
                    ))}
                  </div>
                  {q.soon ? <SoonBox title={q.l} txt={q.soon} />
                    : (
                      <>
                        <Ctrls S={S} q={q} Gn={Gn} setYear={setYear} go={go} openSel={openSel} />
                        <div className="view">
                          <h3>{q.l}</h3>
                          <div className="sub">{Gn[S.t]} · {S.y}{q.proj && S.y >= q.proj ? ' (projection)' : ''}{q.nofocus ? '' : <> · <b>cliquez un élément</b> pour le mettre en focus</>}</div>
                          <div className="vgrid" style={{ gridTemplateColumns: q.cols || '1fr 1fr' }}>
                            {q.tiles.map((tl, j) => (
                              <div className="tile" key={j} style={tl.span ? { gridColumn: tl.span } : undefined}>
                                {tl.t && <div className="tt">{tl.t}</div>}
                                <Tile tile={tl} q={q} S={S} onFocus={setFocus} />
                              </div>
                            ))}
                            {q.reading && <div className="reading" style={{ gridColumn: '1/-1' }}><b>Lecture.</b> {subReading(q.reading, S)}</div>}
                          </div>
                          <div className="vsrc">Source : {t.src || 'à venir'} · {q.real ? 'données réelles extraites de l\'historique' : ['population', 'revenus', 'emplois', 'energie', 'logements', 'artificialisation'].includes(t.id) ? 'données réelles extraites de l\'historique où disponibles, sinon illustratives' : 'valeurs illustratives'}</div>
                        </div>
                      </>
                    )}
                </>
              )}
            <div className="foot">
              <div className="crumbs">
                <a onClick={() => openSel('terr')}>{Gn[S.t]}</a>
                <span className="s">›</span><a onClick={() => setTheme(t.id)}>{t.l}</a>
                {q && <><span className="s">›</span><a onClick={() => setQuestion(q.id)}>{q.l}</a></>}
                {q && !q.soon && S.f && <><span className="s">›</span><a className="fx">● {IND[S.f].l} · {S.y}</a></>}
              </div>
              {q && !q.soon && (
                <div className="footr noexport">
                  <span className="exp">
                    <span className="lab">Carte :</span>
                    <button onClick={() => pleinEcran(SEL.carte)} title="Carte de l'indicateur en plein écran">⛶ Plein écran</button>
                    <span className="lab">Exporter PNG :</span>
                    <button onClick={() => exporterNoeud(SEL.carte, `${expBase}-carte.png`)} title="Exporter la carte en PNG">Carte</button>
                    <button onClick={() => exporterNoeud(SEL.fiche, `${expBase}-carte-fiche.png`)} title="Exporter la carte et la fiche en PNG">Carte + fiche</button>
                    <button onClick={() => exporterNoeud(SEL.panneau, `${expBase}-panneau.png`)} title="Exporter le panneau principal en PNG">Panneau</button>
                    <button onClick={() => exporterNoeud(SEL.page, `${expBase}-page.png`)} title="Exporter la page entière en PNG">Page</button>
                  </span>
                  <span className="share">État partageable : <a onClick={copyLink}>copier le lien</a></span>
                </div>
              )}
            </div>
          </section>

          <aside className="focus">
            <FocusPanel S={S} q={q} onFocus={setFocus} setTerr={setTerr} pick={pick} openSel={openSel} />
          </aside>
        </div>

        {sel && <Selector sel={sel} setSel={setSel} S={S} selPick={selPick} recent={recent.current} />}
        {help && <Help onClose={() => setHelp(false)} />}
        {toast && <div className="toast on" dangerouslySetInnerHTML={{ __html: toast }} />}
      </div>
    </div>
  );
}

// --- Recherche de territoire (input + datalist) ------------------------------
function TerrSearch({ lvl, t, onPick }) {
  const ref = useRef(null);
  const nameRef = useRef('');
  nameRef.current = G.names(lvl)[t];
  useEffect(() => { if (ref.current && document.activeElement !== ref.current) ref.current.value = nameRef.current; }, [lvl, t]);
  const commit = (v) => { let r = G.lookup(v); if (!r) { const i = G.findByName(lvl, v); if (i >= 0) r = [lvl, i]; } if (r) { ref.current.blur(); onPick(r[0], r[1], r[0] === lvl ? 'terr' : 'search'); } };
  return (
    <label className="terr">
      <span className="q">⌕</span>
      <input ref={ref} list="ici-terrs" defaultValue={nameRef.current} placeholder="Commune, EPCI, SCOT…"
        onFocus={(e) => { e.target.value = ''; }} onChange={(e) => commit(e.target.value)}
        onBlur={(e) => { setTimeout(() => { if (document.activeElement !== e.target) e.target.value = nameRef.current; }, 150); }} />
      <datalist id="ici-terrs">{G.allOptions().map((o, i) => <option key={i} value={o} />)}</datalist>
    </label>
  );
}

// --- Contrôles (année, lecture croisée, légende, comparaison) ----------------
function Ctrls({ S, q, Gn, setYear, go, openSel }) {
  const cross = S.x && S.x !== 'off';
  return (
    <div className="ctrls">
      <label>Année</label>
      <span className="time">
        {q.years.map((y) => <span key={y} className={`${y === S.y ? 'on' : ''} ${q.proj && y >= q.proj ? 'proj' : ''}`} onClick={() => setYear(y)}>{y}</span>)}
      </span>
      {q.cross && <span className="ibtn" style={cross ? { background: '#fdeaea', color: '#a5100c', borderColor: '#f3b4b4', fontWeight: 700 } : null} onClick={() => go({ x: cross ? '' : S.f }, 'cross')}>Lecture croisée : {cross ? IND[S.x].l + ' ✕' : 'désactivée'}</span>}
      <span style={{ flex: 1 }} />
      <span className="legend">
        <span><i style={{ background: 'var(--terr)' }} />{G.short(Gn[S.t])}</span>
        {S.c >= 0
          ? <span className="cmpchip" onClick={() => go({ c: -1 }, 'cmp')}><i style={{ background: 'var(--cmp)', margin: 0 }} />{G.short(Gn[S.c])} ✕</span>
          : <span className="ibtn" onClick={() => openSel('cmp')}>+ Comparer</span>}
        <span><i style={{ background: 'var(--typo)' }} />Typologie</span>
        <span><i style={{ background: 'var(--bfc)' }} />BFC</span>
      </span>
    </div>
  );
}

function SoonBox({ title, txt }) {
  return <div className="view"><div className="empty"><div className="box"><b>{title} : bientôt</b><p>{txt}</p></div></div></div>;
}

// --- Tuiles ------------------------------------------------------------------
function Tile({ tile, q, S, onFocus }) {
  if (tile.type === 'barres') return <TileBarres tile={tile} S={S} onFocus={onFocus} />;
  if (tile.type === 'communes') return <TileCommunes tile={tile} S={S} onFocus={onFocus} />;
  if (tile.type === 'groupes') return <TileGroupes tile={tile} q={q} S={S} onFocus={onFocus} />;
  if (tile.type === 'cles') return <TileCles tile={tile} S={S} onFocus={onFocus} />;
  if (tile.type === 'serie') return <TileSerie tile={tile} q={q} S={S} onFocus={onFocus} />;
  if (tile.type === 'matrice') return <TileMatrice q={q} S={S} onFocus={onFocus} />;
  if (tile.type === 'flux') return <TileFlux tile={tile} S={S} onFocus={onFocus} />;
  if (tile.type === 'texte') return <TileTexte tile={tile} />;
  return null;
}

// Bloc de texte / explications (type « texte » du back-office). Contenu Lexical converti
// en HTML par l'adaptateur Payload (tile.html) ; éditeurs de confiance (SSO).
function TileTexte({ tile }) {
  if (tile.html) return <div className="vtexte" style={{ fontSize: 14, lineHeight: 1.5, color: '#2b2f36' }} dangerouslySetInnerHTML={{ __html: tile.html }} />;
  return <div className="vtexte" style={{ fontSize: 14, lineHeight: 1.5, color: '#2b2f36' }}>{tile.text || ''}</div>;
}

// Flux domicile-travail : top territoires d'origine (actifs entrants) ou de destination (résidents sortants)
// Cliquer la tuile focalise l'indicateur de direction (la carte montre alors les arcs de flux correspondants).
function TileFlux({ tile, S, onFocus }) {
  const data = G.fluxOD(S.lvl, S.t);
  if (!data) return <div style={{ padding: '14px 4px', fontSize: 13, color: '#8a8f98' }}>Flux domicile-travail disponibles aux niveaux commune, EPCI, SCOT et TSF.</div>;
  const dir = tile.dir || 'out';
  const list = data[dir] || [];
  if (!list.length) return <div style={{ padding: '14px 4px', fontSize: 13, color: '#8a8f98' }}>Aucun flux significatif.</div>;
  const mx = Math.max(...list.map((x) => x[1]), 1), col = dir === 'out' ? C1 : C3, active = tile.ind === S.f;
  return (
    <div className={`clk ${active ? 'fluxon' : ''}`} onClick={() => tile.ind && onFocus(tile.ind)} style={active ? { outline: '2px solid #e8730c', outlineOffset: 2, borderRadius: 6 } : null}>
      {list.map(([nom, f], j) => (
        <div key={j} className="hb" title={nom}>
          <span>{nom}</span>
          <span className="b"><i style={{ width: `${f / mx * 100}%`, background: col }} /></span>
          <span className="v">{f.toLocaleString('fr-FR')}</span>
        </div>
      ))}
    </div>
  );
}

function TileBarres({ tile, S, onFocus }) {
  const st = tile.items.map((k) => G.stats(k, S.lvl, S.t, S.y, S.c));
  const mx = Math.max(...st.flatMap((s) => [Math.abs(s.v), Math.abs(s.typo), Math.abs(s.bfc), Math.abs(s.cv || 0)])) * 1.1 || 1;
  return (
    <div>
      {tile.items.map((k, j) => { const s = st[j]; const I = IND[k]; const neg = s.v < 0; return (
        <div key={k} className={`hb clk ${k === S.f ? 'sel' : ''}`} onClick={() => onFocus(k)}>
          <span>{I.l}</span>
          <span className="b">
            <i style={{ width: `${Math.abs(s.v) / mx * 100}%`, background: neg ? '#c8432b' : (I.c || C1) }} />
            <u style={{ left: `${Math.abs(s.typo) / mx * 100}%` }} />
            <s style={{ left: `${Math.abs(s.bfc) / mx * 100}%` }} />
            {s.cv != null && <em style={{ left: `${Math.abs(s.cv) / mx * 100}%` }} />}
          </span>
          <span className="v">{G.fmt(k, s.v)}</span>
        </div>
      ); })}
    </div>
  );
}

// Classement dynamique des communes du territoire par poids de population (données réelles).
function TileCommunes({ tile, S, onFocus }) {
  const r = G.communeRanking(S.lvl, S.t, S.y, 4);
  if (!r) return <div className="muted" style={{ padding: 8 }}>Pas de communes pour ce périmètre.</div>;
  const rows = [
    ...r.top.map((c) => ({ key: 'c' + c.idx, idx: c.idx, label: c.name, share: c.share })),
    { key: 'autres', idx: null, label: `Autres communes (${r.rest.n})`, share: r.rest.share, rest: true },
  ];
  const mx = Math.max(...rows.map((x) => x.share), 1) * 1.1;
  return (
    <div>
      {rows.map((x) => (
        <div key={x.key} className="hb">
          <span>{x.label}</span>
          <span className="b"><i style={{ width: `${x.share / mx * 100}%`, background: x.rest ? '#9aa6b2' : C1 }} /></span>
          <span className="v">{Math.round(x.share)} %</span>
        </div>
      ))}
    </div>
  );
}

function TileGroupes({ tile, q, S, onFocus }) {
  const xs = S.x && S.x !== 'off' && q.cross;
  return (
    <div>
      {tile.groups.map(([title, items], gi) => {
        const ref = items.map((k) => G.stats(k, S.lvl, S.t, S.y, S.c).bfc);
        const vals = items.map((k) => G.val(k, S.lvl, S.t, S.y)); const tot = vals.reduce((a, b) => a + b, 0) || 1;
        return (
          <div className="grp" key={gi}>
            {title && <h4>{title}</h4>}
            <div className="hbar">
              {items.map((k, j) => { const v = vals[j]; const I = IND[k]; const share = v / tot; const cross = xs && k !== S.x ? 30 + G.hash(k + S.x) % 65 : (xs && k === S.x ? 100 : 0);
                return (
                  <div key={k} className={`clk ${k === S.f ? 'sel' : ''}`} style={{ flex: v, background: I.c || C1, color: ['#e9efe2', '#b9d2ec'].includes(I.c) ? '#1b1f24' : undefined }} onClick={() => onFocus(k)} title={`${I.l} ${G.fmt(k, v)}`}>
                    {cross ? <div className="x" style={{ width: `${cross}%` }} /> : null}
                    {share >= 0.09 ? <span>{share >= 0.2 ? `${I.l} ${G.fmt(k, v)}` : G.fmt(k, v)}</span> : null}
                  </div>
                ); })}
            </div>
            {S.c >= 0 && (
              <div className="hbar ref" style={{ filter: 'none', opacity: 0.9, boxShadow: 'inset 3px 0 0 var(--cmp)' }} title={G.names(S.lvl)[S.c]}>
                {items.map((k) => <div key={k} style={{ flex: G.val(k, S.lvl, S.c, S.y), background: IND[k].c || C1 }} />)}
              </div>
            )}
            <div className="hbar ref" title="BFC">
              {items.map((k, j) => <div key={k} style={{ flex: ref[j], background: IND[k].c || C1 }} />)}
            </div>
            <div className="leg">
              {items.map((k, j) => { const I = IND[k]; return (
                <span key={k} className={`clk ${k === S.f ? 'on' : ''}`} onClick={() => onFocus(k)}><i style={{ background: I.c || C1 }} />{I.l} {G.fmt(k, vals[j])}</span>
              ); })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TileCles({ tile, S, onFocus }) {
  return (
    <div className="cles">
      {tile.items.map((k) => { const s = G.stats(k, S.lvl, S.t, S.y, S.c); return (
        <div key={k} className={`cle clk ${k === S.f ? 'sel' : ''}`} onClick={() => onFocus(k)}>
          <b>{G.fmt(k, s.v)}</b>{IND[k].l}
          <br /><small>BFC {G.fmt(k, s.bfc)}{s.cv != null && <> · <span style={{ color: 'var(--cmp)' }}>{G.short(G.names(S.lvl)[S.c])} {G.fmt(k, s.cv)}</span></>}</small>
        </div>
      ); })}
    </div>
  );
}

function TileSerie({ tile, q, S, onFocus }) {
  const items = tile.items.map((k) => k === '@focus' ? (IND[S.f] && IND[S.f].g === 'arm' ? S.f : 'arm_luzy') : k);
  const k = items[0]; const yrs = q.years;
  const data = yrs.map((y) => { const s = G.stats(k, S.lvl, S.t, y, S.c); return { y, terr: s.v, typo: s.typo, bfc: s.bfc, cmp: s.cv }; });
  const lines = [['terr', C1, 2.5, G.names(S.lvl)[S.t]], ['typo', '#d0862c', 1.5, 'Typologie'], ['bfc', '#8b8f95', 1.5, 'BFC']];
  if (S.c >= 0) lines.push(['cmp', '#2e8b57', 2, G.names(S.lvl)[S.c]]);
  const series = [];
  for (const [key, col, sw, name] of lines) {
    if (q.proj) {
      const obs = data.map((d) => (d.y < q.proj ? d[key] : (yrs[yrs.indexOf(d.y) - 1] < q.proj ? d[key] : null)));
      const pr = data.map((d, i) => (d.y >= q.proj || (data[i + 1] && data[i + 1].y >= q.proj) ? d[key] : null));
      series.push({ name, type: 'line', smooth: false, symbolSize: 5, color: col, lineStyle: { width: sw }, data: data.map((d) => (d.y < q.proj ? d[key] : null)), connectNulls: false });
      series.push({ name, type: 'line', smooth: false, symbolSize: 5, color: col, lineStyle: { width: sw, type: 'dashed' }, data: pr, connectNulls: true, legendHoverLink: false, tooltip: { show: false } });
    } else {
      series.push({ name, type: 'line', smooth: false, symbolSize: 6, color: col, lineStyle: { width: sw }, data: data.map((d) => d[key]) });
    }
  }
  const option = {
    grid: { left: 54, right: 14, top: 34, bottom: 24 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '' : G.fmt(k, v)) },
    legend: { top: 2, icon: 'roundRect', itemHeight: 8, textStyle: { fontSize: 11 }, data: lines.map((l) => l[3]) },
    xAxis: { type: 'category', data: yrs, axisTick: { show: false }, axisLine: { lineStyle: { color: '#ccc' } } },
    yAxis: { type: 'value', scale: true, axisLabel: { formatter: (v) => v.toLocaleString('fr-FR') }, splitLine: { lineStyle: { color: '#eee' } } },
    series,
    ...(q.proj ? { markArea: true } : {}),
  };
  if (q.proj) { const idx = yrs.findIndex((y) => y >= q.proj); if (idx >= 0) series[0].markArea = { silent: true, itemStyle: { color: 'rgba(250,243,232,.7)' }, data: [[{ xAxis: yrs[idx] }, { xAxis: yrs[yrs.length - 1] }]], label: { show: true, position: 'insideTop', color: '#7b5a2a', fontSize: 10, formatter: 'projection' } }; }
  const onClick = (p) => { if (p.seriesName === G.names(S.lvl)[S.t] && p.value != null) onFocus(k, yrs[p.dataIndex]); };
  return <EChart option={option} height={236} onClick={onClick} />;
}

const MX_BASE = [[60, 12, 3, 1, 0], [320, 110, 22, 6, 2], [610, 390, 95, 40, 9], [720, 980, 260, 170, 38], [950, 1140, 430, 320, 180]];
const MX_ROWS = ['T1', 'T2', 'T3', 'T4', 'T5+']; const MX_COLS = ['1 pers.', '2 pers.', '3 pers.', '4 pers.', '5 et +'];
function TileMatrice({ q, S, onFocus }) {
  const lv = (r, c) => { const d = r - c; return d >= 3 ? 0 : d === 2 ? 1 : d === 1 ? 2 : d === 0 ? 3 : d === -1 ? 4 : 5; };
  const mult = G.val('occ_0', S.lvl, S.t, S.y) / 38 * (S.lvl === 'epci' && S.t === G.DEF ? 1 : 1 + ((G.hash('m' + S.t) % 40) - 20) / 100);
  return (
    <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>
      <table className="mx"><tbody>
        <tr><th /> {MX_COLS.map((x) => <th key={x}>{x}</th>)}</tr>
        {MX_BASE.map((row, r) => (
          <tr key={r}><th>{MX_ROWS[r]}</th>
            {row.map((n, c) => { const k = 'occ_' + lv(r, c); const I = IND[k]; const dark = ['occ_0', 'occ_1', 'occ_5'].includes(k);
              return <td key={c} className={k === S.f ? 'sel' : ''} style={{ background: I.c, color: dark ? '#fff' : '#1b1f24' }} onClick={() => onFocus(k)}>{Math.round(n * mult).toLocaleString('fr-FR')}</td>; })}
          </tr>
        ))}
      </tbody></table>
      <div className="lg"><b style={{ fontSize: 12 }}>Niveau d'adéquation</b>
        {GROUPS.occ.map((k) => (
          <div key={k} className={k === S.f ? 'sel' : ''} onClick={() => onFocus(k)}>
            <i style={{ background: IND[k].c, border: '1px solid #ddd' }} />{IND[k].l}<b style={{ marginLeft: 'auto', paddingLeft: 14 }}>{G.fmt(k, G.val(k, S.lvl, S.t, S.y))}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Volet focus -------------------------------------------------------------
const LVLSHORT = { epci: 'EPCI', scot: 'SCOT', tsf: 'TSF' };
function Relations({ S, pick, openSel }) {
  const ups = G.UP[S.lvl].map((l) => ({ l, j: G.parentOf(S.lvl, S.t, l) })).filter((u) => u.j >= 0);
  const dn = G.DOWN[S.lvl];
  const ks = dn ? G.childrenOf(S.lvl, S.t, dn) : [];
  return (
    <>
      {ups.length > 0 && <div className="kids"><b>Fait partie de</b> {ups.map(({ l, j }) => <a key={l} onClick={() => pick(l, j, 'drill')} title={`${G.names(l)[j]} (${LVLSHORT[l]})`}>{G.short(G.names(l)[j])} <span style={{ opacity: 0.55 }}>· {LVLSHORT[l]}</span></a>)}</div>}
      {dn && (
        <div className="kids"><b>Communes ({ks.length})</b> {ks.slice(0, 6).map((j) => <a key={j} onClick={() => pick(dn, j, 'drill')} title={G.names(dn)[j]}>{G.short(G.names(dn)[j])}</a>)}{ks.length > 6 && <a onClick={() => openSel('terr')}>+ {ks.length - 6}</a>}</div>
      )}
    </>
  );
}
function FocusMap({ S, k, setTerr }) {
  const data = G.geojson(S.lvl);
  const values = k ? G.all(k, S.lvl, S.y) : null;
  const isFlux = k === 'flux_out' || k === 'flux_in';
  const flows = useMemo(() => {
    if (!isFlux) return null;
    const dir = k === 'flux_out' ? 'out' : 'in', fl = G.fluxFlows(S.lvl, S.t, dir, 6), self = G.centroidOf(S.lvl, S.t);
    if (!self || !fl.length) return [];
    const mx = Math.max(...fl.map((x) => x.f), 1);
    return fl.map((x) => ({ from: dir === 'out' ? self : x.c, to: dir === 'out' ? x.c : self, w: x.f / mx }));
  }, [isFlux, k, S.lvl, S.t]);
  const ttl = isFlux ? `${IND[k].l} · flux depuis ${G.short(G.names(S.lvl)[S.t])}` : k ? `${IND[k].l}, ${G.LVLS[S.lvl].l} de BFC, ${S.y}` : 'Territoires de BFC';
  return (
    <div className="mapbox">
      <div className="t">{ttl} · clic = choisir un territoire</div>
      <div className="mapfill"><CarteChoro data={data} values={values} selected={S.t} compare={S.c >= 0 ? S.c : null} onSelect={setTerr} palette="bleus" height="100%" fmt={k ? ((v) => G.fmt(k, v)) : null} flows={flows} flowColor="#e8730c" /></div>
      {k && <Hist values={values} k={k} />}
    </div>
  );
}
function Hist({ values, k }) {
  const mn = Math.min(...values), mx = Math.max(...values); const nb = 10; const span = (mx - mn) || 1;
  const bins = new Array(nb).fill(0); values.forEach((v) => { let b = Math.floor((v - mn) / span * nb); if (b >= nb) b = nb - 1; if (b < 0) b = 0; bins[b]++; });
  const mxb = Math.max(...bins) || 1;
  const cols = ['#e8eef7', '#bcd0ea', '#86abd9', '#4c7fbe', '#1f4e8c'];
  const col = (bi) => cols[Math.min(4, Math.floor(bi / nb * 5))];
  return (
    <>
      <div className="hist">{bins.map((b, bi) => <b key={bi} style={{ height: `${b / mxb * 100}%`, background: col(bi) }} />)}</div>
      <div className="hist-l"><span>{G.fmt(k, mn)}</span><span>moy. {G.fmt(k, values.reduce((s, v) => s + v, 0) / values.length)}</span><span>{G.fmt(k, mx)}</span></div>
    </>
  );
}
function FocusPanel({ S, q, onFocus, setTerr, pick, openSel }) {
  const Gn = G.names(S.lvl);
  // Indicateur de flux demandé à un niveau sans donnée (région, département) : message propre + redirection
  if (q && !q.soon && (S.f === 'flux_out' || S.f === 'flux_in') && !G.hasFlux(S.lvl)) {
    return (
      <>
        <div className="top"><span className="kicker" style={{ color: 'var(--ink2)' }}>{IND[S.f].l}</span></div>
        <h2>{Gn[S.t]}</h2>
        <div className="none">Flux domicile-travail disponibles aux échelles commune, EPCI, SCoT et TSF. Choisissez l'un de ces niveaux pour les afficher.</div>
        <Relations S={S} pick={pick} openSel={openSel} />
        <FocusMap S={S} k={null} setTerr={setTerr} />
      </>
    );
  }
  if (!q || q.soon || !S.f) {
    return (
      <>
        <div className="top"><span className="kicker" style={{ color: 'var(--ink2)' }}>Territoire</span></div>
        <h2>{Gn[S.t]}</h2>
        <div className="none">Pas d'indicateur pour cette vue. La carte permet toujours de changer de territoire.</div>
        <Relations S={S} pick={pick} openSel={openSel} />
        <FocusMap S={S} k={null} setTerr={setTerr} />
      </>
    );
  }
  const k = S.f; const I = IND[k]; const s = G.stats(k, S.lvl, S.t, S.y, S.c);
  const mx = Math.max(Math.abs(s.v), Math.abs(s.typo), Math.abs(s.bfc), Math.abs(s.cv || 0)) * 1.15 || 1;
  const pos = (v) => ((v - s.tmin) / ((s.tmax - s.tmin) || 1) * 92 + 4);
  return (
    <>
      <div className="top"><h2 className="foc">● {I.l}{I.u === '%' ? '' : ` (${I.u})`}</h2><span className="x" onClick={() => onFocus(q.focus)} title="Revenir au focus par défaut">↺</span></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="big" style={{ fontSize: G.fmt(k, s.v).length > 9 ? 32 : 44 }}>{G.fmt(k, s.v)}</span>
        <span className="phrase" style={{ flex: 1 }}>{I.ph.replace('{v}', '').trim()}</span>
      </div>
      {I.def && <div style={{ fontSize: 11, background: '#fff8ea', borderRadius: 6, padding: '5px 8px', color: '#7a5a00' }}>{I.def}</div>}
      <div className="cmp">
        <span>{G.short(Gn[S.t])}</span><span className="bar"><b style={{ width: `${Math.abs(s.v) / mx * 100}%`, background: 'var(--terr)' }} /></span><span className="v">{G.fmt(k, s.v)}</span>
        {s.cv != null && <><span style={{ color: 'var(--cmp)', fontWeight: 600 }}>{G.short(Gn[S.c])}</span><span className="bar"><b style={{ width: `${Math.abs(s.cv) / mx * 100}%`, background: 'var(--cmp)' }} /></span><span className="v">{G.fmt(k, s.cv)}</span></>}
        <span>Typologie (moy.)</span><span className="bar"><b style={{ width: `${Math.abs(s.typo) / mx * 100}%`, background: 'var(--typo)' }} /></span><span className="v">{G.fmt(k, s.typo)}</span>
        <span>BFC</span><span className="bar"><b style={{ width: `${Math.abs(s.bfc) / mx * 100}%`, background: 'var(--bfc)' }} /></span><span className="v">{G.fmt(k, s.bfc)}</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--ink2)' }}>Rang {s.rank} sur {s.n} dans la typologie « {G.typoOf(S.lvl, S.t)} »</div>
      <div className="strip">
        <div className="rail" />
        <a className="lbl" style={{ left: '8%' }} onClick={() => setTerr(s.tminI)} title={Gn[s.tminI]}>min {G.fmt(k, s.tmin)}</a>
        <a className="lbl" style={{ left: '90%' }} onClick={() => setTerr(s.tmaxI)} title={Gn[s.tmaxI]}>max {G.fmt(k, s.tmax)}</a>
        <span className="mk" style={{ left: `${pos(s.typo)}%`, background: 'var(--typo)' }} />
        <span className="mk" style={{ left: `${pos(s.v)}%`, background: 'var(--terr)', width: 4 }} />
      </div>
      <Relations S={S} pick={pick} openSel={openSel} />
      <FocusMap S={S} k={k} setTerr={setTerr} />
    </>
  );
}

// --- Sélecteur de territoire -------------------------------------------------
const TCOL = ['#f4d6c6', '#d9e8d0', '#d6e2f0', '#efe3c2', '#e3d6ec', '#cfe0dc'];
function Selector({ sel, setSel, S, selPick, recent }) {
  const L = sel.mode === 'cmp' ? S.lvl : sel.lvl;
  const data = G.geojson(L);
  const colors = L === 'epci' ? G.names('epci').map((_, i) => TCOL[G.TYPOS.indexOf(G.typoOf('epci', i))]) : null;
  const cur = G.mapTo(L, S.t, S.lvl); const cmp = S.c >= 0 ? G.mapTo(L, S.c, S.lvl) : -1;
  const [query, setQuery] = useState('');
  let kc = 0;
  const item = (l, i, extra) => {
    const curIt = l === S.lvl && i === S.t; const cmpIt = l === S.lvl && i === S.c;
    return (
      <div key={`it${kc++}`} className={`it ${curIt ? 'cur' : ''} ${cmpIt ? 'cmp' : ''}`} onClick={() => selPick(l, i)}>
        <span>{G.names(l)[i]}</span><small>{extra || G.LVLS[l].l}{curIt ? ' · affiché' : ''}{cmpIt ? ' · comparé' : ''}</small>
      </div>
    );
  };
  const lists = [];
  if (query) {
    const qn = G.norm(query); const res = [];
    for (const l of (sel.mode === 'cmp' ? [L] : ['epci', 'commune', 'scot', 'tsf'])) G.names(l).forEach((n, i) => { if (G.norm(n).includes(qn)) res.push([l, i]); });
    lists.push(<h5 key="h-res">Résultats ({res.length})</h5>);
    lists.push(res.length ? res.slice(0, 14).map(([l, i]) => item(l, i, G.LVLS[l].l + (l === 'commune' ? ' · ' + G.short(G.names('epci')[G.parentOf('commune', i, 'epci')]) : ''))) : <div key="no" style={{ color: 'var(--ink2)', fontSize: 13, padding: '6px 8px' }}>Aucun territoire ne correspond.</div>);
  }
  const rec = recent.map((k) => k.split(':')).filter(([l]) => sel.mode !== 'cmp' || l === L).slice(0, 5);
  if (rec.length) { lists.push(<h5 key="h-rec">Récents</h5>); lists.push(rec.map(([l, i]) => item(l, +i))); }
  lists.push(<h5 key="h-nb">Voisins de {G.short(G.names(L)[cur])}</h5>); lists.push(G.neighbors(L, cur).slice(0, 8).map((i) => item(L, i)));
  if (L === 'commune') { const pe = G.parentOf('commune', cur, 'epci'); const sib = G.childrenOf('epci', pe, 'commune').filter((i) => i !== cur); lists.push(<h5 key="h-sib">Autres communes de {G.short(G.names('epci')[pe])} ({sib.length})</h5>); lists.push(sib.map((i) => item(L, i))); }
  if (L === 'epci') { const same = G.names('epci').map((_, i) => i).filter((i) => i !== cur && G.typoOf('epci', i) === G.typoOf('epci', cur)).slice(0, 6); lists.push(<h5 key="h-sm">Même typologie : {G.typoOf('epci', cur)}</h5>); lists.push(same.map((i) => item('epci', i))); }
  if (sel.mode !== 'cmp') {
    if (G.DOWN[L]) { const dn = G.DOWN[L]; const ks = G.childrenOf(L, cur, dn); lists.push(<h5 key="h-dn">{dn === 'commune' ? 'Communes' : 'EPCI'} de {G.short(G.names(L)[cur])} ({ks.length})</h5>); lists.push(ks.map((i) => item(dn, i))); }
    if (G.UP[L].length) { lists.push(<h5 key="h-up">Fait partie de</h5>); lists.push(G.UP[L].map((l) => item(l, G.parentOf(L, cur, l)))); }
  }
  return (
    <div className="selov" onClick={(e) => { if (e.target.classList.contains('selov')) setSel(null); }}>
      <div className="selcard">
        <div className="selhd">
          <b>{sel.mode === 'cmp' ? `Comparer ${G.short(G.names(S.lvl)[S.t])} avec…` : 'Choisir un territoire'}</b>
          {sel.mode === 'cmp'
            ? <span className="seg"><span className="on">{G.LVLS[L].l}</span></span>
            : <span className="seg">{Object.keys(G.LVLS).map((kk) => <span key={kk} className={kk === L ? 'on' : ''} onClick={() => setSel({ ...sel, lvl: kk })}>{G.LVLS[kk].l}</span>)}</span>}
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={sel.mode === 'cmp' ? `Filtrer (${G.LVLS[L].l} uniquement)…` : 'Filtrer par nom (communes, EPCI, SCOT, TSF)…'}
            onKeyDown={(e) => { if (e.key === 'Enter') { const qn = G.norm(query); for (const l of (sel.mode === 'cmp' ? [L] : ['epci', 'commune', 'scot', 'tsf'])) { const i = G.names(l).findIndex((n) => G.norm(n).includes(qn)); if (i >= 0) { selPick(l, i); return; } } } }} />
          <span className="ibtn" onClick={() => setSel(null)}>Fermer ✕</span>
        </div>
        <div className="selbody">
          <div className="selmap">
            <CarteChoro data={data} values={null} colors={colors} selected={cur} compare={cmp >= 0 ? cmp : null} onSelect={(i) => selPick(L, i)} height={560} />
            <div className="tlg">{L === 'epci' ? G.TYPOS.map((tp, kk) => <span key={tp}><i style={{ background: TCOL[kk] }} />{tp}</span>) : <span>{G.count(L)} {L === 'commune' ? 'communes' : 'territoires'} · jaune : affiché{cmp >= 0 ? ' · vert : comparé' : ''}</span>}</div>
          </div>
          <div className="sellists">{lists}</div>
        </div>
      </div>
    </div>
  );
}

function Help({ onClose }) {
  return (
    <div className="helpov" onClick={(e) => { if (e.target.classList.contains('helpov')) onClose(); }}>
      <div className="card">
        <h2>Règles de navigation</h2>
        <p style={{ color: '#555', marginTop: 0 }}>ICI 2050 applique ces règles partout. Une bulle en bas à gauche rappelle la règle appliquée à chaque action.</p>
        <ol>{RULE_ORDER.map((k) => <li key={k}>{RULES[k]}</li>)}</ol>
        <p><b>Clavier</b> : <kbd>1</kbd> à <kbd>9</kbd> thèmes · <kbd>←</kbd> <kbd>→</kbd> questions · <kbd>↑</kbd> <kbd>↓</kbd> années · <kbd>T</kbd> choisir un territoire · <kbd>?</kbd> cette aide · <kbd>Échap</kbd> fermer</p>
        <p style={{ textAlign: 'right' }}><span className="ibtn" onClick={onClose}>Fermer</span></p>
      </div>
    </div>
  );
}

// --- Styles (portés de maquette.css + prototype, scopés sous .ici-app) -------
const CSS = `
.ici-app{position:fixed;inset:0;z-index:1000;overflow:hidden;background:#d9d9d4;
  --bg:#f3f3f0;--panel:#fff;--ink:#1b1f24;--ink2:#555b63;--line:#dcdcd6;--accent:#1f4e8c;--accent-soft:#e6eef8;
  --terr:#1f4e8c;--typo:#d0862c;--bfc:#8b8f95;--focus:#ecc12a;--cmp:#2e8b57;--r:8px;--barh:34px;
  font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink)}
.ici-app *{box-sizing:border-box}
.ici-app .booting{position:absolute;inset:0;display:grid;place-items:center;color:var(--ink2);background:var(--bg)}
.ici-app .app{width:100%;height:calc(100% - 52px);display:grid;grid-template-rows:52px 50px 1fr;background:var(--bg);position:relative}
.ici-app .hd{display:flex;align-items:center;gap:16px;padding:0 18px;background:#fff;border-bottom:1px solid var(--line)}
.ici-app .logo{font-weight:800;font-size:18px;letter-spacing:.02em;color:var(--accent);white-space:nowrap}
.ici-app .logo small{font-weight:500;color:var(--ink2);font-size:12px;margin-left:6px}
.ici-app .terr{display:flex;align-items:center;gap:10px;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:var(--bg);min-width:330px}
.ici-app .terr .q{color:var(--ink2)}
.ici-app .terr input{border:0;background:transparent;font:inherit;font-weight:700;width:230px;outline:none;color:var(--ink)}
.ici-app .chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:12px;background:var(--accent-soft);color:var(--accent);font-weight:600;white-space:nowrap}
.ici-app .chip.typo{background:#fbefe0;color:#8a5414}
.ici-app .seg{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#fff}
.ici-app .seg span{padding:5px 11px;font-size:12px;color:var(--ink2);border-right:1px solid var(--line);cursor:pointer;white-space:nowrap}
.ici-app .seg span:last-child{border-right:0}
.ici-app .seg span.on{background:var(--accent);color:#fff;font-weight:600}
.ici-app .hd .sp{flex:1}
.ici-app .ibtn{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--line);border-radius:6px;background:#fff;font-size:12px;color:var(--ink2);cursor:pointer;white-space:nowrap}
.ici-app .themes{display:flex;align-items:stretch;gap:2px;padding:0 12px;background:#fff;border-bottom:1px solid var(--line);overflow-x:auto}
.ici-app .th{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0 14px;font-size:12px;color:var(--ink2);cursor:pointer;border-bottom:3px solid transparent;min-width:92px}
.ici-app .th .tpic{width:22px;height:22px;display:block;flex:none;color:inherit}
.ici-app .th .tpic-fallback{border-radius:6px;background:#e9e9e4;position:relative}
.ici-app .th .tpic-fallback::after{content:"";position:absolute;inset:6px;border:2px solid #9a9da2;border-radius:3px}
.ici-app .th.on{background:var(--accent);color:#fff;font-weight:700;border-bottom-color:var(--accent)}
.ici-app .th.on .tpic-fallback{background:rgba(255,255,255,.22)}.ici-app .th.on .tpic-fallback::after{border-color:#fff}
.ici-app .th.on kbd{color:rgba(255,255,255,.7)}
.ici-app .th.soon{opacity:.5}
.ici-app .th kbd{position:absolute;top:3px;right:6px;font-size:9px;color:#aaa;font-family:inherit}
.ici-app .body{display:grid;grid-template-columns:minmax(0,1fr) 410px;min-height:0}
.ici-app .main{display:flex;flex-direction:column;min-height:0;padding:14px 18px 10px}
.ici-app .crumbs{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2);margin:0;flex-wrap:wrap}
.ici-app .crumbs a{color:var(--ink);text-decoration:none;padding:2px 6px;border-radius:4px;cursor:pointer}
.ici-app .crumbs a:hover{background:#e7e7e1}
.ici-app .crumbs a.fx{color:var(--focus);font-weight:700}
.ici-app .crumbs .s{color:#aaa}
.ici-app .qtabs{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}
.ici-app .qtab{padding:8px 14px;border-radius:8px 8px 0 0;background:#fff;color:var(--ink2);font-weight:600;cursor:pointer;border:1px solid var(--line);border-bottom:2px solid transparent}
.ici-app .qtab:hover:not(.on){border-color:var(--accent);color:var(--ink)}
.ici-app .qtab.on{color:#fff;border-color:var(--accent);background:var(--accent)}
.ici-app .qtab .badge{font-size:10px;font-weight:600;background:#eee;color:#777;padding:1px 6px;border-radius:4px;margin-left:6px}
.ici-app .ctrls{display:flex;align-items:center;gap:14px;margin-bottom:12px;font-size:12px;color:var(--ink2);flex-wrap:wrap}
.ici-app .ctrls label{font-weight:600;color:var(--ink)}
.ici-app .time{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#fff}
.ici-app .time span{padding:5px 10px;border-right:1px solid var(--line);cursor:pointer}
.ici-app .time span:last-child{border-right:0}
.ici-app .time span.on{background:var(--accent);color:#fff;font-weight:600}
.ici-app .time span.proj{border-left:1px dashed #999;font-style:italic;color:#7b5a2a;background:repeating-linear-gradient(135deg,#fff,#fff 4px,#faf3e8 4px,#faf3e8 8px)}
.ici-app .view{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:16px 18px;position:relative}
.ici-app .vsrc{margin-top:auto;padding-top:10px;border-top:1px solid var(--line);font-size:11px;color:var(--ink2)}
.ici-app .view h3{margin:0 0 2px;font-size:17px}
.ici-app .view .sub{color:var(--ink2);font-size:12px;margin-bottom:12px}
.ici-app .vgrid{display:grid;gap:14px 20px;grid-auto-rows:minmax(0,auto);align-content:start}
.ici-app .tile{min-width:0}
.ici-app .tile .tt{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink2);margin-bottom:8px}
.ici-app .reading{background:#f8f8f5;border-radius:8px;padding:10px 12px;font-size:13px;color:var(--ink2)}
.ici-app .reading b{color:var(--ink)}
.ici-app .legend{display:flex;gap:14px;font-size:12px;color:var(--ink2);align-items:center;flex-wrap:wrap}
.ici-app .legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}
.ici-app .cmpchip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#e3f3ea;color:#1e6b43;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap}
.ici-app .foot{display:flex;justify-content:space-between;align-items:center;gap:8px 12px;font-size:11px;color:var(--ink2);margin-top:8px;padding-top:8px;flex-wrap:wrap}
.ici-app .foot a{color:var(--accent);cursor:pointer}
.ici-app .footr{display:flex;align-items:center;gap:8px 16px;flex-wrap:wrap;justify-content:flex-end}
.ici-app .exp{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.ici-app .exp .lab{color:var(--ink2);font-weight:600}
.ici-app .exp button{font:inherit;font-size:11px;padding:4px 9px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink2);cursor:pointer;white-space:nowrap}
.ici-app .exp button:hover{border-color:var(--accent);color:var(--accent)}
.ici-app .share{white-space:nowrap}
.ici-app .hb{display:grid;grid-template-columns:190px 1fr 64px;gap:10px;align-items:center;font-size:13px;margin:4px 0;padding:3px 4px;border-radius:6px}
.ici-app .hb>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ici-app .hb .b{height:20px;background:#f0f0ec;border-radius:4px;position:relative}
.ici-app .hb .b i{position:absolute;left:0;top:0;bottom:0;border-radius:4px}
.ici-app .hb .b u{position:absolute;top:-4px;bottom:-4px;width:3px;background:var(--typo)}
.ici-app .hb .b s{position:absolute;top:-4px;bottom:-4px;width:3px;background:var(--bfc)}
.ici-app .hb .b em{position:absolute;top:-4px;bottom:-4px;width:3px;background:var(--cmp)}
.ici-app .hb .v{text-align:right;font-weight:700}
.ici-app .hb.sel{background:#fdf6de}
.ici-app .hb.sel .b i{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--focus)}
.ici-app .hb:hover{background:#eef3fa}
.ici-app .grp{margin-bottom:12px}
.ici-app .grp h4{margin:0 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink2)}
.ici-app .hbar{display:flex;height:var(--barh);border-radius:5px;overflow:hidden;gap:2px;margin-bottom:3px}
.ici-app .hbar>div{position:relative;display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;font-weight:600;overflow:hidden;white-space:nowrap;cursor:pointer}
.ici-app .hbar>div span{position:relative;z-index:2;text-shadow:0 1px 1px rgba(0,0,0,.35);padding:0 4px;overflow:hidden;text-overflow:ellipsis}
.ici-app .hbar>div .x{position:absolute;left:0;bottom:0;top:0;background:repeating-linear-gradient(135deg,rgba(225,0,15,.5) 0,rgba(225,0,15,.5) 2px,transparent 2px,transparent 6px);z-index:1}
.ici-app .hbar>div.sel{box-shadow:inset 0 0 0 3px var(--focus)}.ici-app .hbar>div:hover{box-shadow:inset 0 0 0 3px var(--accent)}
.ici-app .hbar.ref{height:calc(var(--barh) * 0.7);opacity:.5;filter:grayscale(1)}
.ici-app .hbar.ref>div{font-size:0}
.ici-app .leg{display:flex;flex-wrap:wrap;gap:3px 12px;margin:5px 0 2px;font-size:11px;color:var(--ink2);line-height:1.3}
.ici-app .leg span{display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.ici-app .leg span.on{color:var(--ink);font-weight:700}
.ici-app .leg span:hover{color:var(--ink)}
.ici-app .leg i{width:9px;height:9px;border-radius:2px;flex:none}
.ici-app .cles{display:flex;gap:10px;flex-wrap:wrap}
.ici-app .cle{flex:1;min-width:150px;background:#f8f8f5;border-radius:8px;padding:12px 14px;font-size:12px;color:var(--ink2);border:2px solid transparent}
.ici-app .cle b{display:block;font-size:24px;color:var(--ink)}
.ici-app .cle.sel{border-color:var(--focus);background:#fff}
.ici-app .cle:hover{border-color:var(--accent)}
.ici-app table.mx{border-collapse:separate;border-spacing:3px;font-size:12px}
.ici-app .mx th{font-weight:600;color:var(--ink2);padding:2px 6px;font-size:11px}
.ici-app .mx td{width:70px;height:46px;border-radius:5px;text-align:center;font-weight:700;cursor:pointer}
.ici-app .mx td.sel{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--focus)}
.ici-app .mx td:hover{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--accent)}
.ici-app .lg div{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;cursor:pointer;font-size:12px}
.ici-app .lg div.sel{background:#fdeaea;outline:1px solid #f3b4b4}
.ici-app .lg div:hover{background:#eef3fa}
.ici-app .lg i{width:18px;height:14px;border-radius:3px;display:inline-block}
.ici-app .clk{cursor:pointer;transition:box-shadow .15s}
.ici-app .empty{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--ink2);text-align:center;gap:10px}
.ici-app .empty b{font-size:18px;color:var(--ink)}
.ici-app .empty .box{border:2px dashed var(--line);border-radius:12px;padding:30px 40px;max-width:560px}
.ici-app .focus{background:#fff;border-left:1px solid var(--line);padding:14px 16px;display:flex;flex-direction:column;gap:8px;min-height:0;overflow:auto;box-shadow:-6px 0 18px rgba(0,0,0,.04)}
.ici-app .focus>*{flex-shrink:0}
.ici-app .focus .none{color:var(--ink2);font-size:13px}
.ici-app .focus .top{display:flex;align-items:center;justify-content:space-between}
.ici-app .focus .kicker{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--focus);font-weight:700}
.ici-app .focus .x{width:26px;height:26px;border:1px solid var(--line);border-radius:6px;display:grid;place-items:center;color:var(--ink2);cursor:pointer}
.ici-app .focus h2{margin:0;font-size:16px;line-height:1.25}
.ici-app .focus h2.foc{color:var(--focus)}
.ici-app .big{font-size:44px;font-weight:800;line-height:1;color:var(--terr);white-space:nowrap}
.ici-app .phrase{font-size:14px;color:var(--ink)}
.ici-app .cmp{display:grid;grid-template-columns:110px 1fr 56px;gap:5px 8px;align-items:center;font-size:12px}
.ici-app .cmp .bar{height:10px;background:#eee;border-radius:5px;position:relative}
.ici-app .cmp .bar b{position:absolute;left:0;top:0;bottom:0;border-radius:5px}
.ici-app .cmp .v{text-align:right;font-weight:700}
.ici-app .strip{position:relative;height:30px;margin:4px 0 2px}
.ici-app .strip .rail{position:absolute;left:0;right:0;top:14px;height:4px;background:#f0e2cf;border-radius:2px}
.ici-app .strip .mk{position:absolute;top:6px;width:2px;height:20px}
.ici-app .strip .lbl{position:absolute;top:-2px;font-size:10px;color:var(--accent);transform:translateX(-50%);white-space:nowrap;cursor:pointer;text-decoration:underline}
.ici-app .mapbox{border:1px solid var(--line);border-radius:var(--r);padding:6px;position:relative;background:#fbfbf9;flex:1 1 auto;min-height:200px;display:flex;flex-direction:column}
.ici-app .mapbox .t{font-size:11px;color:var(--ink2);margin:0 0 4px 4px;flex:0 0 auto}
.ici-app .mapfill{flex:1 1 auto;min-height:150px;position:relative}
.ici-app .hist{display:flex;align-items:flex-end;gap:2px;height:30px;margin-top:6px}
.ici-app .hist b{flex:1;border-radius:2px 2px 0 0}
.ici-app .hist-l{display:flex;justify-content:space-between;font-size:10px;color:var(--ink2)}
.ici-app .kids{display:flex;flex-wrap:wrap;gap:4px;font-size:11px;align-items:center;color:var(--ink2)}
.ici-app .kids a{padding:2px 7px;border-radius:999px;background:#f1f1ec;color:var(--ink);cursor:pointer;text-decoration:none}
.ici-app .kids a:hover{background:#e6eef8;color:var(--accent)}
.ici-app .toast{position:absolute;left:18px;bottom:14px;max-width:620px;background:#1b1f24;color:#fff;border-radius:8px;padding:10px 14px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.25);opacity:0;transform:translateY(8px);transition:.25s;z-index:40;pointer-events:none}
.ici-app .toast.on{opacity:1;transform:none}
.ici-app .toast b{color:#ffcf33}
.ici-app .helpov{position:absolute;inset:0;background:rgba(20,24,30,.55);z-index:60;display:grid;place-items:center}
.ici-app .helpov .card{background:#fff;border-radius:12px;padding:22px 26px;width:min(760px,92%);max-height:88%;overflow:auto}
.ici-app .helpov h2{margin:0 0 8px}
.ici-app .helpov li{margin:7px 0}
.ici-app .helpov kbd{background:#eee;border-radius:4px;padding:1px 6px;font-size:12px;border:1px solid #ccc}
.ici-app .selov{position:absolute;inset:0;background:rgba(20,24,30,.55);z-index:55;display:grid;place-items:center}
.ici-app .selcard{background:#fff;border-radius:12px;width:min(1360px,95%);height:min(760px,90%);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.3)}
.ici-app .selhd{display:flex;align-items:center;gap:14px;padding:14px 18px;border-bottom:1px solid var(--line)}
.ici-app .selhd b{font-size:17px;white-space:nowrap}
.ici-app .selhd input{flex:1;border:1px solid var(--line);border-radius:8px;padding:9px 12px;font:inherit;font-size:15px}
.ici-app .selbody{flex:1;display:grid;grid-template-columns:minmax(0,1.6fr) 1fr;min-height:0}
.ici-app .selmap{padding:8px 14px;display:flex;flex-direction:column;min-height:0}
.ici-app .selmap>div:first-child{flex:1}
.ici-app .tlg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px;color:var(--ink2);padding:6px 2px 0}
.ici-app .tlg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-2px;border:1px solid #ccc}
.ici-app .sellists{border-left:1px solid var(--line);padding:6px 16px 14px;overflow:auto}
.ici-app .sellists h5{margin:14px 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink2)}
.ici-app .sellists .it{display:flex;justify-content:space-between;gap:10px;padding:6px 8px;border-radius:6px;cursor:pointer;font-size:13px}
.ici-app .sellists .it:hover{background:#eef3fa}
.ici-app .sellists .it small{color:var(--ink2);white-space:nowrap}
.ici-app .sellists .it.cur{background:#fdeeee;font-weight:700}
.ici-app .sellists .it.cmp{background:#e3f3ea}
`;
