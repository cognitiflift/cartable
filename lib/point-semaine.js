// Point de la semaine (CONTEXT.md, #246) : une fois par semaine (lundi à dimanche), l'Élève photographie son journal de
// classe ; l'agent repère, par matière, ce qui a été vu ; l'Élève confirme ; 3 ou 4 questions seulement pour les Matières
// à soutenir, rangées dans la Leçon du chapitre (une Leçon par chapitre, jamais une par matière). Fonctions pures.
// Fichier `point.json` de l'Élève : { points: [{ semaine, date, matieres: [{ categorie, notion, questions, lecon? }] }],
// reperage?: { etat: 'en-cours' | 'pret' | 'echec', semaine, reperage? } }.

import { JOUR_MS } from './jour.js';
import { JOURS, periodeValide, cleCreneau, dansLOrdre, caseEnMots } from '../public/creneaux.js';
import { leconDAttendu } from './programme.js';

// Doute sur la matière (#269) : fusion partagée avec l'écran du Point.
export { trancherDoute, lignesDuPoint, doutesOuverts } from '../public/doute-matiere.js';

export const POINT_MINUTES_MAX = 10; // durée du Point entier, au pire (estimation : aucun cadre, hypothèse à mesurer)

const texte = (v, max = 160) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const sansAccents = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Semaine ISO (lundi à dimanche) du jour local de `instant` : « AAAA-Www ».
export function semaineDe(instant) {
  const d = new Date(instant);
  const jeudi = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const premierJeudi = new Date(jeudi.getFullYear(), 0, 4);
  const n = 1 + Math.round(((jeudi - premierJeudi) / JOUR_MS - 3 + ((premierJeudi.getDay() + 6) % 7)) / 7);
  return `${jeudi.getFullYear()}-W${String(n).padStart(2, '0')}`;
}

// Créneaux (CONTEXT.md, #268) : { jour: 'lundi'…'vendredi', periodes: [1…12] }, Périodes triées et sans doublon,
// créneaux dans l'ordre de la semaine.
// Un créneau illisible (samedi, Période hors 1 à 12) est écarté, jamais deviné.
export { JOURS, texteCreneau } from '../public/creneaux.js';
const jourDe = (v) => (typeof v === 'string' ? JOURS.find((j) => j === sansAccents(v.trim())) : undefined);
const periodesDe = (v) => [...new Set((Array.isArray(v) ? v : []).filter(periodeValide))].sort((a, b) => a - b);
export function validerCreneaux(brut, { periodesRequises = true } = {}) {
  const vus = new Set();
  const creneaux = [];
  for (const c of Array.isArray(brut) ? brut.slice(0, 60) : []) {
    const jour = jourDe(c?.jour);
    const periodes = periodesDe(c?.periodes);
    const cle = cleCreneau({ jour, periodes });
    if (!jour || (periodesRequises && !periodes.length) || vus.has(cle)) continue;
    vus.add(cle);
    creneaux.push({ jour, periodes });
  }
  // Dans l'ordre de la semaine : la ligne se lit comme le journal.
  return dansLOrdre(creneaux);
}

// Cases qui ne sont pas un cours (#268) : elles ne deviennent jamais une matière. Un contenu n'en est un que si chacune
// de ses parties (« Auto-évaluation + remise du bulletin ») en est une.
const ABSENT = /^absente?s?$/;
const PAS_UN_COURS = /^(absente?s?|gestion de (la )?classe|remise d(u|es) bulletins?|auto-? ?evaluations?|communications?)$/;
export function pasUnCours(contenu) {
  const parties = sansAccents(String(contenu ?? '')).split(/[+;,]| et /).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  return parties.length > 0 && parties.every((x) => PAS_UN_COURS.test(x));
}

// Ce que la grille (#270) dit des Périodes de `creneaux` : { categorie } quand toutes portent le même cours d'une seule
// matière ; sinon { enJeu } (alternance, case vide, « pas un cours », Catégories différentes : doute sur la matière) ;
// null sans grille ou sans créneau.
function selonLaGrille(grille, creneaux) {
  if (!Array.isArray(grille?.periodes) || !creneaux.length) return null;
  const enJeu = new Set();
  let incertain = false;
  for (const { jour, periodes } of creneaux) {
    for (const n of periodes) {
      const c = grille.periodes.find((p) => p.numero === n)?.cases?.[jour];
      if (c?.type !== 'cours' || c.matieres.length !== 1) incertain = true;
      for (const m of c?.type === 'cours' ? c.matieres : []) enJeu.add(m.categorie);
    }
  }
  return !incertain && enJeu.size === 1 ? { categorie: [...enJeu][0] } : { enJeu: [...enJeu] };
}

