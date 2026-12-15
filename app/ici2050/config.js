// ICI 2050 : configuration de l'application (thèmes, questions, tuiles, catalogue
// d'indicateurs, règles). TEMPORAIRE côté front : ce contenu est exactement ce
// que portera la configuration Payload (collection applications) et le catalogue
// CKAN. Transcrit fidèlement du prototype de cadrage (docs/maquettes/ici2050).
// Les valeurs de base (b, tr) servent de repli illustratif ; les familles disposant
// d'une extraction réelle sont lues depuis les CSV par geo.js (voir RMAP).

// --- Palette d'indicateurs ----------------------------------------------------
export const C1 = '#1f4e8c', C2 = '#5b85bf', C3 = '#2e7a5c', C4 = '#68ad8e',
  C5 = '#8b6aa8', C6 = '#c08a3e', C7 = '#9aa7b4';

// --- Catalogue d'indicateurs (ce que l'éditeur Payload contiendra) -----------
// b = valeur de base (territoire de référence, 2021) ; tr = tendance par décennie ;
// g = groupe de parts (normalisées à 100 %) ; ph = gabarit de phrase du chiffre clé ;
// u = unité ; d = décimales ; c = couleur ; def = note de définition.
export let IND = {
  pop_tot: { l: 'Population', u: 'hab.', b: 20450, tr: -0.06, ph: '{v} habitants' },
  pop_0_19: { l: 'Moins de 20 ans', u: '%', b: 17, g: 'age', c: C2, tr: -0.04, ph: '{v} des habitants ont moins de 20 ans' },
  pop_20_64: { l: '20 à 64 ans', u: '%', b: 47, g: 'age', c: C1, tr: -0.03, ph: '{v} des habitants ont entre 20 et 64 ans' },
  pop_65p: { l: '65 ans et plus', u: '%', b: 36, g: 'age', c: C5, tr: 0.08, ph: '{v} des habitants ont 65 ans ou plus' },
  solde_nat: { l: 'Solde naturel annuel', u: 'hab./an', b: -160, c: C6, tr: -0.1, ph: '{v} : chaque année, plus de décès que de naissances' },
  solde_mig: { l: 'Solde migratoire annuel', u: 'hab./an', b: 40, c: C3, tr: 0.05, ph: "{v} : un peu plus d'arrivées que de départs" },
  pop_proj: { l: 'Population projetée (Omphale)', u: 'hab.', b: 20450, tr: -0.11, ph: '{v} habitants à cet horizon' },
  pop_proj_evol: { l: 'Évolution 2022-2050', u: '%', b: -29, d: 0, ph: "{v} d'habitants entre 2022 et 2050" },
  pop_1519: { l: 'Jeunes de 15-19 ans en 2050', u: 'hab.', b: 720, ph: '{v} jeunes de 15 à 19 ans en 2050' },
  rev_ret: { l: 'Retraites', u: '%', b: 38, g: 'rev', c: C1, tr: 0.06, ph: '{v} des revenus proviennent des retraites' },
  rev_pre: { l: 'Prestations sociales', u: '%', b: 14, g: 'rev', c: C2, tr: 0.03, ph: '{v} des revenus proviennent des prestations sociales' },
  rev_ai: { l: 'Activité dans le territoire', u: '%', b: 19, g: 'rev', c: C3, tr: -0.04, ph: "{v} des revenus viennent d'emplois situés dans le territoire" },
  rev_ae: { l: 'Activité hors du territoire', u: '%', b: 17, g: 'rev', c: C4, tr: 0.02, ph: "{v} des revenus viennent d'emplois situés ailleurs" },
  rev_pat: { l: 'Patrimoine', u: '%', b: 12, g: 'rev', c: C5, tr: 0, ph: '{v} des revenus viennent du patrimoine' },
  rev_med: { l: 'Revenu médian par unité de consommation', u: '€', b: 19800, tr: 0.12, ph: '{v} de revenu médian par unité de consommation' },
  rev_pauv: { l: 'Taux de pauvreté', u: '%', b: 16.5, d: 1, tr: 0.05, ph: '{v} des habitants vivent sous le seuil de pauvreté' },
  emp_prox: { l: 'Économie de proximité', u: '%', b: 58, g: 'sph', c: C3, tr: 0.03, ph: '{v} des emplois servent la population locale' },
  emp_univ: { l: 'Économie universelle', u: '%', b: 42, g: 'sph', c: C1, tr: -0.03, ph: "{v} des emplois produisent pour l'extérieur" },
  emp_g1: { l: 'Groupe G1', u: '%', b: 22, g: 'grp', c: C1, tr: -0.05, ph: '{v} des emplois en G1', def: 'Définition des groupes G1 à G4 à fournir par ICI 2050' },
  emp_g2: { l: 'Groupe G2', u: '%', b: 31, g: 'grp', c: C2, tr: 0, ph: '{v} des emplois en G2' },
  emp_g3: { l: 'Groupe G3', u: '%', b: 27, g: 'grp', c: C3, tr: 0.03, ph: '{v} des emplois en G3' },
  emp_g4: { l: 'Groupe G4', u: '%', b: 20, g: 'grp', c: C4, tr: 0.04, ph: '{v} des emplois en G4' },
  act_int: { l: "Actifs travaillant dans l'EPCI", u: '%', b: 54, g: 'act', c: C3, tr: -0.05, ph: '{v} des actifs travaillent sur place' },
  act_sort: { l: 'Actifs travaillant ailleurs', u: '%', b: 46, g: 'act', c: C6, tr: 0.05, ph: '{v} des actifs travaillent hors du territoire' },
  emp_acc: { l: 'Emplois accessibles à moins de 30 min', u: 'emplois', b: 41200, tr: 0.02, ph: '{v} emplois accessibles en moins de 30 minutes' },
  log_maison: { l: 'Maisons', u: '%', b: 82, g: 'type', c: C1, tr: 0.01, ph: '{v} des logements sont des maisons' },
  log_appart: { l: 'Appartements', u: '%', b: 18, g: 'type', c: C7, tr: -0.01, ph: '{v} des logements sont des appartements' },
  log_rp: { l: 'Résidences principales', u: '%', b: 71, g: 'occl', c: C1, tr: -0.02, ph: '{v} des logements sont des résidences principales' },
  log_rs: { l: 'Résidences secondaires', u: '%', b: 18, g: 'occl', c: C2, tr: 0.01, ph: '{v} des logements sont des résidences secondaires' },
  log_vac: { l: 'Logements vacants', u: '%', b: 11, g: 'occl', c: C6, tr: 0.04, ph: '{v} des logements sont vacants' },
  log_av46: { l: 'Avant 1946', u: '%', b: 45, g: 'per', c: C5, tr: -0.03, ph: "{v} des logements datent d'avant 1946" },
  log_4690: { l: '1946 à 1990', u: '%', b: 33, g: 'per', c: C2, tr: -0.01, ph: '{v} des logements datent de 1946 à 1990' },
  log_ap90: { l: 'Après 1990', u: '%', b: 22, g: 'per', c: C3, tr: 0.05, ph: "{v} des logements datent d'après 1990" },
  log_t12: { l: 'T1-T2', u: '%', b: 12, g: 'tai', c: C7, tr: 0, ph: '{v} des logements ont 1 ou 2 pièces' },
  log_t3: { l: 'T3', u: '%', b: 18, g: 'tai', c: C2, tr: 0, ph: '{v} des logements ont 3 pièces' },
  log_t4: { l: 'T4', u: '%', b: 30, g: 'tai', c: C1, tr: 0, ph: '{v} des logements ont 4 pièces' },
  log_t5: { l: 'T5 et plus', u: '%', b: 40, g: 'tai', c: C5, tr: 0.02, ph: '{v} des logements ont 5 pièces ou plus' },
  occ_0: { l: 'Sous-occupation forte', u: '%', b: 38, g: 'occ', c: '#2c6db3', tr: 0.05, ph: '{v} des ménages vivent dans un logement très grand pour eux' },
  occ_1: { l: 'Sous-occupation', u: '%', b: 17, g: 'occ', c: '#6f9fd3', tr: 0.01, ph: '{v} des ménages en sous-occupation' },
  occ_2: { l: 'Sous-occupation légère', u: '%', b: 27, g: 'occ', c: '#b9d2ec', tr: 0, ph: '{v} des ménages en sous-occupation légère' },
  occ_3: { l: 'Adapté', u: '%', b: 16, g: 'occ', c: '#e9efe2', tr: -0.04, ph: '{v} des ménages dans un logement adapté' },
  occ_4: { l: 'Sur-occupation légère', u: '%', b: 1.6, d: 1, g: 'occ', c: '#f3b79f', tr: -0.05, ph: '{v} des ménages en sur-occupation légère' },
  occ_5: { l: 'Sur-occupation', u: '%', b: 0.4, d: 1, g: 'occ', c: '#d9573c', tr: -0.05, ph: '{v} des ménages en sur-occupation' },
  mob_voit: { l: 'Voiture', u: '%', b: 81, g: 'mode', c: C6, tr: 0, ph: '{v} des navetteurs vont travailler en voiture' },
  mob_tc: { l: 'Transports en commun', u: '%', b: 4, g: 'mode', c: C1, tr: 0.05, ph: '{v} des navetteurs prennent les transports en commun' },
  mob_doux: { l: 'Marche et vélo', u: '%', b: 15, g: 'mode', c: C3, tr: 0.02, ph: '{v} des navetteurs marchent ou pédalent' },
  mob_km: { l: 'Kilomètres parcourus par an', u: 'M km', b: 58, ph: '{v} parcourus chaque année pour aller travailler' },
  mob_kwh: { l: 'Énergie consommée par an', u: 'GWh', b: 39, ph: '{v} consommés par les trajets domicile-travail' },
  mob_co2: { l: 'Émissions par an', u: 'tCO2', b: 9800, ph: '{v} émises par les trajets domicile-travail' },
  mob_cout: { l: 'Coût annuel par navetteur', u: '€', b: 3200, ph: '{v} par an et par navetteur' },
  flux_out: { l: 'Actifs sortants', u: 'actifs', b: 1200, c: C1, ph: '{v} résidents travaillent dans un autre territoire' },
  flux_in: { l: 'Actifs entrants', u: 'actifs', b: 900, c: C3, ph: "{v} actifs viennent travailler d'un autre territoire" },
  art_flux: { l: 'Espaces consommés par an', u: 'ha', b: 14, d: 1, tr: -0.35, ph: "{v} d'espaces naturels, agricoles et forestiers consommés dans l'année" },
  art_hab: { l: 'Habitat', u: '%', b: 62, g: 'art', c: C1, tr: -0.02, ph: "{v} de la consommation pour l'habitat" },
  art_act: { l: 'Activités', u: '%', b: 24, g: 'art', c: C6, tr: 0.02, ph: '{v} de la consommation pour les activités' },
  art_inf: { l: 'Infrastructures', u: '%', b: 14, g: 'art', c: C7, tr: 0, ph: '{v} de la consommation pour les infrastructures' },
  sol_agri: { l: 'Terres agricoles', u: '%', b: 68, g: 'sol', c: C6, tr: -0.01, ph: '{v} du territoire en terres agricoles' },
  sol_for: { l: 'Forêts et milieux naturels', u: '%', b: 29, g: 'sol', c: C3, tr: 0.005, ph: '{v} du territoire en forêts et milieux naturels' },
  sol_art: { l: 'Espaces artificialisés', u: '%', b: 3, d: 1, g: 'sol', c: C7, tr: 0.04, ph: '{v} du territoire artificialisé' },
  en_tot: { l: "Consommation d'énergie", u: 'ktep', b: 61, tr: -0.05, ph: '{v} consommées chaque année' },
  en_pet: { l: 'Pétrole', u: '%', b: 46, g: 'en', c: C6, tr: -0.06, ph: "{v} de l'énergie consommée vient du pétrole" },
  en_elec: { l: 'Électricité', u: '%', b: 24, g: 'en', c: C1, tr: 0.03, ph: "{v} de l'énergie consommée est de l'électricité" },
  en_gaz: { l: 'Gaz', u: '%', b: 12, g: 'en', c: C2, tr: -0.02, ph: "{v} de l'énergie consommée est du gaz" },
  en_enr: { l: 'Renouvelables', u: '%', b: 18, g: 'en', c: C3, tr: 0.08, ph: "{v} de l'énergie consommée est renouvelable" },
  arm_luzy: { l: 'Luzy', u: '%', b: 14, g: 'arm', c: C1, tr: -0.02, ph: "Luzy rassemble {v} de la population de l'EPCI" },
  arm_cercy: { l: 'Cercy-la-Tour', u: '%', b: 11, g: 'arm', c: C2, tr: -0.01, ph: 'Cercy-la-Tour rassemble {v} de la population' },
  arm_moul: { l: 'Moulins-Engilbert', u: '%', b: 8, g: 'arm', c: C3, tr: -0.01, ph: 'Moulins-Engilbert rassemble {v} de la population' },
  arm_chat: { l: 'Châtillon-en-Bazois', u: '%', b: 5, g: 'arm', c: C4, tr: 0, ph: 'Châtillon-en-Bazois rassemble {v} de la population' },
  arm_aut: { l: 'Autres communes (30)', u: '%', b: 62, g: 'arm', c: C7, tr: 0.02, ph: '{v} de la population vit dans les 30 autres communes' },
  lyc_eff: { l: 'Lycéens résidant dans le territoire', u: 'élèves', b: 690, tr: -0.12, ph: '{v} lycéens résident dans le territoire' },
  lyc_same: { l: "Lycée dans l'EPCI", u: '%', b: 38, g: 'lyc', c: C1, tr: 0, ph: "{v} des lycéens étudient dans l'EPCI" },
  lyc_30: { l: 'Lycée à moins de 30 min', u: '%', b: 41, g: 'lyc', c: C2, tr: 0, ph: '{v} des lycéens étudient à moins de 30 minutes' },
  lyc_p30: { l: 'Lycée à plus de 30 min', u: '%', b: 17, g: 'lyc', c: C6, tr: 0, ph: '{v} des lycéens étudient à plus de 30 minutes' },
  lyc_hors: { l: 'Lycée hors BFC', u: '%', b: 4, g: 'lyc', c: C7, tr: 0, ph: '{v} des lycéens étudient hors de la région' },
};

