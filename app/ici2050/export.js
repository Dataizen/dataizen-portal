'use client';
// Export PNG des panneaux de l'app ICI 2050 (carte, carte + fiche, panneau
// principal, page entiere) et plein ecran de la carte de l'indicateur.
// Capture par region du DOM reperee par sa classe, pour eviter de propager des
// refs a travers l'arbre de composants.

export const slug = (s) => (s || '')
  .toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ici2050';

function telecharger(dataUrl, nom) {
  const a = document.createElement('a');
  a.href = dataUrl; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
}

// Les noeuds marques .noexport (barre d'export, lien de partage) sont exclus de l'image.
const gardable = (node) => !(node.classList && node.classList.contains('noexport'));

const RATIO = 2; // densite de l'image exportee

// Carte MapLibre eventuellement contenue dans la region capturee (exposee par CarteChoro).
function carteDe(el) {
  if (!el) return null;
  const node = el.classList && el.classList.contains('maplibregl-map') ? el : el.querySelector('.maplibregl-map');
  return node ? node.__mlMap || null : null;
}

// Rend la carte a la meme densite que l'image (sinon son canvas WebGL, rendu a la
// densite ecran, serait agrandi et flou). Restaure la densite initiale apres capture.
async function avecCarteNette(el, fn) {
  const map = carteDe(el);
  let avant = null;
  if (map && map.setPixelRatio && map.getPixelRatio) {
    try {
      avant = map.getPixelRatio();
      map.setPixelRatio(RATIO);
      await new Promise((r) => { const t = setTimeout(r, 900); map.once('idle', () => { clearTimeout(t); r(); }); });
    } catch { /* ignore */ }
  }
  try { return await fn(); }
  finally { if (map && avant != null) { try { map.setPixelRatio(avant); } catch { /* ignore */ } } }
}

export async function exporterNoeud(sel, nom) {
  const el = document.querySelector(sel);
  if (!el) return false;
  const { toPng } = await import('html-to-image');
  await avecCarteNette(el, async () => {
    const url = await toPng(el, { pixelRatio: RATIO, cacheBust: true, backgroundColor: '#ffffff', filter: gardable });
    telecharger(url, nom);
  });
  return true;
}

export async function pleinEcran(sel) {
  const el = document.querySelector(sel);
  if (!el) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el.requestFullscreen();
  } catch { /* ignore */ }
  // MapLibre se redimensionne via son ResizeObserver ; on force un resize par securite.
  setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
}