// Poids d'un contenu de la semaine (#270) : les Périodes qu'il occupe (un créneau sans Période compte pour une), puis
// son dernier créneau, pour départager au plus récent.
const periodesOccupees = (creneaux) => creneaux.reduce((n, c) => n + Math.max(1, c.periodes.length), 0);
const dernierCreneau = (creneaux) => Math.max(-1, ...creneaux.map((c) => JOURS.indexOf(c.jour) * 100 + (c.periodes.at(-1) ?? 0)));

// Une ligne par Catégorie (#268, #270) depuis ses entrées : ses créneaux réunis ; pour notion, le chapitre principal,
// celui qui occupe le plus de Périodes, le plus récent à égalité (sans créneau, le premier lu), avec son doute. Une
// entrée sans notion (créneau illisible, activité sans notion) s'ajoute à la ligne sans doute quand une notion est lue
// ailleurs dans la semaine ; sinon la ligne garde le doute lu, ou n'en a pas si elle ne compte que des activités
// (l'Élève écrit ce qu'il a vu).
function ligneDeCategorie(categorie, entrees) {
  const creneaux = validerCreneaux(entrees.flatMap((e) => e.creneaux));
  const principal = entrees.filter((e) => e.notion).reduce((meilleur, e) => {
    if (!meilleur) return e;
    const ecart = periodesOccupees(e.creneaux) - periodesOccupees(meilleur.creneaux) || dernierCreneau(e.creneaux) - dernierCreneau(meilleur.creneaux);
    return ecart > 0 ? e : meilleur;
  }, null);
  const doute = principal ? principal.doute
    : entrees.find((e) => e.doute)?.doute || (entrees.every((e) => e.activite) ? '' : 'Notion non lue');
  return { categorie, notion: principal?.notion ?? '', ...(doute && { doute }), ...(creneaux.length && { creneaux }),
    ...(principal?.attendu && { attendu: principal.attendu }) };
}

// Repérage écrit par l'agent (reperage.json), nettoyé. Une matière sans notion lisible garde un `doute` : l'appli la
// fait préciser par l'Élève, sans deviner. `illisible` : rien n'a pu être lu, l'Élève passe aux Réponses proposées.
// Avec la grille active (#270) : une entrée sans Catégorie prend celle de la grille, ou devient un doute sur la matière
// quand la grille n'en donne pas une seule ; sans grille, elle va dans « Autre ».
// Attendus (#282, forme de attendusDuReperage) : l'`attendu` écrit par l'agent n'est gardé que s'il est un id de la liste
// de la même Catégorie ; un doute sur la matière n'en garde pas.
export function validerReperage(brut, categories, grille = null, attendus = null) {
  if (!brut || typeof brut !== 'object' || brut.illisible) return { illisible: true, matieres: [] };
  const parCategorie = new Map();
  const absences = validerCreneaux(brut.absences, { periodesRequises: false });
  const doutesDeLaGrille = [];
  for (const m of Array.isArray(brut.matieres) ? brut.matieres.slice(0, 30) : []) {
    if (!m || typeof m !== 'object') continue;
    const notion = texte(m.notion);
    const creneaux = validerCreneaux(m.creneaux);
    // « Absent » écrit à la place du cours : une absence, pas une matière (ni « rien vu »).
    if (ABSENT.test(sansAccents(notion))) { absences.push(...creneaux); continue; }
    if (pasUnCours(notion)) continue;
    const lue = !m.categorie && selonLaGrille(grille, creneaux);
    // Alternance, case vide ou « pas un cours » de la grille : un doute sur la matière, même sans notion lisible (le
    // contenu montré est alors l'activité ou ce qui la rend illisible), avec les Catégories de la grille.
    if (lue?.enJeu) {
      const contenu = notion || texte(m.activite) || texte(m.doute, 200) || 'Écriture illisible';
      doutesDeLaGrille.push(...creneaux.map((creneau) => ({ creneau, contenu, ...(notion && { notion }), categories: lue.enJeu })));
      continue;
    }
    const categorie = categories.includes(m.categorie) ? m.categorie : categories.includes(lue?.categorie) ? lue.categorie : 'Autre';
    const attendu = typeof m.attendu === 'string' && attendus?.[categorie]?.some((a) => a.id === m.attendu) ? m.attendu : null;
    const entree = { notion, doute: texte(m.doute, 200), activite: Boolean(texte(m.activite)), creneaux, ...(attendu && { attendu }) };
    parCategorie.set(categorie, [...(parCategorie.get(categorie) ?? []), entree]);
  }
  const matieres = [...parCategorie].map(([categorie, entrees]) => ligneDeCategorie(categorie, entrees));
  const doutesMatiere = validerDoutesMatiere([...(Array.isArray(brut.doutesMatiere) ? brut.doutesMatiere : []), ...doutesDeLaGrille], categories, absences);
  const relevees = validerCreneaux(absences, { periodesRequises: false });
  if (!matieres.length && !relevees.length && !doutesMatiere.length) return { illisible: true, matieres: [] };
  return { illisible: false, matieres, ...(relevees.length && { absences: relevees }), ...(doutesMatiere.length && { doutesMatiere }) };
}

