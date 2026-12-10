// Récompenses de l'Élève (spec #89, ticket #96) : ses Étoiles et ses Fusées, toutes Leçons et Révisions du jour
// confondues, chacune datée du jour local où elle a été gagnée. Elles servent aux Badges ⭐ Collection d'Étoiles et
// 🚀 Curieux, au total de Mes badges et à la Vue parent. Module pur : il reçoit les Leçons déjà lues (lireLecon), les
// événements de l'Élève (lireEvenements) et la date « maintenant » (ms).

import { dateValide as valide, jourDe, jourLocal } from './jour.js';
import { HttpError } from './http-error.js';
import { etoilesDesPages, fuseesDesPages, estPretest, depassementReussi, QUIZ_REUSSI } from './store.js';
import { joursEtoileRevisionDuJour, etoileDuJourGagnee } from './revision-du-jour.js';
import { reponsesDeRevision } from './rythme.js';

// Étoiles d'une Leçon, chacune datée (date ISO, null pour un ancien score sans date). En Leçon libre : une par page
// réussie. En Leçon de révision, les 3 Étoiles nommées (voir etoilesLecon) : quiz et bonus datés par le premier score
// qui les a gagnées, defi par la fin de la Leçon.
function etoilesDeLecon({ scores = [], mode, terminee }) {
  if (mode === 'libre') return etoilesDesPages(scores, mode).map((e) => e.date);
  const comptes = scores.filter((s) => !estPretest(s));
  const quiz = comptes.find((s) => s.defi !== true && s.score >= QUIZ_REUSSI);
  const bonus = comptes.find((s) => depassementReussi(s.bonus));
  return [quiz, bonus].filter(Boolean).map((s) => s.date ?? null).concat(terminee ? [terminee] : []);
}

// Étoile de l'Objectif du jour (#243) : une au plus par jour, à l'Élève, notée par l'événement `objectif-atteint` à la fin
// d'une Page de leçon ou d'une Révision du jour où l'objectif est atteint (dans les deux modes). Aucune rétroactivité :
// les jours atteints avant cet événement n'en rapportent pas. Jours locaux triés, chacun une fois.
export const joursObjectifAtteint = (evenements = []) =>
  [...new Set(evenements.filter((e) => e?.type === 'objectif-atteint' && valide(e.date)).map((e) => jourDe(e.date)))].sort();

// L'Objectif du jour atteint à `maintenant` (ms) rapporte-t-il encore son Étoile ? Non si elle est déjà notée ce jour-là.
export const etoileObjectifARecevoir = (evenements = [], maintenant) => !joursObjectifAtteint(evenements).includes(jourLocal(maintenant));

// L'Étoile de l'Objectif du jour notée à `maintenant` (ms) par le Temps actif, sans geste qui l'annonce (`aAnnoncer`),
// attend-elle encore son annonce ? Oui tant qu'aucun événement `objectif-annonce` n'est noté ce jour-là.
export function objectifAAnnoncer(evenements = [], maintenant) {
  const ceJour = (type) => evenements.some((e) => e?.type === type && valide(e.date) && jourDe(e.date) === jourLocal(maintenant) && (type !== 'objectif-atteint' || e.aAnnoncer === true));
  return ceJour('objectif-atteint') && !ceJour('objectif-annonce');
}

// Étoile des bonnes réponses en révision : une toutes les BONNES_PAR_ETOILE bonnes réponses données en révision le même
// jour local (Révision du jour comme Révision de Leçon), toutes Leçons confondues. Notée par l'événement
// `bonnes-reponses` { date, total }, où `total` est le nombre de bonnes réponses du jour atteint. Aucune rétroactivité :
// seules les Étoiles notées comptent. Les anciens événements `cinq-bonnes` { date, total } (une Étoile toutes les 5
// bonnes réponses, total cumulé) restent comptés tels quels.
export const BONNES_PAR_ETOILE = 10;

// Étoiles de révision du jour : celle de la Révision du jour menée jusqu'au bout et celles des bonnes réponses, ensemble
// ETOILES_REVISION_PAR_JOUR au plus. Au-delà, réviser compte toujours (mémoire, Maîtrise, Objectif du jour), sans Étoile :
// répondre vite et beaucoup ne rapporte pas plus qu'un travail soigné. Hypothèse à mesurer (docs/cadres-scientifiques.md).
export const ETOILES_REVISION_PAR_JOUR = 2;

// Événements d'Étoile de bonnes réponses (anciens `cinq-bonnes` compris) bien datés, chaque total une fois par jour
// (`cinq-bonnes` : une fois en tout, son total étant cumulé).
function etoilesDeBonnes(evenements = []) {
  const vus = new Set();
  return evenements.filter((e) => {
    if (!['bonnes-reponses', 'cinq-bonnes'].includes(e?.type) || !valide(e.date)) return false;
    const cle = e.type === 'cinq-bonnes' ? `cinq/${e.total}` : `${jourDe(e.date)}/${e.total}`;
    return !vus.has(cle) && vus.add(cle);
  });
}

// Étoiles de révision déjà gagnées le jour de `maintenant` (ms) : série terminée et bonnes réponses.
export const etoilesDeRevisionDuJour = (evenements = [], maintenant) =>
  etoilesDeBonnes(evenements).filter((e) => jourDe(e.date) === jourLocal(maintenant)).length + (etoileDuJourGagnee(evenements, maintenant) ? 1 : 0);

