// Badges (spec #89, ticket #95) : récompenses au niveau de l'Élève, qui saluent l'effort, les bonnes habitudes et ce
// qui reste en mémoire. Chaque Badge compte quelque chose dans tout l'historique et monte de Palier en Palier
// (bronze, argent, or, diamant) ; la date de chaque Palier se reconstitue depuis l'historique.
// Module pur : il reçoit les Leçons déjà lues (lireLecon), les événements de l'Élève et la date « maintenant » (ms).
// Le fichier de Badges de l'Espace personnel garde les Paliers atteints : la fusion n'en retire jamais (un Badge est
// acquis pour toujours), la progression affichée suit le compte actuel.

import { dateValide as valide, jourDe, jourLocal, jourValide, minuitDu } from './jour.js';
import { activiteParJour, joursAtteints, joursReparesDeSerie, joursTravailles, lendemain, lundiDe, reponsesDeLecon, retenusA, serieDeJours } from './rythme.js';
import { recompensesDeLEleve } from './recompenses.js';
import { joursDeRevisionTerminee } from './revision-du-jour.js';
import { depassementsDesPages } from './store.js';
import { SERIE_MAX } from './revisions.js';
import { meriteCarte } from './cartes.js';

export const PALIERS = ['bronze', 'argent', 'or', 'diamant'];

// Une Famille de Badges : `compter(contexte)` renvoie { compte, jours } : `compte`, le compte actuel (la progression) ;
// `jours`, le jour local (AAAA-MM-JJ) où l'historique a atteint 1, 2, 3… (jours[n - 1] : le jour où il a atteint n).
// Une Famille a trois ou quatre seuils (sans diamant pour trois) et une phrase, montrée dans Mes badges, qui dit ce
// qu'elle salue.
// `contexte` : { lecons, evenements, maintenant, activite, cartes } (activite : voir activiteParJour ; cartes : le fichier
// de cartes de l'Élève, ou null, pour 🚉 Terminus).
export const FAMILLES = [
  { id: 'regulier', emoji: '📅', nom: 'Régulier', phrase: 'Les jours où tu atteins ton Objectif du jour.', seuils: [3, 15, 50, 150], compter: compterRegulier },
  { id: 'revisions', emoji: '🔁', nom: 'Révisions du jour', phrase: 'Les Révisions du jour menées jusqu’au bout.', seuils: [1, 10, 25, 50], compter: compterRevisions },
  { id: 'memoire', emoji: '🧠', nom: 'Mémoire', phrase: 'Les Objectifs qui restent en mémoire.', seuils: [1, 5, 15, 40], compter: compterMemoire },
  { id: 'retour-gagnant', emoji: '💪', nom: 'Retour gagnant', phrase: 'Une question ratée, puis réussie un autre jour.', seuils: [1, 10, 50, 100], compter: compterRetoursGagnants },
  { id: 'curieux', emoji: '🚀', nom: 'Curieux', phrase: 'Les questions bonus réussies.', seuils: [1, 10, 30, 75], compter: compterDepassements },
  { id: 'etoiles', emoji: '⭐', nom: 'Collection d’Étoiles', phrase: 'Les Étoiles que tu gagnes.', seuils: [10, 50, 150, 300], compter: compterEtoiles },
  { id: 'jusquau-bout', emoji: '🏆', nom: 'Jusqu’au bout', phrase: 'Les Leçons de révision terminées par un Défi réussi.', seuils: [1, 3, 10], compter: compterTerminees },
  { id: 'explorateur', emoji: '🧭', nom: 'Explorateur', phrase: 'Des Leçons dans des Catégories différentes.', seuils: [2, 4, 6], compter: compterCategories },
];