// Doutes sur la matière (#269) : un Créneau dont l'agent ne sait pas la matière (contenu qui ne colle pas avec la grille,
// case vide remplie, alternance), sans jamais trancher seul : { creneau?, contenu, notion?, categories: 1 ou 2
// Catégories en jeu } ; `notion` : le chapitre lu pour ce créneau, si l'agent en donne un (la ligne créée la prend).
// Une Catégorie hors liste est écartée ; il peut n'en rester aucune, l'Élève choisit alors « Une autre matière… ».
// Un contenu vide est écarté, « Absent » devient une absence (ajoutée à `absences`), ce qui n'est pas un cours disparaît.
// Un seul doute par créneau.
function validerDoutesMatiere(brut, categories, absences) {
  const vus = new Set();
  const doutes = [];
  for (const d of Array.isArray(brut) ? brut.slice(0, 30) : []) {
    const contenu = texte(d?.contenu);
    const [creneau] = validerCreneaux(d?.creneau ? [d.creneau] : []);
    if (!contenu) continue;
    if (ABSENT.test(sansAccents(contenu))) { if (creneau) absences.push(creneau); continue; }
    if (pasUnCours(contenu)) continue;
    const cle = creneau ? cleCreneau(creneau) : `?${sansAccents(contenu)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const enJeu = [...new Set(Array.isArray(d.categories) ? d.categories : [])].filter((c) => categories.includes(c)).slice(0, 2);
    const notion = texte(d.notion);
    doutes.push({ ...(creneau && { creneau }), contenu, ...(notion && { notion }), categories: enJeu });
  }
  return doutes;
}

// Sans photo (ou journal illisible) : Réponses proposées tirées des attendus du niveau de l'Élève, matière par matière.
export const reponsesProposees = (listes, niveau, categories) =>
  categories.map((categorie) => ({ categorie, notions: (listes?.[niveau]?.[categorie]?.attendus ?? []).map((a) => a.texte).filter(Boolean) }));

const MOTS_VIDES = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'en', 'et', 'au', 'aux', 'sur', 'avec', 'pour', 'son', 'sa', 'ses']);
const mots = (s) => new Set(sansAccents(String(s ?? '')).split(/[^a-z0-9]+/)
  .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)).map((m) => m.replace(/[sx]$/, '')));

// Matière d'une Leçon : celle du Point ou du Bilan qui l'a ouverte (intitulés de la grille, « FHGES »), sinon sa Catégorie.
export const matiereDe = (l) => l.point?.categorie ?? l.bilan?.categorie ?? l.attendu?.categorie ?? l.categorie;

// Leçon où ranger les questions d'une notion confirmée : d'abord la Leçon d'attendu du même `attendu` (#282), celle que
// montre le Programme (leconDAttendu : la plus récente non archivée), sinon celle du chapitre en cours (même Catégorie, non archivée, dont le titre ou le sujet partage le plus de mots avec
// la notion), sinon une nouvelle. Deux Leçons à égalité : `doute`, l'Élève choisit.
export function rattacher({ categorie, notion, attendu }, lecons = []) {
  const parAttendu = attendu && leconDAttendu(lecons, attendu);
  if (parAttendu) return { statut: 'existante', lecon: parAttendu.id };
  const cherches = mots(notion);
  const candidates = lecons
    .filter((l) => matiereDe(l) === categorie && !l.archivee)
    .map((l) => { const siens = mots(`${l.titre ?? ''} ${l.sujet ?? ''}`); return { id: l.id, n: [...cherches].filter((m) => siens.has(m)).length }; })
    .filter((c) => c.n > 0);
  if (!candidates.length) return { statut: 'nouvelle' };
  const max = Math.max(...candidates.map((c) => c.n));
  const meilleures = candidates.filter((c) => c.n === max).map((c) => c.id);
  return meilleures.length === 1 ? { statut: 'existante', lecon: meilleures[0] } : { statut: 'doute', lecons: meilleures };
}

// Attendu relié à une notion confirmée par l'Élève (#282) : celui que l'agent a donné à la ligne du repérage de même
// Catégorie si l'Élève a gardé sa notion ; sinon celui dont le texte est la notion (Réponses proposées) ; sinon aucun
// (notion corrigée : le rapprochement ne vaut plus). `attendus` : forme de attendusDuReperage (lib/programme.js).
export function attenduDeLaNotion({ categorie, notion }, reperage, attendus) {
  const cle = sansAccents(texte(notion));
  if (!cle) return null;
  const connus = attendus?.[categorie] ?? [];
  const ligne = reperage?.matieres?.find((m) => m.categorie === categorie && sansAccents(texte(m.notion)) === cle);
  if (ligne?.attendu && connus.some((a) => a.id === ligne.attendu)) return ligne.attendu;
  return connus.find((a) => sansAccents(texte(a.texte, 1000)) === cle)?.id ?? null;
}

const normaliser = (f) => ({ points: [],...(f && typeof f === 'object' ? f : {}) });
export const pointsDe = (fichier) => normaliser(fichier).points;

// Point confirmé par l'Élève : `matieres` [{ categorie, notion, etat: 'vu' | 'rien', lecon? }]. Une matière vue et à
// soutenir aura ses questions ; les autres sont notées sans questions. Un Point refait la même semaine remplace l'ancien.
// Veille (#250) : `sondees`, matières non soutenues sondées cette semaine (lib/veille.js, planSondage) : leurs questions
// sont marquées `veille` ; `retention` { categorie: notion de la semaine précédente } ; `reportees` : matières passées à
// la semaine suivante faute de temps.
// Créneaux et absences (#268) : `creneaux` de chaque matière et `absences` de la semaine, omis quand il n'y en a pas
// (un Point ancien se lit comme avant).
// Attendu (#282) : `attendu`, l'id de l'attendu du Programme relié à la notion (attenduDeLaNotion), gardé sur toute
// matière vue, avec ou sans questions ; omis sinon.
// Questions du Point (#292) : toute matière vue a sa Leçon (`lecon`) et une `preparation` de ses questions : 'en-cours'
// à la confirmation, puis 'prete' ou 'non-testee' (marquerPreparation).
export function confirmerPoint(fichier, { semaine, date, matieres = [], soutenir = [], sondees = [], retention = {}, reportees = [], absences = [] }) {
  const f = normaliser(fichier);
  const entrees = matieres.map((m) => {
    const vu = m.etat === 'vu' && texte(m.notion);
    // Veille : toute matière vue et non soutenue (#292). `sondees` ne décide plus que de l'ancien sondage (`questions`).
    const veille = Boolean(vu && !soutenir.includes(m.categorie));
    const questions = Boolean(vu && (soutenir.includes(m.categorie) || sondees.includes(m.categorie)));
    const creneaux = validerCreneaux(m.creneaux);
    return {
      categorie: m.categorie, notion: vu ? texte(m.notion) : null, questions, ...(veille && { veille }),
      ...(vu && m.lecon && { lecon: m.lecon }), ...(vu && { preparation: 'en-cours' }), ...(veille && retention[m.categorie] && { retention: texte(retention[m.categorie]) }),
      ...(creneaux.length && { creneaux }), ...(vu && m.attendu && { attendu: m.attendu }),
    };
  });
  const relevees = validerCreneaux(absences, { periodesRequises: false });
  return { ...f, points: [...f.points.filter((p) => p.semaine !== semaine),
    { semaine, date, matieres: entrees, ...(reportees.length && { reportees }), ...(relevees.length && { absences: relevees }) }] };
}

// Absences relevées aux Points (#268), pour la Vue parent : semaine par semaine, la plus récente d'abord. Sans reproche :
// seulement ce que le journal en dit.
export const absencesDesPoints = (points = []) => points
  .filter((p) => p.absences?.length)
  .map((p) => ({ semaine: p.semaine, absences: p.absences }))
  .sort((a, b) => b.semaine.localeCompare(a.semaine));

// « C'était dur » (#250, facultatif) : l'Élève le dit d'une matière sondée du Point de `semaine` ; `dur` false le retire.
// Le Point suivant sonde ces matières d'abord (lib/veille.js, planSondage). null si la matière n'a pas été sondée.
export function marquerDur(fichier, semaine, categorie, dur) {
  const f = normaliser(fichier);
  const point = f.points.find((p) => p.semaine === semaine);
  if (!point?.matieres.some((m) => m.categorie === categorie && m.veille && m.questions)) return null;
  const liste = (point.dur ?? []).filter((c) => c !== categorie);
  const marque = { ...point, dur: dur ? [...liste, categorie] : liste };
  return { ...f, points: f.points.map((p) => (p === point ? marque : p)) };
}

// Le Point est proposé tant qu'aucun n'est enregistré pour cette semaine : pas de rattrapage ni de reproche ensuite.
export const pointAProposer = (fichier, semaine) => !pointsDe(fichier).some((p) => p.semaine === semaine);

// Score d'une matière du Point : le premier quiz de la Leçon liée fait depuis `depuis` (date du Point), hors Pré-test ;
// `ratees` : ses questions fausses hors bonus (elles reviennent dans les Révisions du jour). null sans questions ou sans quiz.
export function scoreDuPoint(entree, depuis, lecon) {
  if (!entree?.questions) return null;
  const s = (lecon?.scores ?? []).find((x) => !x.pretest && Date.parse(x.date) >= Date.parse(depuis));
  if (!s) return null;
  return { score: s.score, ratees: (s.questions ?? []).filter((q) => !q.bonus && !q.juste).length };
}

// Point lu par l'Emploi du temps (#270) : la grille active, Période par Période, et les règles pour s'en servir.
function consignesGrille(grille) {
  return [
    'Emploi du temps de l\'Élève (sa grille de cours, la même toute l\'année) :',
    ...grille.periodes.map((p) => `Période ${p.numero}${p.heures ? ` (${p.heures})` : ''} : ${JOURS.map((j) => `${j} ${caseEnMots(p.cases[j], { categorieDabord: true })}`).join(' ; ')}.`),
    'Ce journal ne note souvent que le numéro de Période et le contenu : lis chaque ligne par jour + numéro de Période, et prends la matière de la grille. Écris une entrée de "matieres" par créneau du journal, avec ses "creneaux" ; l\'appli réunit ensuite les entrées d\'une même Catégorie.',
    'Le nom de matière écrit dans le journal l\'emporte sur la grille (« Maths : fractions » sur un créneau de Sciences) : pas de doute, et ce nom vaut pour toute l\'accolade, même si la grille y met deux matières ; la matière écartée n\'est pas listée.',
    'Activité sans notion (« Éval Maths », « Correction des évaluations », « Fiches exercice », le nom de la matière seul) : "notion" vide et "activite": ce qui est écrit ; la Catégorie est celle du nom écrit, sinon de la grille. Créneau illisible : la Catégorie de la grille, "notion" vide, "doute": "Écriture illisible".',
    'Chapitre principal : quand une Catégorie a plusieurs contenus dans la semaine, c\'est celui qui occupe le plus de Périodes, le plus récent à égalité ; l\'appli le retient, écris chaque contenu tel quel.',
    'Doute sur la matière, avec la grille : le contenu ne colle pas avec la matière de la grille (un film sur un créneau de Sciences) ; une case vide de la grille remplie dans le journal (« Retour éval » sur un créneau sans cours), en proposant la matière que suggère le contenu ; une case en alternance, en proposant d\'abord la matière que suggère le contenu. Une case « pas un cours » se lit comme une case vide, mais un contenu qui n\'est pas un cours (« remise du bulletin ») n\'y lève aucun doute.',
  ];
}

// Consignes du tour de repérage (tâche `point`) : l'agent lit les photos du journal et écrit reperage.json. Avec la
// grille active de l'Élève (#270), il lit le journal par jour + numéro de Période ; sans grille, consigne inchangée.
// Avec les attendus du niveau (#282, forme de attendusDuReperage) : il peut relier chaque notion à au plus un attendu de
// sa Catégorie, jamais forcé ; sans liste, consigne inchangée.
export function consignesReperage(profil, categories, grille = null, attendus = null) {
  const listes = Object.entries(attendus ?? {}).filter(([, l]) => l?.length);
  return [
    `Tu lis le journal de classe d'un Élève belge francophone (${profil.niveau ?? 'niveau inconnu'}), photographié pour la semaine. Tu n'écris qu'un fichier : reperage.json.`,
    'Format : { "matieres": [{ "categorie": une de la liste, "notion": le chapitre ou la notion vue cette semaine, en quelques mots ("Les fractions"), "doute": phrase courte si tu n\'es pas sûr, "creneaux": [{ "jour": "mardi", "periodes": [5, 6] }] }], "absences": [{ "jour": "vendredi", "periodes": [1, 2] }] }.',
    `Catégories : ${categories.join(', ')}. Une matière qui n'y correspond pas va dans « Autre ».`,
    'Une seule ligne par Catégorie : si elle a plusieurs contenus dans la semaine, garde le chapitre principal en "notion" et réunis tous ses créneaux. Écriture illisible : laisse "notion" vide et dis-le dans "doute". N\'invente rien : une matière absente du journal n\'est pas listée. Si rien n\'est lisible, écris { "illisible": true }.',
    '"creneaux" : d\'où vient la matière, quand le journal donne les numéros de Période : le jour (lundi à vendredi, en minuscules) et les Périodes (1 à 12). Une accolade ou un trait sur plusieurs Périodes ("3-4") vaut pour toutes. Sans numéro de Période lisible, n\'écris pas de créneau.',
    'Ce qui n\'est pas un cours ne devient jamais une matière : « Absent », gestion de classe, remise du bulletin, auto-évaluation, Communications. Une absence (« Absent » vendredi 1-2) va dans "absences", avec le jour et les Périodes tels qu\'écrits ("periodes": [] s\'il n\'y en a pas) ; la matière manquée n\'est pas listée.',
    'Doute sur la matière : quand tu ne sais pas à quelle matière appartient un créneau (le contenu ne colle pas avec la matière prévue, un créneau sans cours rempli dans le journal, deux matières en alternance), ne tranche pas : ne le mets pas dans "matieres", écris-le dans "doutesMatiere": [{ "creneau": { "jour": "mardi", "periodes": [1, 2] }, "contenu": ce qui est écrit, en quelques mots, "notion": le chapitre ou la notion vue sur ce créneau s\'il y en a une (vide pour une activité comme « Film » ou « Retour éval »), "categories": les Catégories en jeu, 2 au plus, celle que suggère le contenu d\'abord }]. L\'élève choisira.',
    ...(grille?.periodes?.length ? consignesGrille(grille) : []),
    ...(listes.length ? [
      `Attendus du programme de ${profil.niveau ?? 'ce niveau'}, par Catégorie (id : texte) :`,
      ...listes.map(([categorie, l]) => `${categorie} : ${l.map((a, i) => `${i + 1}. ${a.id} : ${a.texte}`).join(' ; ')}`),
      'Pour chaque matière, ajoute "attendu": "<id>" seulement si la notion relève clairement d\'un seul de ces attendus de la même Catégorie ; sinon n\'écris pas "attendu". Ne force jamais un rapprochement, jamais plus d\'un.',
    ] : []),
  ].join('\n');
}