// Reste-t-il de la place sous le plafond des Étoiles de révision du jour de `maintenant` ?
export const sousLePlafondDeRevision = (evenements = [], maintenant) => etoilesDeRevisionDuJour(evenements, maintenant) < ETOILES_REVISION_PAR_JOUR;

// Bonnes réponses de révision de l'Élève données le jour de `maintenant` (ms), toutes Leçons confondues.
export const bonnesReponsesDuJour = (lecons = [], maintenant) =>
  lecons.flatMap(reponsesDeRevision).filter((r) => r.juste === true && jourDe(r.date) === jourLocal(maintenant)).length;

// Une Étoile est-elle due : la bonne réponse qui vient d'être donnée porte le total du jour à un multiple de
// BONNES_PAR_ETOILE qu'aucun événement `bonnes-reponses` de ce jour n'a encore noté, sous le plafond du jour. Renvoie ce
// total, ou null.
export function totalBonnesARecevoir(lecons = [], evenements = [], maintenant) {
  const total = bonnesReponsesDuJour(lecons, maintenant);
  if (total === 0 || total % BONNES_PAR_ETOILE !== 0 || !sousLePlafondDeRevision(evenements, maintenant)) return null;
  const notee = evenements.some((e) => e?.type === 'bonnes-reponses' && e.total === total && valide(e.date) && jourDe(e.date) === jourLocal(maintenant));
  return notee ? null : total;
}

// Jours locaux des Étoiles des bonnes réponses (voir etoilesDeBonnes).
export const joursBonnesReponses = (evenements = []) => etoilesDeBonnes(evenements).map((e) => jourDe(e.date)).sort();

// Étoiles et Fusées de l'Élève, sous forme de jours locaux triés (AAAA-MM-JJ), un par récompense :
// { etoiles, fusees }. Étoiles : celles des Leçons, une par jour de Révision du jour menée jusqu'au bout et une par
// jour d'Objectif du jour atteint, et une par série de bonnes réponses en révision (2 Étoiles de révision au plus par
// jour, série terminée comprise). Une
// récompense sans date (anciens scores) compte pour aujourd'hui.
export function recompensesDeLEleve({ lecons = [], evenements = [], maintenant }) {
  const jour = (date) => jourLocal(valide(date) ? Date.parse(date) : maintenant);
  const etoiles = [
    ...lecons.flatMap((l) => etoilesDeLecon(l).map(jour)),
    ...joursEtoileRevisionDuJour(lecons, evenements, maintenant),
    ...joursObjectifAtteint(evenements),
    ...joursBonnesReponses(evenements),
  ];
  const fusees = lecons.flatMap((l) => fuseesDesPages(l.scores ?? [], l.mode).map((f) => jour(f.date)));
  return { etoiles: etoiles.sort(), fusees: fusees.sort() };
}

// Ajustements d'Étoiles du parent (#291) : le parent ajoute ou retire des Étoiles à la main, avec un commentaire, pour
// récompenser hors de l'appli ou « dépenser » des Étoiles dans le monde réel. Notés par l'événement `etoiles-ajustees`
// { date, delta, commentaire }. Ils ne touchent ni les Étoiles gagnées ni les Badges : seulement le solde que l'Élève voit.
export const AJUSTEMENT_MAX = 1000;
export const COMMENTAIRE_MAX = 200;

// Ajustements bien formés (date lisible, delta entier non nul), du plus récent au plus ancien.
export const ajustementsEtoiles = (evenements = []) => evenements
  .filter((e) => e?.type === 'etoiles-ajustees' && valide(e.date) && Number.isInteger(e.delta) && e.delta !== 0 && typeof e.commentaire === 'string')
  .map(({ date, delta, commentaire }) => ({ date, delta, commentaire }))
  .reverse() // à date égale, le dernier noté d'abord
  .sort((x, y) => Date.parse(y.date) - Date.parse(x.date));

// Ajustement demandé par le parent, relu : { delta, commentaire } ou une erreur 400. Un retrait ne peut pas dépasser le
// solde actuel (jamais sous zéro).
export function validerAjustementEtoiles(corps, solde) {
  const delta = corps?.delta;
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > AJUSTEMENT_MAX) throw new HttpError(400, `Le nombre d’Étoiles doit être un entier non nul, au plus ${AJUSTEMENT_MAX}`);
  const commentaire = typeof corps.commentaire === 'string' ? corps.commentaire.trim() : '';
  if (!commentaire || commentaire.length > COMMENTAIRE_MAX) throw new HttpError(400, `Un commentaire est demandé (${COMMENTAIRE_MAX} caractères au plus)`);
  if (solde + delta < 0) throw new HttpError(400, `Il ne reste que ${solde} Étoile${solde > 1 ? 's' : ''} : impossible d’en retirer ${-delta}`);
  return { delta, commentaire };
}

// Total d'Étoiles et de Fusées de l'Élève : { etoiles, fusees, solde } (Mes badges, Vue parent). `etoiles` : celles
// gagnées dans l'appli (Badges) ; `solde` : ce qu'il lui reste, ajustements du parent compris (compteur de l'Élève).
export function totauxRecompenses(contexte) {
  const { etoiles, fusees } = recompensesDeLEleve(contexte);
  const ajustement = ajustementsEtoiles(contexte.evenements).reduce((t, a) => t + a.delta, 0);
  return { etoiles: etoiles.length, fusees: fusees.length, solde: Math.max(0, etoiles.length + ajustement) };
}
