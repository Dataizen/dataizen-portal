// Classes et palettes des choroplèthes (retour utilisateur 02/12 : légende simplifiée).
// COPIE CONFORME de dataizen-payload/src/lib/choro.ts : l'aperçu de légende de l'admin et le
// rendu du portail doivent calculer les mêmes bornes et les mêmes couleurs.
//
// Méthodes : '' ou 'continu' = dégradé continu (comportement historique, inchangé pour
// les cartes existantes) ; 'quantiles' (autant de territoires par classe) ; 'egal'
// (intervalles de même largeur) ; 'manuel' (seuils saisis, ex. « 10 ; 20 ; 50 »).
// Palettes séquentielles et divergentes issues de ColorBrewer (Cynthia Brewer, licence
// Apache 2.0), lisibles par les daltoniens pour la plupart ; 'teinte' = dégradé du clair
// vers la couleur de la couche.

export const PALETTES = {
  teinte: { label: { fr: 'Couleur de la couche', en: 'Layer colour', pt: 'Cor da camada' }, colors: [] },
  bleus: { label: { fr: 'Bleus', en: 'Blues', pt: 'Azuis' }, colors: ['#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'] },
  verts: { label: { fr: 'Verts', en: 'Greens', pt: 'Verdes' }, colors: ['#e5f5e0', '#c7e9c0', '#a1d99b', '#74c476', '#41ab5d', '#238b45', '#006d2c', '#00441b'] },
  oranges: { label: { fr: 'Oranges', en: 'Oranges', pt: 'Laranjas' }, colors: ['#fee6ce', '#fdd0a2', '#fdae6b', '#fd8d3c', '#f16913', '#d94801', '#a63603', '#7f2704'] },
  rouges: { label: { fr: 'Rouges', en: 'Reds', pt: 'Vermelhos' }, colors: ['#fee0d2', '#fcbba1', '#fc9272', '#fb6a4a', '#ef3b2c', '#cb181d', '#a50f15', '#67000d'] },
  violets: { label: { fr: 'Violets', en: 'Purples', pt: 'Roxos' }, colors: ['#efedf5', '#dadaeb', '#bcbddc', '#9e9ac8', '#807dba', '#6a51a3', '#54278f', '#3f007d'] },
  jaune_bleu: { label: { fr: 'Jaune → vert → bleu', en: 'Yellow → green → blue', pt: 'Amarelo → verde → azul' }, colors: ['#edf8b1', '#c7e9b4', '#7fcdbb', '#41b6c4', '#1d91c0', '#225ea8', '#253494', '#081d58'] },
  rouge_bleu: { label: { fr: 'Divergente rouge ↔ bleu', en: 'Diverging red ↔ blue', pt: 'Divergente vermelho ↔ azul' }, divergente: true, colors: ['#b2182b', '#d6604d', '#f4a582', '#fddbc7', '#d1e5f0', '#92c5de', '#4393c3', '#2166ac'] },
  brun_vert: { label: { fr: 'Divergente brun ↔ vert', en: 'Diverging brown ↔ green', pt: 'Divergente castanho ↔ verde' }, divergente: true, colors: ['#8c510a', '#bf812d', '#dfc27d', '#f6e8c3', '#c7eae5', '#80cdc1', '#35978f', '#01665e'] },
}

const hex = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || '')
  const n = parseInt(m ? m[1] : '2f5496', 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (r) => '#' + r.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const A = hex(a); const B = hex(b)
  return toHex(A.map((v, i) => v + (B[i] - v) * t))
}

// n couleurs d'une palette (échantillonnage régulier), ou dégradé clair -> teinte.
export function couleurs(palette, n, teinte) {
  const k = Math.max(2, Math.min(9, n || 5))
  const p = PALETTES[palette]
  if (!p || !p.colors.length) {
    return Array.from({ length: k }, (_, i) => mix('#eef3f8', teinte || '#2f5496', k === 1 ? 1 : i / (k - 1)))
  }
  const c = p.colors
  return Array.from({ length: k }, (_, i) => c[Math.round((i * (c.length - 1)) / (k - 1))])
}

// Seuils manuels : « 10 ; 20 ; 50 » ou « 10, 20, 50 » (virgule décimale tolérée si « ; »).
export function parseSeuils(s) {
  if (!s) return []
  const parts = s.includes(';') ? s.split(';') : s.split(/[,\s]+/)
  return parts
    .map((x) => Number(String(x).trim().replace(/\s/g, '').replace(',', '.')))
    .filter((x) => Number.isFinite(x))
    .sort((a, b) => a - b)
}

// Bornes INTERNES (n-1 seuils pour n classes) selon la méthode.
export function bornes(valeurs, methode, n, seuils) {
  const v = valeurs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return []
  if (methode === 'manuel') return Array.from(new Set(parseSeuils(seuils)))
  const k = Math.max(2, Math.min(9, n || 5))
  const min = v[0]; const max = v[v.length - 1]
  const out = []
  for (let i = 1; i < k; i++) {
    if (methode === 'egal') out.push(min + ((max - min) * i) / k)
    else {
      const pos = (v.length - 1) * (i / k)
      const lo = Math.floor(pos); const hi = Math.ceil(pos)
      out.push(v[lo] + (v[hi] - v[lo]) * (pos - lo))
    }
  }
  return Array.from(new Set(out.map((x) => Number(x.toPrecision(6))))).sort((a, b) => a - b)
}

export const fmtNombre = (x, lang = 'fr') => {
  const a = Math.abs(x)
  const d = a >= 100 ? 0 : a >= 10 ? 1 : 2
  return x.toLocaleString(lang === 'en' ? 'en-GB' : lang === 'pt' ? 'pt-PT' : 'fr-FR', { maximumFractionDigits: d })
}

// Classes prêtes pour la légende : [{ couleur, de, a, libelle }].
export function classes(valeurs, methode, n, seuils, palette, teinte, lang = 'fr') {
  const b = bornes(valeurs, methode, n, seuils)
  const cols = couleurs(palette, b.length + 1, teinte)
  const out = []
  for (let i = 0; i <= b.length; i++) {
    const de = i === 0 ? null : b[i - 1]
    const a = i === b.length ? null : b[i]
    const libelle = de === null && a === null ? '—'
      : de === null ? `< ${fmtNombre(a, lang)}`
      : a === null ? `≥ ${fmtNombre(de, lang)}`
        : `${fmtNombre(de, lang)} – ${fmtNombre(a, lang)}`
    out.push({ couleur: cols[i], de, a, libelle })
  }
  return out
}