// Objectifs du lesson.json d'un chapitre nouveau : aucun, sauf pour une Leçon d'attendu (#282) dont le premier Objectif
// est l'attendu tel quel, celui dont le Programme lit l'état (etatAttendu, lib/programme.js). `attendu` : son texte.
const objectifsDuChapitre = (attendu) => (attendu
  ? `"objectifs": ${JSON.stringify([attendu])} (l'attendu du programme relié à cette notion, tel quel, en premier Objectif)`
  : '"objectifs": []');

// Consigne du sondage d'une matière non soutenue (#250) : 1 question, 2 de plus sur la même notion après une erreur ;
// une question de rétention sur la notion de la semaine précédente quand c'est son tour ; puis 2 ou 3 questions de veille
// rangées dans la Banque de la Leçon, qui reviendront en Révision du jour comme les autres, sans le dire à l'Élève.
export function consigneSondage({ categorie, notion, nouvelle, retention, attendu = null }) {
  return [
    `[Point de la semaine en ${categorie} : cette semaine, en classe, l'élève a vu « ${notion} ». La mission est fixée, ne pose pas de question de cadrage.`,
    nouvelle
      ? `C'est un chapitre nouveau : écris lesson.json avec la catégorie « ${categorie} », un titre au nom du chapitre et ${objectifsDuChapitre(attendu)}.`
      : 'Ce chapitre continue la Leçon : garde ses Objectifs.',
    `Crée une page très courte (une phrase d'accueil, rien à enseigner) avec un quiz du Kit de 1 question sur « ${notion} », niveau de la classe${retention ? `, plus 1 question sur « ${retention} », vu la semaine précédente, placée après elle` : ''}. Pas de Pré-test ni de Dépassement.`,
    `La suite ne dépend pas de toi : l'appli te dira s'il faut d'autres questions. Ces questions entrent dans la Banque de Questions de la Leçon et reviendront dans les Révisions du jour. Ne dis jamais à l'élève qu'il s'agit d'une veille ou d'un sondage.]`,
  ].join('\n');
}