// Groupes de parts (normalisées à 100 %), dérivés du catalogue.
export let GROUPS = {};
for (const k in IND) { const g = IND[k].g; if (g) (GROUPS[g] = GROUPS[g] || []).push(k); }

// --- Configuration de l'application : thèmes > questions > tuiles -------------
const YR = [2009, 2014, 2022];
export let TH = [
  { id: 'population', l: 'Population', src: 'Insee, recensement ; Omphale', qs: [
    { id: 'ages', l: "Combien d'habitants, de quel âge ?", years: YR, focus: 'pop_65p', cols: '1fr', tiles: [
      { type: 'cles', items: ['pop_tot', 'pop_65p'] },
      { type: 'groupes', t: 'Structure par âge', groups: [['Âge', GROUPS.age]] }],
      reading: "Plus d'un habitant sur trois a 65 ans ou plus, une part nettement supérieure à la moyenne régionale." },
    { id: 'evol', l: 'Comment évolue la population ?', years: [1968, 1975, 1982, 1990, 1999, 2009, 2014, 2022], focus: 'pop_tot', cols: '1.5fr 1fr', tiles: [
      { type: 'serie', t: 'Population', items: ['pop_tot'] },
      { type: 'barres', t: 'Soldes annuels moyens', items: ['solde_nat', 'solde_mig'] }],
      reading: "La population baisse depuis 1968 : le déficit naturel n'est pas compensé par les arrivées." },
    { id: 'p2050', l: 'Et en 2050 ?', proj: 2030, years: [2014, 2022, 2030, 2040, 2050], focus: 'pop_proj', cols: '1.5fr 1fr', tiles: [
      { type: 'serie', t: 'Population observée puis projetée', items: ['pop_proj'] },
      { type: 'cles', items: ['pop_proj_evol', 'pop_1519'] }],
      reading: "Projection Omphale (Insee, scénario central). Un scénario local réglable pourra s'ajouter ici." }] },
  { id: 'revenus', l: 'Revenus', src: 'Insee, Filosofi ; DGFiP', qs: [
    { id: 'origine', l: "D'où viennent les revenus ?", years: [2021], focus: 'rev_ret', cols: '1.3fr 1fr', tiles: [
      { type: 'barres', t: 'Part de chaque source dans le revenu', items: GROUPS.rev },
      { type: 'cles', items: ['rev_med', 'rev_pauv'] }],
      reading: "Plus de la moitié des revenus vient de la redistribution, d'abord des retraites." },
    { id: 'evol', l: 'Comment ont-ils évolué ?', years: [2012, 2015, 2018, 2021], focus: 'rev_med', cols: '1fr 1fr', tiles: [
      { type: 'serie', t: 'Revenu médian', items: ['rev_med'] }, { type: 'serie', t: 'Taux de pauvreté', items: ['rev_pauv'] }] },
    { id: 'p2050', l: 'Et en 2050 ?', soon: "La projection des revenus (retraites, actifs) sera ajoutée quand l'équipe ICI 2050 aura livré les données." }] },
  { id: 'emplois', l: 'Emplois', src: 'Insee ; Acoss', qs: [
    { id: 'quels', l: 'Quels emplois ?', years: [2008, 2021], focus: 'emp_g1', cols: '1fr 1fr', tiles: [
      { type: 'groupes', t: "Sphères de l'économie", groups: [['Sphère', GROUPS.sph]] },
      { type: 'barres', t: "Groupes d'emplois", items: GROUPS.grp }] },
    { id: 'ou', l: 'Où travaillent les actifs ?', years: [2014, 2021], focus: 'act_sort', cols: '1fr 1fr', tiles: [
      { type: 'groupes', t: 'Lieu de travail des actifs résidents', groups: [['Lieu', GROUPS.act]] },
      { type: 'cles', items: ['emp_acc'] }],
      reading: 'Près d\'un actif sur deux travaille hors du territoire.' }] },
  { id: 'logements', l: 'Logements', src: 'Insee, recensement', qs: [
    { id: 'parc', l: 'Quel parc de logements ?', years: [2009, 2014, 2020], focus: 'log_maison', cross: true, cols: '1fr 1fr', tiles: [
      { type: 'groupes', t: '', groups: [['Type', GROUPS.type], ['Occupation', GROUPS.occl], ['Période de construction', GROUPS.per]] },
      { type: 'groupes', t: '', groups: [['Taille', GROUPS.tai]] }] },
    { id: 'occupation', l: 'Les logements sont-ils adaptés aux ménages ?', years: [2009, 2020], focus: 'occ_0', cols: '1fr', tiles: [{ type: 'matrice' }],
      reading: 'Chaque case croise le nombre de pièces et la taille du ménage. Cliquer une case met en focus son niveau d\'adéquation.' },
    { id: 'marche', l: 'Le marché immobilier', soon: "Les transactions (DVF) sont vides dans l'outil actuel. À alimenter ou à retirer : question posée à l'équipe." }] },
  { id: 'mobilites', l: 'Mobilités', src: 'Insee, MOBPRO', qs: [
    { id: 'modes', l: 'Comment vont-ils travailler ?', years: [2014, 2021], focus: 'mob_voit', cols: '1fr', tiles: [{ type: 'groupes', t: 'Mode de transport des navetteurs', groups: [['Mode', GROUPS.mode]] }, { type: 'barres', t: 'Lieu de travail', items: GROUPS.act }] },
    { id: 'cout', l: 'Quel coût, quelle énergie ?', years: [2021], focus: 'mob_co2', cols: '1fr', tiles: [{ type: 'cles', items: ['mob_km', 'mob_kwh', 'mob_co2', 'mob_cout'] }],
      reading: 'Estimations à partir des distances domicile-travail et des modes déclarés.' },
    { id: 'flux', l: "D'où viennent, où vont les actifs ?", years: [2023], real: true, focus: 'flux_out', cols: '1fr 1fr', tiles: [
      { type: 'flux', t: 'Où travaillent les résidents', dir: 'out', ind: 'flux_out' },
      { type: 'flux', t: "D'où viennent les actifs", dir: 'in', ind: 'flux_in' }],
      reading: 'Flux domicile-travail Insee (MOBPRO 2023) agrégés par territoire ; les principaux échanges avec les territoires voisins et hors région.' }] },
  { id: 'artificialisation', l: 'Artificialisation', src: 'Cerema ; Corine Land Cover', qs: [
    { id: 'conso', l: "Combien d'espaces consommés ?", years: [2011, 2013, 2015, 2017, 2019, 2021], focus: 'art_flux', cols: '1.5fr 1fr', tiles: [{ type: 'serie', t: 'Consommation annuelle', items: ['art_flux'] }, { type: 'barres', t: 'Destination', items: GROUPS.art }],
      reading: 'Période de référence ZAN : 2011-2020.' },
    { id: 'sol', l: 'Comment est occupé le sol ?', years: [2018], focus: 'sol_agri', cols: '1fr', tiles: [{ type: 'groupes', t: 'Occupation du sol', groups: [['2018', GROUPS.sol]] }] }] },
  { id: 'energie', l: 'Énergie', src: 'Observatoire régional', qs: [
    { id: 'conso', l: 'Quelle énergie consomme-t-on ?', years: [2021], focus: 'en_pet', cols: '1.3fr 1fr', tiles: [{ type: 'barres', t: 'Part de chaque énergie', items: GROUPS.en }, { type: 'cles', items: ['en_tot'] }] }] },
  { id: 'armatures', l: 'Armatures', src: 'Insee ; ANCT', qs: [
    { id: 'poids', l: 'Quelles communes structurent le territoire ?', years: [1975, 1990, 2006, 2020], focus: 'arm_luzy', cols: '1.2fr 1fr', tiles: [{ type: 'barres', t: "Poids dans la population de l'EPCI", items: GROUPS.arm }, { type: 'serie', t: 'Évolution du poids de la commune en focus', items: ['@focus'] }] }] },
  { id: 'lycees', l: 'Lycées', src: 'Rectorats de Besançon et Dijon', qs: [
    { id: 'eff', l: 'Combien de lycéens demain ?', proj: 2030, years: [2014, 2020, 2023, 2030, 2040, 2050], focus: 'lyc_eff', cols: '1.5fr 1fr', tiles: [{ type: 'serie', t: 'Lycéens résidant dans le territoire', items: ['lyc_eff'] }, { type: 'cles', items: ['lyc_eff'] }] },
    { id: 'ou', l: 'Où vont-ils au lycée ?', years: [2020, 2023], focus: 'lyc_30', cols: '1fr', tiles: [{ type: 'groupes', t: 'Lieu de scolarisation', groups: [['Lieu', GROUPS.lyc]] }] }] },
  { id: 'dechets', l: 'Déchets', soon: 'Thème en préparation : tonnages collectés, valorisation, coûts. Les données sont attendues de l\'équipe ICI 2050.' },
  { id: 'eau', l: 'Eau', soon: 'Thème en préparation : ressources, prélèvements, tensions estivales.' },
];

