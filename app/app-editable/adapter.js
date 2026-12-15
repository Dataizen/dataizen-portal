// Adaptateur serveur : construit la config du moteur ICI 2050 (IND / TH / GROUPS, forme de
// config.js) à partir du back-office Payload (collections applications, app_themes,
// app_questions à tuiles, catalogue_indicateurs). Sert la route /app-editable : le vrai
// moteur ProtoApp, piloté par le back-office au lieu de config.js.
// Les VALEURS restent illustratives (geo.js, par code) tant que CKAN n'est pas branché :
// on fusionne la base statique (BASE_IND : b/amp/tendance) avec les champs édités.
// Renvoie aussi codeById + themeLocator pour l'aperçu live (merge client, voir map.js).
import { BASE_IND } from '../ici2050/config';
import { themeId, buildQuestion } from './map';

const INTERNAL = process.env.PAYLOAD_INTERNAL_URL || 'http://payload:3000';

async function pget(path) {
  const r = await fetch(`${INTERNAL}/api/${path}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Payload ${path} -> ${r.status}`);
  return r.json();
}

export async function buildConfigFromPayload({ stableIds = false } = {}) {
  const [cat, themes] = await Promise.all([
    pget('catalogue_indicateurs?limit=500&depth=0'),
    pget('app_themes?limit=100&depth=0&sort=sort'),
  ]);

  // IND (fusion base statique + champs édités) + table id Payload -> code.
  const codeById = {}; const IND = {};
  for (const i of (cat.docs || [])) {
    const b = BASE_IND[i.code] || {};
    IND[i.code] = {
      ...b,
      l: i.libelle || b.l || i.code,
      u: i.unite != null ? i.unite : b.u,
      d: i.decimales != null ? i.decimales : b.d,
      g: i.groupe || b.g,
      c: i.couleur || b.c,
      tr: i.tendance != null ? i.tendance : b.tr,
      ph: i.phrase || b.ph,
    };
    codeById[String(i.id)] = i.code;
  }
  const GROUPS = {};
  for (const k in IND) { const g = IND[k].g; if (g) (GROUPS[g] = GROUPS[g] || []).push(k); }

  // TH : thèmes (actifs/en construction) -> vues -> tuiles. themeLocator : id Payload du
  // thème -> id du thème dans la config (pour retrouver la vue éditée en aperçu live).
  const TH = []; const themeLocator = {};
  for (const th of (themes.docs || [])) {
    if (th.etat === 'masque') continue;
    const cfgThemeId = themeId(th.titre);
    themeLocator[String(th.id)] = cfgThemeId;
    const theme = {
      id: cfgThemeId, l: th.titre, src: th.source_defaut || undefined,
      c: th.couleur || undefined, // accent du thème (groupe a)
      icon: th.icone || undefined, // emoji de repli si pas de picto pour cet id
    };
    if (th.etat === 'construction') { theme.soon = th.message_construction || th.intro || 'Thème en préparation.'; TH.push(theme); continue; }
    const qs = await pget(`app_questions?where[theme][equals]=${th.id}&limit=100&depth=1&sort=sort`);
    theme.qs = (qs.docs || []).filter((q) => q.etat !== 'masque').map((q) => buildQuestion(q, codeById, stableIds));
    // Vue par défaut (groupe a) : relation question_defaut (id Payload) -> id de vue dans la config.
    if (th.question_defaut) { const d = theme.qs.find((x) => String(x.pid) === String(th.question_defaut)); if (d) theme.q0 = d.id; }
    if (theme.qs.length) TH.push(theme);
  }

  return { config: { IND, TH, GROUPS }, codeById, themeLocator };
}