// Relance du sondage (#250), imposée par l'appli : `n` questions de plus sur la notion, après une erreur.
export function consigneRelanceSondage({ categorie, notion, n }) {
  return `[Point de la semaine en ${categorie} : la question sur « ${notion} » est ratée. Crée une page très courte avec un quiz du Kit d'exactement ${n} questions sur « ${notion} », sans exemple ni leçon, niveau de la classe. Pas de Pré-test ni de Dépassement. Ne dis jamais à l'élève qu'il s'agit d'une veille, d'un sondage ou d'un contrôle.]`;
}

// Réponses données à la notion sondée (true : juste) : les quiz de la Leçon faits depuis `depuis`, hors Pré-test et
// bonus ; du premier, seule la première question compte (la question de rétention vient après elle).
export function reponsesDeSondage(depuis, lecon) {
  const quiz = (lecon?.scores ?? []).filter((x) => !x.pretest && Date.parse(x.date) >= Date.parse(depuis));
  return quiz.flatMap((s, i) => (s.questions ?? []).filter((q) => !q.bonus).slice(0, i === 0 ? 1 : undefined).map((q) => Boolean(q.juste)));
}

// Note sur l'entrée sondée du Point de `semaine` ce qu'il reste à poser : { reste: n } ou 'fini'.
export function noterSondage(fichier, semaine, categorie, reste) {
  const f = normaliser(fichier);
  return { ...f, points: f.points.map((p) => (p.semaine !== semaine ? p : { ...p, matieres: p.matieres.map((m) => (m.categorie === categorie && m.veille ? { ...m, sondage: reste > 0 ? { reste } : 'fini' } : m)) })) };
}