// --- Règles de navigation (affichées dans l'aide et dans la bulle) -----------
export const RULES = {
  terr: 'Changer de territoire (recherche, sélecteur, carte du volet focus) : thème, question, focus et année sont conservés.',
  focus: 'Cliquer un élément de graphique le met en focus dans le volet de droite. La vue ne bouge pas.',
  point: "Cliquer un point de courbe met l'indicateur en focus à cette année.",
  theme: 'Ouvrir un thème : on retrouve la dernière question consultée dans ce thème (la première sinon), avec son focus par défaut.',
  question: "Changer de question : la vue change, le focus reprend la valeur par défaut de la question, l'année est gardée si elle existe.",
  year: 'Changer d\'année : la vue et le focus restent, seules les valeurs changent. Les années projetées sont hachurées.',
  level: 'Changer de niveau (EPCI, SCOT, TSF = territoire de sobriété foncière, commune) : on garde le territoire qui contient le précédent.',
  cross: "Lecture croisée : l'élément cliqué est aussi surligné (hachures) dans toutes les autres barres.",
  back: "Retour arrière : annule la dernière action. L'état complet est dans l'adresse de la page.",
  soon: "Thème ou question à venir : une page d'annonce explique ce qui viendra, au lieu d'un bouton grisé.",
  search: 'La recherche et le sélecteur trouvent tous les niveaux : choisir une commune ou un SCOT bascule à ce niveau, le reste est conservé.',
  drill: 'Monter ou descendre (commune, EPCI, SCOT) depuis le volet focus : on change de niveau, thème, question, focus et année sont conservés.',
  cmp: 'Comparer : un second territoire du même niveau s\'ajoute partout en vert, dans les barres, les courbes, le volet focus et la carte.',
};
export const RULE_ORDER = ['terr', 'search', 'drill', 'cmp', 'focus', 'point', 'theme', 'question', 'year', 'level', 'cross', 'back'];

export const themeById = (id) => TH.find((t) => t.id === id);
export const qOf = (st) => { const t = themeById(st.th); return t && t.qs ? t.qs.find((q) => q.id === st.q) : null; };

// --- Configuration injectable (route /app-editable pilotée par Payload) -------
// IND / TH / GROUPS sont des bindings `let` : applyConfig() les remplace, et comme
// les modules ES exposent des liaisons vives, geo.js et ProtoApp voient la nouvelle
// config sans import supplémentaire. BASE_* fige la config statique (valeurs b/amp/tr
// illustratives), défaut de /app et socle de fusion pour l'adaptateur Payload.
export const BASE_IND = IND;
export const BASE_TH = TH;
export const BASE_GROUPS = GROUPS;
export function applyConfig(cfg) {
  IND = (cfg && cfg.IND) || BASE_IND;
  TH = (cfg && cfg.TH) || BASE_TH;
  GROUPS = (cfg && cfg.GROUPS) || BASE_GROUPS;
}
