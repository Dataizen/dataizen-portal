'use client';
// Carte choroplèthe générique (MapLibre) pilotée par GeoJSON + valeurs par index.
// Réutilisée pour la carte du volet focus et le sélecteur de territoire.
// Couleurs par lib/choro.js (mêmes bornes/palettes que le reste du portail).
import { useEffect, useRef } from 'react';
import { classes } from '../../lib/choro';

const PLAT = '#dfe4ea';

// Arc quadratique (courbe douce) entre a et b, orienté a -> b
function arc(a, b, bend = 0.2, steps = 28) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  const cx = mx - dy * bend, cy = my + dx * bend, pts = [];
  for (let t = 0; t <= steps; t++) { const u = t / steps, v = 1 - u; pts.push([v * v * a[0] + 2 * v * u * cx + u * u * b[0], v * v * a[1] + 2 * v * u * cy + u * u * b[1]]); }
  return pts;
}
// Cap (° depuis le nord, horaire) de p0 -> p1
function bearing(p0, p1) { return Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) * 180 / Math.PI; }
function hexRGB(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
// Icône flèche (triangle plein pointant vers le haut/nord) dans la couleur voulue
function arrowIcon(hex) {
  const W = 20, H = 20, cx = (W - 1) / 2, d = new Uint8Array(W * H * 4), [r, g, b] = hexRGB(hex);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const halfw = (y / (H - 1)) * (cx + 0.5); if (Math.abs(x - cx) <= halfw) { const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } }
  return { width: W, height: H, data: d };
}
function flowsFC(flows) {
  return { type: 'FeatureCollection', features: (flows || []).map((f, i) => ({ type: 'Feature', properties: { w: f.w, i }, geometry: { type: 'LineString', coordinates: arc(f.from, f.to) } })) };
}
function headsFC(flows) {
  return { type: 'FeatureCollection', features: (flows || []).map((f, i) => { const pts = arc(f.from, f.to); const m = Math.floor(pts.length / 2); return { type: 'Feature', properties: { w: f.w, rot: bearing(pts[m - 1], pts[m + 1]) }, geometry: { type: 'Point', coordinates: pts[m] } }; }) };
}

function couleurDe(v, cls) {
  if (!Number.isFinite(v) || !cls.length) return PLAT;
  for (const c of cls) if ((c.de === null || v >= c.de) && (c.a === null || v < c.a)) return c.couleur;
  return cls[cls.length - 1].couleur;
}

function colore(data, values, palette, colors) {
  const cls = values ? classes(values.filter((x) => Number.isFinite(x)), 'quantiles', 5, '', palette, '#2f5496') : [];
  return {
    ...data,
    features: data.features.map((f) => ({
      ...f,
      properties: { ...f.properties, _col: colors ? (colors[f.properties.i] || PLAT) : (values ? couleurDe(values[f.properties.i], cls) : PLAT) },
    })),
  };
}

function bounds(maplibregl, data) {
  const b = new maplibregl.LngLatBounds();
  data.features.forEach((f) => f.geometry.coordinates[0].forEach((c) => b.extend(c)));
  return b;
}