// Consigne du tour d'arrière-plan qui écrit les questions du Point d'une notion (#292, tâche questionsPoint) : un fichier
// questions-point.json, quiz du Kit sans Page de leçon ; `retention` : la notion de la semaine précédente, si c'est le tour
// de la matière (une question de plus, en dernier). Le rôle et la réserve sont posés par l'appli, non par l'agent.
export function consigneQuestionsPoint({ categorie, notion, role, retention = null, attendu = null }) {
  return [
    `[Point de la semaine en ${categorie} : cette semaine, en classe, l'élève a vu « ${notion} ». La mission est fixée, ne pose pas de question de cadrage.`,
    `Écris questions-point.json dans le dossier courant : un quiz du Kit, {"objectifs": [], "questions": [...]}, de 4 questions exactement sur « ${notion} », niveau de la classe${attendu ? `, dans l'esprit de l'attendu « ${attendu} »` : ''}. Pas de Page de leçon, pas de bonus ni de Dépassement, pas de Pré-test. Chaque question porte un id unique ; elle se comprend seule (aucun renvoi à un texte, un schéma ou une carte qui ne seraient pas dans la question).`,
    retention ? `Ajoute après elles 1 question de plus, la cinquième, sur « ${retention} », la notion vue la semaine précédente : c'est une question de rétention.` : '',
    role === 'veille' ? 'Les deux dernières des 4 questions ne seront posées qu\'après une erreur : fais-les un cran plus fines que les deux premières.' : '',
    'Ne dis rien à l\'élève : ce tour se fait en arrière-plan.]',
  ].filter(Boolean).join('\n');
}

