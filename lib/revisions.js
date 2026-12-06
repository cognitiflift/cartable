// Révisions du jour (spec #47, ticket #66 ; ADR 0006) : les Questions de toutes les Leçons d'un Élève dont la
// révision est due, servies par l'appli sans tour du prof, en séries courtes, mélangées entre Leçons.
// Module pur : il reçoit les Leçons déjà lues (avec la mémoire de leurs Questions, voir lib/memoire.js) et la date
// « maintenant » ; la lecture des fichiers est dans lib/store.js.

import { contenuAServir } from './variantes.js';
import { estActive, estPointAServir } from './banque.js';
import { JOURS_CONTROLE_PROCHE } from '../public/controle-proche-texte.js';
import { jourLocal, jourDe, dateValide, debutDuJour, finDuJour, jourValide, joursAvant } from './jour.js';

export const SERIE_MAX = 10; // Questions par série : courte, pour pouvoir s'arrêter quand on veut
// Questions du Point par série (#292, #294), qui passent avant les autres : hypothèse à mesurer, aucun cadre
// (docs/cadres-scientifiques.md, « Décisions sans fondement écrit »).
export const POINT_PAR_REVISION = 3;

// Une Question est due quand sa prochaine révision tombe aujourd'hui ou avant. On compare des jours locaux (voir
// lib/jour.js), pas des heures : une Question répondue hier à 16 h est due dès ce matin.
// Question que les Révisions servent : déjà répondue (elle a une prochaine révision), ni hors révision (visuel
// introuvable, #127) ni signalée (#146).
export const estServie = (q) => q.prochaineRevision != null && !q.horsRevision && estActive(q);

export const estDue = (question, maintenant) =>
  question.prochaineRevision != null && Date.parse(question.prochaineRevision) <= finDuJour(maintenant);

// Question déjà répondue aujourd'hui (quiz de page ou révision) : « continuer » ne la repropose pas.
const repondueAujourdhui = (question, maintenant) =>
  question.journal.some((r) => Date.parse(r.date) >= debutDuJour(maintenant));

// Urgence : la révision la plus en retard d'abord, puis la plus fragile (probabilité de se souvenir la plus basse).
const parUrgence = (a, b) => Date.parse(a.prochaineRevision) - Date.parse(b.prochaineRevision) || (a.rappel ?? 0) - (b.rappel ?? 0);

// Date de contrôle (#68) : une Leçon dont le contrôle est aujourd'hui ou à venir passe avant les autres.
const controleAVenir = (lecon, maintenant) =>
  typeof lecon.dateControle === 'string' && lecon.dateControle >= jourLocal(maintenant);

// Entrelacement : dans l'ordre d'urgence, on prend la plus urgente qui ne vient pas de la même Leçon que la
// précédente, s'il y en a une ; deux Questions de suite d'une même Leçon seulement quand il ne reste qu'elle.
function entrelacer(questions) {
  const restantes = [...questions];
  const serie = [];
  while (restantes.length) {
    const i = Math.max(0, restantes.findIndex((q) => q.lecon !== serie.at(-1)?.lecon));
    serie.push(...restantes.splice(i, 1));
  }
  return serie;
}

// Ce qu'une Révision du jour montre d'une Question : de quoi l'afficher avec le rendu du Kit (la bonne réponse
// comprise, comme dans la Page de leçon ; le serveur corrige quand même lui-même) et ouvrir sa Page de leçon d'origine.
// La Question est servie telle quelle ou sous une de ses Variantes (#69), au hasard ; `variante` (index) est alors
// renvoyé avec la réponse. Toutes partagent la mémoire de la Question.
export const aReviser = (lecon, q) => ({
  lecon: lecon.id, titreLecon: lecon.titre, page: q.page, id: q.id,
  ...contenuAServir(q),
  rappel: q.rappel, prochaineRevision: q.prochaineRevision,
  ...(q.point && { point: true }), // Question du Point (#294) : sans Page de leçon à relire, sans mémoire
});

// Questions du Point à servir (#294) : jamais répondues, de Leçons non archivées, dès le lendemain du jour où le Point
// a été confirmé (`point.date`). Une Question sans date de confirmation lisible n'est pas servie. Les matières les moins
// récemment testées d'abord (dernière réponse à une Question du Point de la matière, jamais testée avant toutes), puis
// l'ordre de la Banque. Elle n'est ni urgente ni entrelacée : sa mémoire ne compte pas.
const dateDeLaDerniereReponse = (journal) => Math.max(...journal.map((r) => Date.parse(r.date)).filter((t) => !Number.isNaN(t)));
function pointsAServir(lecons, maintenant) {
  const actives = lecons.filter((l) => !l.archivee);
  const dernierTest = {}; // catégorie -> dernière réponse à une Question du Point, en ms
  for (const l of actives) for (const q of l.questions) {
    if (q.point && q.journal?.length) dernierTest[q.point.categorie] = Math.max(dernierTest[q.point.categorie] ?? -Infinity, dateDeLaDerniereReponse(q.journal));
  }
  const aujourdhui = jourLocal(maintenant);
  return actives.flatMap((l) => l.questions.filter((q) => estPointAServir(q) && dateValide(q.point.date) && jourDe(q.point.date) < aujourdhui).map((q) => ({ l, q })))
    .map((x, i) => ({ ...x, i, test: dernierTest[x.q.point.categorie] ?? -Infinity }))
    .sort((a, b) => a.test - b.test || a.i - b.i)
    .map(({ l, q }) => aReviser(l, q));
}