export default function CarteChoro({ data, values, colors, selected, compare, onSelect, palette = 'bleus', height = 150, fmt, flows = null, flowColor = '#1f4e8c' }) {
  const ref = useRef(null);
  const mapRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { data, values, colors, selected, compare, onSelect, palette, fmt, flows, flowColor };
  const dataKey = useRef(null);

  useEffect(() => {
    let dead = false;
    (async () => {
      const _ml = await import('maplibre-gl');
      const maplibregl = _ml.default || _ml;
      await import('maplibre-gl/dist/maplibre-gl.css');
      if (!window.__mlWorkerSet && maplibregl.setWorkerUrl) {
        try { maplibregl.setWorkerUrl('/vendor/maplibre/maplibre-gl-worker.mjs'); } catch { /* ignore */ }
        window.__mlWorkerSet = true;
      }
      if (dead || !ref.current || mapRef.current) return;
      const P = propsRef.current;
      const map = new maplibregl.Map({
        container: ref.current,
        style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef1f4' } }] },
        attributionControl: false, interactive: true, dragRotate: false,
      });
      mapRef.current = map;
      map.on('load', () => {
        map.addSource('t', { type: 'geojson', data: colore(P.data, P.values, P.palette, P.colors) });
        map.addLayer({ id: 'fill', type: 'fill', source: 't', paint: { 'fill-color': ['coalesce', ['get', '_col'], PLAT], 'fill-opacity': 0.92 } });
        map.addLayer({ id: 'line', type: 'line', source: 't', paint: { 'line-color': '#fff', 'line-width': 0.5 } });
        map.addLayer({ id: 'cmp', type: 'line', source: 't', paint: { 'line-color': '#2e8b57', 'line-width': 2.5 }, filter: ['==', ['get', 'i'], P.compare == null ? -1 : P.compare] });
        map.addLayer({ id: 'sel', type: 'line', source: 't', paint: { 'line-color': '#e1000f', 'line-width': 3 }, filter: ['==', ['get', 'i'], P.selected == null ? -1 : P.selected] });
        // Flux (arcs + têtes de flèche)
        map.addSource('flows', { type: 'geojson', data: flowsFC(P.flows) });
        map.addSource('flowheads', { type: 'geojson', data: headsFC(P.flows) });
        map.addLayer({ id: 'flowline', type: 'line', source: 'flows', layout: { 'line-cap': 'round' }, paint: { 'line-color': P.flowColor, 'line-opacity': 0.8, 'line-width': ['interpolate', ['linear'], ['get', 'w'], 0, 1.4, 1, 7] } });
        const icon = `fa_${P.flowColor}`; if (!map.hasImage(icon)) map.addImage(icon, arrowIcon(P.flowColor));
        map.addLayer({ id: 'flowhead', type: 'symbol', source: 'flowheads', layout: { 'icon-image': icon, 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['linear'], ['get', 'w'], 0, 0.5, 1, 1] } });
        try { map.fitBounds(bounds(maplibregl, P.data), { padding: 10, animate: false }); } catch { /* ignore */ }
        dataKey.current = P.data;
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        map.on('mousemove', 'fill', (e) => {
          map.getCanvas().style.cursor = 'pointer';
          const f = e.features[0]; const Q = propsRef.current;
          const v = Q.values && Q.values[f.properties.i];
          const txt = v != null && Q.fmt ? `${f.properties.nom} · ${Q.fmt(v)}` : f.properties.nom;
          popup.setLngLat(e.lngLat).setText(txt).addTo(map);
        });
        map.on('mouseleave', 'fill', () => { map.getCanvas().style.cursor = ''; popup.remove(); });
        map.on('click', 'fill', (e) => { const i = e.features[0]?.properties?.i; const Q = propsRef.current; if (i != null && Q.onSelect) Q.onSelect(i); });
      });
    })();
    return () => { dead = true; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Données / valeurs / palette.
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const apply = () => {
      const s = map.getSource('t'); if (!s) return;
      s.setData(colore(data, values, palette, colors));
      if (dataKey.current !== data) {
        dataKey.current = data;
        import('maplibre-gl').then((_ml) => { try { map.fitBounds(bounds(_ml.default || _ml, data), { padding: 10, animate: false }); } catch { /* ignore */ } });
      }
    };
    if (map.isStyleLoaded() && map.getSource('t')) apply(); else map.once('idle', apply);
  }, [data, values, palette, colors]);

  // Sélection / comparaison.
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const apply = () => {
      if (map.getLayer('sel')) map.setFilter('sel', ['==', ['get', 'i'], selected == null ? -1 : selected]);
      if (map.getLayer('cmp')) map.setFilter('cmp', ['==', ['get', 'i'], compare == null ? -1 : compare]);
    };
    if (map.isStyleLoaded()) apply(); else map.once('idle', apply);
  }, [selected, compare]);

  // Flux (arcs + flèches)
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const apply = () => {
      const sf = map.getSource('flows'), sh = map.getSource('flowheads'); if (!sf || !sh) return;
      sf.setData(flowsFC(flows)); sh.setData(headsFC(flows));
      const icon = `fa_${flowColor}`; if (!map.hasImage(icon)) map.addImage(icon, arrowIcon(flowColor));
      if (map.getLayer('flowline')) map.setPaintProperty('flowline', 'line-color', flowColor);
      if (map.getLayer('flowhead')) map.setLayoutProperty('flowhead', 'icon-image', icon);
    };
    if (map.isStyleLoaded() && map.getSource('flows')) apply(); else map.once('idle', apply);
  }, [flows, flowColor]);

  return <div ref={ref} style={{ height, width: '100%', borderRadius: 8, overflow: 'hidden' }} />;
}