// Note l'état des questions du Point d'une matière : 'prete' ou 'non-testee' (fichier du Point, nouvelle valeur).
export function marquerPreparation(fichier, semaine, categorie, etat) {
  const f = normaliser(fichier);
  return { ...f, points: f.points.map((p) => (p.semaine !== semaine ? p : { ...p, matieres: p.matieres.map((m) => (m.categorie === categorie && m.preparation ? { ...m, preparation: etat } : m)) })) };
}

// Diagnostic d'une notion vue au Point (#296) : toutes les réponses à ses questions du Point (Banque de la Leçon, marqueur
// `point` de la semaine et de la matière, hors rétention qui porte sur une autre notion), données au Point ou en Révision
// du jour. `preparation` : état du point.json. « resultat » dès une réponse, sinon « non-testee » (questions non préparées)
// ou « en-attente ». Aucune note : `justes` sur `repondues`, un compte de réponses.
export function diagnosticDeNotion({ questions = [], preparation = null }) {
  const reponses = questions.flatMap((q) => q.journal ?? []);
  const justes = reponses.filter((r) => r.juste === true).length;
  const etat = reponses.length ? 'resultat' : preparation === 'non-testee' ? 'non-testee' : 'en-attente';
  return { etat, justes, repondues: reponses.length };
}