// Badges surprise : uniques, cachés tant qu'ils ne sont pas obtenus. `trouver(contexte)` renvoie le jour local où
// l'historique le justifie pour la première fois, ou null. Leur seul Palier s'appelle « unique ».
// `phrase` : ce que la surprise salue, montrée au dos de la carte une fois trouvée, jamais avant. `depuis` (jour local
// AAAA-MM-JJ de la livraison, ticket #219) : `trouver` ignore tout événement antérieur, donc aucune rétroactivité ; les
// trois premières surprises n'en ont pas (elles sont attribuées d'office d'après l'historique, #97).
export const PALIER_SURPRISE = 'unique';
const DEPUIS_RYTHME = '2026-11-11';
const DEPUIS_CURIOSITE = '2026-11-11'; // groupe « Curiosité et exploration » (#221)
const DEPUIS_MEMOIRE = '2026-11-11'; // groupe « Mémoire et progression » (#220)
export const SURPRISES = [
  { id: 'content-de-te-revoir', emoji: '👋', nom: 'Content de te revoir', phrase: 'Tu reprends ton Rythme après une pause.', trouver: trouverRetour },
  { id: 'mission-elargie', emoji: '🗺️', nom: 'Mission élargie', phrase: 'Tu as élargi ta mission avec de nouveaux Objectifs.', trouver: trouverMissionElargie },
  { id: 'pret-pour-le-controle', emoji: '🎯', nom: 'Prêt pour le contrôle', phrase: 'Une Révision du jour finie, la veille du contrôle.', trouver: trouverPretPourControle },
  { id: 'sept-d-un-coup', emoji: '🔥', nom: 'Sept d’un coup', phrase: 'Sept jours d’affilée dans ta Série de jours.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverSerie(c, 7, DEPUIS_RYTHME) },
  { id: 'mois-complet', emoji: '🗓️', nom: 'Mois complet', phrase: 'Trente jours d’affilée dans ta Série de jours.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverSerie(c, 30, DEPUIS_RYTHME) },
  { id: 'semaine-pleine', emoji: '📆', nom: 'Semaine pleine', phrase: 'Une semaine entière de travail, du lundi au dimanche.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverSemainePleine(c, DEPUIS_RYTHME) },
  { id: 'reparti', emoji: '🩹', nom: 'Reparti !', phrase: 'Tu as réparé ta Série de jours et tu repars.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverReparti(c, DEPUIS_RYTHME) },
  { id: 'centenaire', emoji: '💯', nom: 'Centenaire', phrase: 'Cent jours où tu as travaillé.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverCentenaire(c, DEPUIS_RYTHME) },
  { id: 'rentree', emoji: '🎒', nom: 'Rentrée', phrase: 'Tu as travaillé en septembre.', depuis: DEPUIS_RYTHME, trouver: (c) => trouverRentree(c, DEPUIS_RYTHME) },
  // Groupe « Curiosité et exploration » (#221).
  { id: 'correspondance', emoji: '🔀', nom: 'Correspondance', phrase: 'Deux Catégories différentes travaillées le même jour.', depuis: DEPUIS_CURIOSITE, trouver: (c) => trouverCorrespondance(c, DEPUIS_CURIOSITE) },
  { id: 'trois-d-un-coup', emoji: '🚀', nom: 'Trois d’un coup', phrase: 'Trois questions bonus réussies en une seule journée.', depuis: DEPUIS_CURIOSITE, trouver: (c) => trouverTroisDUnCoup(c, DEPUIS_CURIOSITE) },
  { id: 'curieux-de-tout', emoji: '🌍', nom: 'Curieux de tout', phrase: 'Des questions bonus réussies dans trois Catégories différentes.', depuis: DEPUIS_CURIOSITE, trouver: (c) => trouverCurieuxDeTout(c, DEPUIS_CURIOSITE) },
  { id: 'serie-pleine', emoji: '🔟', nom: 'Série pleine', phrase: 'Une Révision du jour de dix Questions, finie.', depuis: DEPUIS_CURIOSITE, trouver: (c) => trouverSeriePleine(c, DEPUIS_CURIOSITE) },
  { id: 'cliche', emoji: '📸', nom: 'Cliché !', phrase: 'Une Leçon créée à partir d’une photo.', depuis: DEPUIS_CURIOSITE, trouver: (c) => trouverCliche(c, DEPUIS_CURIOSITE) },
  ...surprisesMemoire(),
];

// Pause qui vaut l'accueil « Content de te revoir » : « plus de 14 jours » sans Jour travaillé, soit au moins 15 jours
// vides entre deux Jours travaillés (du 1er au 17 : les 15 jours du 2 au 16 sont vides).
const JOURS_VIDES_MIN = 15;

// 📅 Jours où l'Objectif du jour est atteint, jusqu'à aujourd'hui.
function compterRegulier({ activite, maintenant }) {
  const jours = joursAtteints(activite, maintenant);
  return { compte: jours.length, jours };
}

// 🔁 Jours avec une Révision du jour menée jusqu'au bout (pour le passé : avec au moins une réponse de Révision du jour,
// voir joursDeRevisionTerminee).
function compterRevisions({ lecons, evenements, maintenant }) {
  const jours = joursDeRevisionTerminee(lecons, evenements, maintenant);
  return { compte: jours.length, jours };
}

// 🚀 Dépassements réussis (une question bonus réussie, une fois par page) de toutes les Leçons, chacun daté de son jour.
function compterDepassements(contexte) {
  const jours = depassementsParCategorie(contexte).map((d) => d.jour);
  return { compte: jours.length, jours };
}
// ⭐ Étoiles (Leçons et Révisions du jour) de l'Élève, chacune datée du jour où elle a été gagnée.
function compterEtoiles(contexte) {
  const jours = recompensesDeLEleve(contexte).etoiles;
  return { compte: jours.length, jours };
}

// 🧠 Objectifs devenus Retenus, dans les Leçons qui ont une Banque de Questions. Compte actuel : Objectifs Retenus
// aujourd'hui (un Objectif oublié en sort). Jours : rejoués avec retenusA (comme le récapitulatif de la semaine) juste
// après chaque score et chaque réponse ; le total n'est daté que la première fois qu'il atteint chaque valeur.
function compterMemoire({ lecons }) {
  const avecBanque = lecons.filter((l) => (l.questions ?? []).length > 0);
  const etapes = avecBanque.flatMap((l, n) => {
    const dates = reponsesDeLecon(l).map((x) => Date.parse(x.date));
    return [...new Set(dates)].map((instant) => ({ n, instant, retenus: retenusA(l, instant + 1).filter(Boolean).length }));
  }).sort((x, y) => x.instant - y.instant);
  const parLecon = avecBanque.map(() => 0);
  const jours = [];
  for (const { n, instant, retenus } of etapes) {
    parLecon[n] = retenus;
    const total = parLecon.reduce((t, r) => t + r, 0);
    while (jours.length < total) jours.push(jourLocal(instant));
  }
  return { compte: avecBanque.reduce((t, l) => t + (l.objectifs ?? []).filter((o) => o.retenu).length, 0), jours };
}

// 💪 Questions ratées (réponse fausse, juste en partie ou « Je ne sais pas ») puis réussies entièrement un autre jour
// local, une fois par Question, datées du jour de cette réussite. Les réponses aux Variantes sont dans le journal de
// leur Question. Les anciennes Leçons sans Banque n'ont pas de Questions : elles ne comptent pas.
function compterRetoursGagnants({ lecons }) {
  const jours = [];
  for (const q of lecons.flatMap((l) => l.questions ?? [])) {
    const reponses = (q.journal ?? []).filter((r) => valide(r.date)).sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
    let rate = null; // jour de la première réponse ratée
    const reussite = reponses.find((r) => {
      const jour = jourDe(r.date);
      if (r.juste !== true) rate ??= jour;
      return r.juste === true && rate !== null && jour > rate;
    });
    if (reussite) jours.push(jourDe(reussite.date));
  }
  return { compte: jours.length, jours: jours.sort() };
}

// 🏆 Leçons terminées (Défi réussi), datées de leur fin.
function compterTerminees({ lecons }) {
  const jours = lecons.filter((l) => valide(l.terminee)).map((l) => jourDe(l.terminee)).sort();
  return { compte: jours.length, jours };
}

// 🧭 Catégories ayant au moins une Leçon, chacune datée de la création de sa première Leçon (sans date : aujourd'hui).
function compterCategories({ lecons, maintenant }) {
  const premiere = new Map(); // Catégorie → jour de création de sa première Leçon
  for (const l of lecons) {
    const jour = valide(l.creee) ? jourDe(l.creee) : jourLocal(maintenant);
    if (!(premiere.get(l.categorie) <= jour)) premiere.set(l.categorie, jour);
  }
  return { compte: premiere.size, jours: [...premiere.values()].sort() };
}

// « Content de te revoir » : le premier Jour travaillé qui suit au moins JOURS_VIDES_MIN jours vides.
function trouverRetour({ lecons }) {
  const jours = joursTravailles(lecons);
  return jours.find((jour, i) => i > 0 && jourLocal(minuitDu(jours[i - 1], JOURS_VIDES_MIN + 1)) <= jour) ?? null;
}

// « Mission élargie » : le jour de la première Leçon libre élargie (Objectifs ajoutés à sa mission), d'après l'événement
// `mission-elargie` que le serveur note quand cela arrive. Les Objectifs ne sont pas datés : rien ne montre sans
// ambiguïté un élargissement passé, ce badge ne s'attribue donc pas d'après l'historique d'avant cet événement.
function trouverMissionElargie({ evenements }) {
  return evenements.filter((e) => e.type === 'mission-elargie' && valide(e.date)).map((e) => jourDe(e.date)).sort()[0] ?? null;
}

// « Prêt pour le contrôle » : le premier jour où une Révision du jour a été menée jusqu'au bout (événements, et règle
// du passé, voir joursDeRevisionTerminee) la veille de la date de contrôle d'une Leçon de révision.
function trouverPretPourControle({ lecons, evenements, maintenant }) {
  const veilles = new Set(lecons.filter((l) => l.mode === 'revision' && jourValide(l.dateControle)).map((l) => jourLocal(minuitDu(l.dateControle, -1))));
  return joursDeRevisionTerminee(lecons, evenements, maintenant).find((jour) => veilles.has(jour)) ?? null;
}

// Surprises du groupe « Rythme » (#219). Chacune cherche les jours où son événement a lieu, garde ceux qui sont du jour
// `depuis` ou après, et rend le premier : un événement antérieur à la livraison ne donne rien (pas de rétroactivité).
const premierDepuis = (jours, depuis) => [...jours].sort().find((j) => j >= depuis) ?? null;

// Midi du jour local : l'instant où l'on regarde la Série de jours « ce jour-là ».
const midi = (jour) => minuitDu(jour) + 12 * 3_600_000;

// 🔥 🗓️ Série de jours de `n` : le jour où une Série de jours atteint `n` (une série qui l'avait atteint avant
// `depuis` et qui dure encore ne compte pas : seul le jour de l'atteinte est un événement).
function trouverSerie({ activite, maintenant }, n, depuis) {
  const atteints = joursAtteints(activite, maintenant);
  const jours = [];
  let avant = 0;
  for (const jour of atteints) {
    const longueur = serieDeJours(activite, midi(jour)).jours;
    if (longueur >= n && avant < n) jours.push(jour);
    avant = longueur;
  }
  return premierDepuis(jours, depuis);
}

// 📆 Semaine pleine : les 7 jours d'une semaine, du lundi au dimanche, sont des Jours travaillés ; daté du dimanche.
function trouverSemainePleine({ lecons }, depuis) {
  const parSemaine = Map.groupBy(joursTravailles(lecons), lundiDe);
  return premierDepuis([...parSemaine].filter(([, jours]) => jours.length === 7).map(([, jours]) => jours.at(-1)), depuis);
}

// 🩹 Reparti ! : une Série de jours réparée, datée du jour de la réparation (le lendemain du jour manqué).
function trouverReparti({ activite, maintenant }, depuis) {
  return premierDepuis(joursReparesDeSerie(activite, maintenant).map(lendemain), depuis);
}

// 💯 Centenaire : le 100e Jour travaillé.
function trouverCentenaire({ lecons }, depuis) {
  return premierDepuis(joursTravailles(lecons).slice(99, 100), depuis); // le 100e, s'il existe
}

// 🎒 Rentrée : le premier Jour travaillé d'un mois de septembre (celui d'une année avant `depuis` ne compte pas).
function trouverRentree({ lecons }, depuis) {
  return premierDepuis(joursTravailles(lecons).filter((j) => j.slice(5, 7) === '09'), depuis);
}

// Surprises du groupe « Curiosité et exploration » (#221), sur le même modèle : le premier jour où l'événement a lieu,
// à partir de `depuis`.

// 🔀 Correspondance : un jour où des réponses (quiz de page, Pré-test, Révision du jour) ont été données dans des Leçons
// d'au moins deux Catégories différentes.
function trouverCorrespondance({ lecons }, depuis) {
  const parJour = new Map(); // jour → Catégories travaillées ce jour-là
  for (const l of lecons) for (const jour of reponsesDeLecon(l).map((x) => jourDe(x.date))) parJour.set(jour, (parJour.get(jour) ?? new Set()).add(l.categorie));
  return premierDepuis([...parJour].filter(([, categories]) => categories.size >= 2).map(([jour]) => jour), depuis);
}

// Dépassements réussis de l'Élève, chacun avec son jour local et la Catégorie de sa Leçon (un sans date compte pour
// aujourd'hui, comme dans recompensesDeLEleve), du plus ancien au plus récent.
function depassementsParCategorie({ lecons, maintenant }) {
  return lecons.flatMap((l) => depassementsDesPages(l.scores ?? [], l.mode).map((f) => ({ jour: jourLocal(valide(f.date) ? Date.parse(f.date) : maintenant), categorie: l.categorie })))
    .sort((x, y) => x.jour.localeCompare(y.jour));
}

// 🚀 Trois d'un coup : un jour où 3 questions bonus ont été réussies (3 Dépassements réussis).
function trouverTroisDUnCoup(contexte, depuis) {
  const parJour = Map.groupBy(depassementsParCategorie(contexte), (d) => d.jour);
  return premierDepuis([...parJour].filter(([, depassements]) => depassements.length >= 3).map(([jour]) => jour), depuis);
}

// 🌍 Curieux de tout : le jour du Dépassement réussi qui apporte la 3e Catégorie différente.
function trouverCurieuxDeTout(contexte, depuis) {
  const vues = new Set();
  const jour = depassementsParCategorie(contexte).find(({ categorie }) => vues.add(categorie).size >= 3)?.jour;
  return jour ? premierDepuis([jour], depuis) : null;
}

// 🔟 Série pleine : une Révision du jour menée jusqu'au bout avec 10 Questions servies (le nombre est noté dans
// l'événement `revision-terminee` ; une fin sans nombre, ancienne, ne dit pas la taille de la série : elle ne compte pas).
function trouverSeriePleine({ evenements }, depuis) {
  return premierDepuis(evenements.filter((e) => e.type === 'revision-terminee' && valide(e.date) && e.questions >= SERIE_MAX).map((e) => jourDe(e.date)), depuis);
}

// 📸 Cliché ! : le jour d'une Leçon créée à partir d'un Document source image, d'après l'événement `photo-lecon` que le
// serveur note à la création (comme `mission-elargie`).
function trouverCliche({ evenements }, depuis) {
  return premierDepuis(evenements.filter((e) => e.type === 'photo-lecon' && valide(e.date)).map((e) => jourDe(e.date)), depuis);
}

// ---------------------------------------------------------------------------------------------------------------
// Surprises du groupe « Mémoire et progression » (#220), sur le même principe : `depuis`, première fois, sans rétroactivité.
function surprisesMemoire() {
  const depuis = DEPUIS_MEMOIRE;
  return [
    { id: 'terminus', emoji: '🚉', nom: 'Terminus', phrase: 'Une Leçon est devenue Acquise : sa carte de ligne est à toi.', depuis, trouver: (c) => trouverTerminus(c, depuis) },
    { id: 'haut-niveau', emoji: '🏔️', nom: 'Haut niveau', phrase: 'Une de tes Leçons libres a atteint le Niveau 5.', depuis, trouver: (c) => trouverNiveau(c, 5, depuis) },
    { id: 'sommet', emoji: '🌋', nom: 'Sommet', phrase: 'Une de tes Leçons libres a atteint le Niveau 10.', depuis, trouver: (c) => trouverNiveau(c, 10, depuis) },
    { id: 'ca-tient-bon', emoji: '🏗️', nom: 'Ça tient bon', phrase: 'Un Objectif Retenu l’est encore trente jours plus tard.', depuis, trouver: (c) => trouverCaTientBon(c, depuis) },
    { id: 'remis-sur-les-rails', emoji: '🛤️', nom: 'Remis sur les rails', phrase: 'Un Objectif oublié est de nouveau Retenu.', depuis, trouver: (c) => trouverRemisSurLesRails(c, depuis) },
    { id: 'idee-corrigee', emoji: '💡', nom: 'Idée corrigée', phrase: 'Sûr de toi, mais faux : un autre jour, tu as trouvé juste.', depuis, trouver: (c) => trouverIdeeCorrigee(c, depuis) },
    { id: 'a-l-heure', emoji: '⏰', nom: 'À l’heure', phrase: 'Une Leçon de révision terminée avant le jour du contrôle.', depuis, trouver: (c) => trouverAHeure(c, depuis) },
  ];
}

// Niveaux de Leçon qui font un événement `niveau-atteint` (🏔️ Niveau 5, 🌋 Niveau 10).
export const NIVEAUX_SURPRISE = [5, 10];

// Niveaux de NIVEAUX_SURPRISE qu'une Leçon libre vient de franchir (de `avant` à `apres`, null : pas de niveau), à noter
// comme événements `niveau-atteint` ; un niveau déjà noté pour cette Leçon (`evenements`, `lecon` : son identifiant)
// ne l'est pas deux fois, même si le niveau a baissé puis remonté. Un saut de 4 à 10 franchit 5 et 10.
export function niveauxFranchis(avant, apres, evenements, lecon) {
  return NIVEAUX_SURPRISE.filter((n) => (avant ?? 0) < n && (apres ?? 0) >= n
    && !evenements.some((e) => e.type === 'niveau-atteint' && e.lecon === lecon && e.niveau === n));
}

// 🚉 Terminus : le jour où une Leçon est devenue Acquise, carte de ligne gagnée (lib/cartes.js). Sans livraison des cartes,
// rien ; une Leçon écartée à la livraison n'en donne pas. Une Acquise que le fichier de cartes ne connaît pas encore
// l'est à l'instant du calcul : aujourd'hui.
function trouverTerminus({ lecons, cartes, maintenant }, depuis) {
  if (!cartes?.livraison) return null;
  const connues = Object.values(cartes.cartes ?? {}).map((c) => c.jourAcquisition).filter(Boolean);
  const nouvelles = lecons.filter((l) => meriteCarte(l) && !(cartes.ecartees ?? []).includes(l.id) && !Object.hasOwn(cartes.cartes ?? {}, l.id));
  return premierDepuis([...connues, ...nouvelles.map(() => jourLocal(maintenant))], depuis);
}

// 🏔️ 🌋 Le premier jour où l'événement `niveau-atteint` du niveau `n` a été noté (une Leçon libre l'a franchi).
function trouverNiveau({ evenements }, n, depuis) {
  return premierDepuis(evenements.filter((e) => e.type === 'niveau-atteint' && e.niveau === n && valide(e.date)).map((e) => jourDe(e.date)), depuis);
}

// Périodes pendant lesquelles chaque Objectif d'une Leçon est Retenu, rejouées avec retenusA après chaque réponse :
// [{ debut, fin }] par Objectif (`fin` : l'instant de la réponse qui l'a fait oublier, null s'il l'est encore).
function periodesRetenues(lecon) {
  const instants = [...new Set(reponsesDeLecon(lecon).map((x) => Date.parse(x.date)))].sort((x, y) => x - y);
  const parObjectif = [];
  for (const instant of instants) {
    const retenus = retenusA(lecon, instant + 1);
    retenus.forEach((retenu, i) => {
      const periodes = (parObjectif[i] ??= []);
      const derniere = periodes.at(-1);
      if (retenu && !derniere?.ouverte) periodes.push({ debut: instant, fin: null, ouverte: true });
      else if (!retenu && derniere?.ouverte) Object.assign(derniere, { fin: instant, ouverte: false });
    });
  }
  return parObjectif.map((periodes) => periodes.map(({ debut, fin }) => ({ debut, fin })));
}

// 🏗️ Ça tient bon : un Objectif Retenu depuis 30 jours (le jour de son Retenu + 30), toujours Retenu ce jour-là ; daté du
// 30e jour. Le seuil de 30 jours est un choix, sans cadre (hypothèse à mesurer).
const JOURS_QUI_TIENNENT = 30;
function trouverCaTientBon({ lecons, maintenant }, depuis) {
  const aujourdhui = jourLocal(maintenant);
  const jours = lecons.flatMap(periodesRetenues).flat().flatMap(({ debut, fin }) => {
    const jour = jourLocal(minuitDu(jourLocal(debut), JOURS_QUI_TIENNENT));
    return jour <= aujourdhui && (fin === null || jourLocal(fin) > jour) ? [jour] : [];
  });
  return premierDepuis(jours, depuis);
}

// 🛤️ Remis sur les rails : un Objectif oublié redevient Retenu (sa deuxième période Retenu ou une suivante), daté du jour
// où il l'est de nouveau.
function trouverRemisSurLesRails({ lecons }, depuis) {
  return premierDepuis(lecons.flatMap(periodesRetenues).flatMap((periodes) => periodes.slice(1).map(({ debut }) => jourLocal(debut))), depuis);
}

// 💡 Idée corrigée : une réponse fausse donnée « sûr » (Confiance), puis réussie entièrement un autre jour local, une fois
// par Question (la première réussite après l'erreur) ; « Je ne sais pas » ne compte pas (il n'a pas de Confiance).
function trouverIdeeCorrigee({ lecons }, depuis) {
  const jours = lecons.flatMap((l) => l.questions ?? []).flatMap((q) => {
    const reponses = (q.journal ?? []).filter((r) => valide(r.date)).sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
    const erreur = reponses.find((r) => r.juste !== true && r.sur === true && !r.jeNeSaisPas);
    const reussite = erreur && reponses.find((r) => r.juste === true && jourDe(r.date) > jourDe(erreur.date));
    return reussite ? [jourDe(reussite.date)] : [];
  });
  return premierDepuis(jours, depuis);
}

// ⏰ À l'heure : une Leçon de révision terminée (Défi réussi) un jour avant sa date de contrôle, datée de sa fin.
function trouverAHeure({ lecons }, depuis) {
  const jours = lecons.filter((l) => l.mode === 'revision' && valide(l.terminee) && jourValide(l.dateControle) && jourDe(l.terminee) < l.dateControle)
    .map((l) => jourDe(l.terminee));
  return premierDepuis(jours, depuis);
}

// Badges calculés depuis l'historique : pour chaque Famille, { id, emoji, nom, phrase, seuils, compte, meilleur, paliers },
// `meilleur` étant le plus haut compte jamais atteint (il ne recule pas quand le compte actuel baisse) et `paliers`
// les Paliers atteints d'après l'historique, chacun avec son jour : [{ palier, jour }] ; puis chaque badge
// surprise, { id, emoji, nom, surprise: true, paliers } (un seul Palier, « unique », une fois trouvé).
// `familles` et `surprises` : FAMILLES et SURPRISES par défaut.
// `objectif` : règle de l'Objectif du jour du Profil (regleObjectif, lib/temps-actif.js), en activité par défaut (#243).
export function calculerBadges({ lecons = [], evenements = [], maintenant, cartes = null, objectif }, { familles = FAMILLES, surprises = SURPRISES } = {}) {
  const contexte = { lecons, evenements, maintenant, cartes, activite: activiteParJour(lecons, { evenements, objectif }) };
  return [
    ...familles.map(({ id, emoji, nom, phrase, seuils, compter }) => {
      const { compte, jours } = compter(contexte);
      const paliers = seuils.flatMap((seuil, i) => (jours.length >= seuil ? [{ palier: PALIERS[i], jour: jours[seuil - 1] }] : []));
      return { id, emoji, nom, phrase, seuils, compte, meilleur: jours.length, paliers };
    }),
    ...surprises.map(({ id, emoji, nom, phrase, trouver }) => {
      const jour = trouver(contexte);
      return { id, emoji, nom, ...(phrase && { phrase }), surprise: true, paliers: jour ? [{ palier: PALIER_SURPRISE, jour }] : [] };
    }),
  ];
}

// Fichier de Badges de l'Espace personnel : { version, vuJusquau, accueil, badges: { id: { palier: { jour, ajoute } } } }.
// `jour` : jour local (reconstitué) où le Palier a été atteint ; `ajoute` : date ISO de son entrée dans le fichier, qui
// le rend « Nouveau » tant qu'elle est postérieure à `vuJusquau` (dernière ouverture de Mes badges). `accueil` : mot
// d'accueil à montrer à la prochaine ouverture (Badges attribués d'office).
//
// Fusion du calcul (calculerBadges) avec le fichier (null : jamais calculé) à `maintenant` : { fichier, nouveaux }.
// Ajoute les Paliers nouvellement atteints et n'en retire jamais. `nouveaux` : [{ id, palier, jour }], à annoncer.
// Premier calcul : tout ce que l'historique justifie est attribué d'office, daté, sans annonce ni « Nouveau », avec le
// mot d'accueil s'il y a au moins un Palier. Rien de nouveau : le même fichier, à ne pas réécrire.
export function fusionnerBadges(fichier, calcul, maintenant) {
  const ajoute = new Date(maintenant).toISOString();
  const premier = fichier === null || fichier === undefined;
  const avant = premier ? { version: 1, vuJusquau: ajoute, accueil: false, badges: {} } : fichier;
  const nouveaux = calcul.flatMap(({ id, paliers }) =>
    paliers.filter(({ palier }) => !avant.badges[id]?.[palier]).map(({ palier, jour }) => ({ id, palier, jour })));
  if (!premier && !nouveaux.length) return { fichier, nouveaux: [] };
  const badges = structuredClone(avant.badges);
  for (const { id, palier, jour } of nouveaux) (badges[id] ??= {})[palier] = { jour, ajoute };
  return {
    fichier: { ...avant, badges, ...(premier && { accueil: nouveaux.length > 0 }) },
    nouveaux: premier ? [] : nouveaux,
  };
}

// Paliers de Badge obtenus d'après le fichier de Badges (jamais retirés), nommés d'après le calcul (calculerBadges) :
// [{ id, emoji, nom, palier, jour, ajoute }], pour Mes badges, son calendrier et la Vue parent.
export const paliersObtenus = (fichier, calcul) => calcul.flatMap(({ id, emoji, nom }) =>
  Object.entries(fichier?.badges?.[id] ?? {}).map(([palier, { jour, ajoute }]) => ({ id, emoji, nom, palier, jour, ajoute })));

// Ouverture de Mes badges à `maintenant` : plus rien n'est « Nouveau », le mot d'accueil a été lu.
export const marquerVu = (fichier, maintenant) => ({ ...fichier, vuJusquau: new Date(maintenant).toISOString(), accueil: false });

// Vue de Mes badges à partir du fichier (Paliers obtenus, jamais retirés) et du calcul (compte actuel) :
// { collection, nouveaux, dernier, accueil }.
// `collection` : chaque Famille (puis chaque badge surprise obtenu, { id, emoji, nom, surprise, palier, jour }), { id, emoji, nom, phrase, compte, paliers: [{ palier, seuil, jour }], palier, prochain, avance } :
// `jour` d'un Palier pas encore obtenu : null ; `palier` : le plus haut obtenu (null) ; `prochain` : { palier, seuil }
// du prochain à atteindre (null quand tout est obtenu) ; `avance` : de 0 à 1, le chemin fait depuis le dernier Palier
// obtenu vers le prochain, d'après le meilleur compte, pour le tronçon rempli en partie de la ligne du Badge. Elle ne
// recule pas, comme un Palier ne redescend pas. null avant le premier Palier (« À découvrir », sans décompte) et quand
// tout est obtenu.
// `nouveaux` et `dernier` : Paliers { id, emoji, nom, palier, jour }, gagnés depuis la dernière ouverture et le plus récent.
export function vueMesBadges(fichier, calcul) {
  const obtenus = fichier?.badges ?? {};
  const vuJusquau = fichier?.vuJusquau ?? '';
  const collection = calcul.flatMap(({ id, emoji, nom, phrase, seuils, compte, meilleur = compte, surprise }) => {
    if (surprise) {
      const obtenu = obtenus[id]?.[PALIER_SURPRISE];
      return obtenu ? [{ id, emoji, nom, ...(phrase && { phrase }), surprise: true, palier: PALIER_SURPRISE, jour: obtenu.jour }] : []; // caché sinon
    }
    const paliers = seuils.map((seuil, i) => ({ palier: PALIERS[i], seuil, jour: obtenus[id]?.[PALIERS[i]]?.jour ?? null }));
    const atteints = paliers.filter((p) => p.jour);
    const prochain = paliers.find((p) => !p.jour);
    const depuis = atteints.at(-1)?.seuil ?? 0;
    const avance = atteints.length && prochain ? Math.min(Math.max((meilleur - depuis) / (prochain.seuil - depuis), 0), 1) : null;
    return [{ id, emoji, nom, phrase, compte, paliers, palier: atteints.at(-1)?.palier ?? null, prochain: prochain ? { palier: prochain.palier, seuil: prochain.seuil } : null, avance }];
  });
  const gagnes = paliersObtenus(fichier, calcul)
    .sort((x, y) => x.jour.localeCompare(y.jour) || x.ajoute.localeCompare(y.ajoute) || PALIERS.indexOf(x.palier) - PALIERS.indexOf(y.palier));
  const sansDate = ({ ajoute, ...p }) => p;
  return {
    collection,
    nouveaux: gagnes.filter((p) => p.ajoute > vuJusquau).map(sansDate),
    dernier: gagnes.length ? sansDate(gagnes.at(-1)) : null,
    accueil: fichier?.accueil === true,
  };
}