// Contrôle proche (#261) : les Leçons non archivées dont le contrôle tombe dans les JOURS_CONTROLE_PROCHE jours, aujourd'hui
// compris, le plus proche d'abord, avec leurs Questions dues aujourd'hui (celles que revisionsDuJour sert en premier).
// Le bandeau de l'accueil les annonce ; après la date, la Leçon n'y est plus. Fenêtre : public/controle-proche-texte.js.
export { JOURS_CONTROLE_PROCHE };
export function controlesProches(lecons, maintenant) {
  return lecons
    .filter((l) => !l.archivee && jourValide(l.dateControle))
    .map((l) => ({ l, joursAvant: joursAvant(l.dateControle, maintenant) }))
    .filter(({ joursAvant: j }) => j >= 0 && j <= JOURS_CONTROLE_PROCHE)
    .sort((a, b) => a.joursAvant - b.joursAvant)
    .map(({ l, joursAvant: j }) => ({
      lecon: l.id, titre: l.titre, dateControle: l.dateControle, joursAvant: j,
      questionsDues: (l.questions ?? []).filter((q) => !q.horsRevision && estActive(q) && estDue(q, maintenant)).length,
    }));
}

// Série de Révisions du jour. `lecons` : [{ id, titre, dateControle?, questions }] (questions lues par lireLecon à `maintenant`).
// Renvoie `dues` (nombre de Questions dues aujourd'hui, toutes Leçons) et `questions` : au plus `max` d'entre elles,
// les plus urgentes, entrelacées entre Leçons. `suite: true` (« continuer » après les révisions du jour) : les
// Questions pas encore dues ni répondues aujourd'hui, les plus proches de leur révision d'abord.
// Les Questions des Leçons avec un contrôle à venir (#68) passent en premier, entrelacées entre elles, puis les autres.
// Une Leçon archivée (#203) n'est pas servie. Une Question `horsRevision` (son visuel est introuvable, ticket #127) ou signalée (#146) n'est pas servie, ni comptée dans `dues`.
// Révision de la Leçon (« Rejouer les questions », menu ⋯ de sa carte) : une série de la Leçon `id`, seulement ses
// Questions qui peuvent la faire avancer aujourd'hui (`pourAcquis`, posé par lireLecon d'après lib/vers-acquis.js), dues
// ou non, les plus urgentes d'abord. Rien pour une Leçon archivée (#203) ou inconnue. Répondues, elles ne reviennent
// pas avant demain : l'écran enchaîne les séries jusqu'à n'en plus recevoir.
export function revisionDeLaLecon(lecons, id, { max = SERIE_MAX } = {}) {
  const l = lecons.find((x) => x.id === id && !x.archivee);
  return { questions: (l?.questions ?? []).filter((q) => q.pourAcquis).sort(parUrgence).slice(0, max).map((q) => aReviser(l, q)) };
}

export function revisionsDuJour(lecons, { maintenant, suite = false, max = SERIE_MAX }) {
  const toutes = lecons.filter((l) => !l.archivee).flatMap((l) => { // une Leçon archivée (#203) n'est ni servie ni comptée
    const prioritaire = controleAVenir(l, maintenant);
    return l.questions.filter(estServie).map((q) => ({ ...aReviser(l, q), journal: q.journal, prioritaire }));
  });
  const dues = toutes.filter((q) => estDue(q, maintenant));
  const choisies = suite ? toutes.filter((q) => !estDue(q, maintenant) && !repondueAujourdhui(q, maintenant)) : dues;
  // Les Questions du Point (#294) passent avant les autres, POINT_PAR_REVISION au plus ; jamais en « continuer ».
  const points = pointsAServir(lecons, maintenant);
  const duPoint = suite ? [] : points.slice(0, Math.min(POINT_PAR_REVISION, max));
  const retenues = [...choisies].sort((a, b) => b.prioritaire - a.prioritaire || parUrgence(a, b)).slice(0, max - duPoint.length);
  const serie = [...entrelacer(retenues.filter((q) => q.prioritaire)), ...entrelacer(retenues.filter((q) => !q.prioritaire))]
    .map(({ journal, prioritaire, ...q }) => q);
  return { dues: dues.length + points.length, questions: [...duPoint, ...serie] };
}