// Ce que la Vue parent dit de chaque matière vue (#292, #296), soutenue ou non, semaine par semaine, la plus récente
// d'abord : le diagnostic de sa notion. Les Points d'avant les questions du Point n'ont pas de `preparation` : ils n'y
// figurent pas. `lecons` : les Leçons lues (leurs `questions`). Aucune note, aucune comparaison.
export function diagnosticsDuPoint(points = [], lecons = []) {
  const banque = lecons.flatMap((l) => l.questions ?? []).filter((q) => q.point);
  return [...points].sort((a, b) => b.semaine.localeCompare(a.semaine))
    .flatMap((p) => p.matieres.filter((m) => m.notion && m.preparation)
      .map((m) => ({
        semaine: p.semaine, categorie: m.categorie, notion: m.notion, lecon: m.lecon ?? null,
        ...diagnosticDeNotion({
          questions: banque.filter((q) => q.point.semaine === p.semaine && q.point.categorie === m.categorie && q.point.role !== 'retention'),
          preparation: m.preparation,
        }),
      })));
}

// Consigne de la première Séance d'une Leçon ouverte par le Point (#298) : la mission est la notion, ni Cadrage ni Pré-test ;
// `diagnostic` : le texte des résultats du Point (blocResultatsDuPoint), qui tient lieu de résultats du Pré-test.
export function consigneDepartPoint({ categorie, notion, attendu = null, diagnostic }) {
  return [
    `[Leçon ouverte par le Point de la semaine en ${categorie} : cette semaine, en classe, l'élève a vu « ${notion} ». La mission est fixée, ne pose pas de question de cadrage et ne crée pas de Pré-test.`,
    `Écris MISSION.md et lesson.json avec la catégorie « ${categorie} », un titre au nom du chapitre et ${objectifsDuChapitre(attendu)} ; ${attendu ? "d'autres " : 'les '}Objectifs viendront ensuite.`,
    diagnostic,
    'Les résultats du Point jouent le rôle des résultats du Pré-test : crée directement la première vraie page, qui commence par un exemple résolu sur ce qui a été raté (ou, si tout a été réussi, par un cran de plus sur la notion), puis des exercices gradués, avec le quiz du Kit.]',
  ].join('\n');
}

// Consigne du tour qui pose les questions du Point dans la Leçon du chapitre.
export function consignePoint({ categorie, notion, nouvelle, attendu = null }) {
  return [
    `[Point de la semaine en ${categorie} : cette semaine, en classe, l'élève a vu « ${notion} ». La mission est fixée, ne pose pas de question de cadrage.`,
    nouvelle
      ? `C'est un chapitre nouveau : écris lesson.json avec la catégorie « ${categorie} », un titre au nom du chapitre et ${objectifsDuChapitre(attendu)} ; ${attendu ? "d'autres " : 'les '}Objectifs viendront après ce point.`
      : 'Ce chapitre continue la Leçon : garde ses Objectifs.',
    `Crée une page très courte (pas de contenu à enseigner, une phrase d'accueil : c'est un point, pas une note) avec un quiz du Kit de 3 ou 4 questions seulement sur « ${notion} », niveau de la classe. Pas de Pré-test ni de Dépassement.`,
    'Après ce quiz, pour une notion ratée, la page suivante commence par un exemple résolu, puis des exercices gradués.]',
  ].join('\n');
}
