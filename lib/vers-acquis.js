// Vers Acquis : ce qui reste à l'Élève pour qu'une Leçon passe à Acquise (« Pour allumer Acquis » sur sa carte), et les
// Questions qu'il peut rejouer aujourd'hui pour s'en approcher (Révision de la Leçon, « Rejouer les questions »). Module pur : il reçoit les Questions
// avec leur mémoire (stabilité, voir lib/memoire.js) et la date « maintenant », jamais l'horloge.
//
// Espacement (Cepeda et al. 2006 ; Rawson & Dunlosky 2011) : une Question devient retenue par des réponses justes
// données des jours différents. Revoir le même jour n'avance pas une station : une Question répondue aujourd'hui
// attend demain.

import { STABILITE_RETENU } from './objectifs.js';
import { estDue, estServie } from './revisions.js';
import { debutDuJour } from './jour.js';

const repondueAujourdhui = (question, maintenant) =>
  question.journal.some((r) => Date.parse(r.date) >= debutDuJour(maintenant));

const servables = (questions) => questions.filter(estServie);

// Question qui n'a pas encore la stabilité d'une Question retenue (STABILITE_RETENU).
const aConsolider = (q) => (q.stabilite ?? 0) < STABILITE_RETENU;

// Questions qui peuvent faire avancer la Leçon aujourd'hui : pas encore retenues, ou retenues mais dues (pour garder la
// Maîtrise), et pas déjà répondues aujourd'hui.
export const questionsPourAcquis = (questions = [], maintenant) =>
  servables(questions).filter((q) => (aConsolider(q) || estDue(q, maintenant)) && !repondueAujourdhui(q, maintenant));

// Ce qui reste pour qu'une Leçon passe à Acquise, d'après ses Objectifs (lireLecon), sa Maîtrise et ses Questions avec
// leur mémoire. null sans Objectifs (elle plafonne à « bien en tête ») ou déjà Acquise. Sinon { etape, restantes, pretes } :
// - `restantes` : stations pas encore vertes (Objectifs pas Retenus) ;
// - `pretes` : Questions qui peuvent la faire avancer aujourd'hui (questionsPourAcquis) ;
// - `etape` : 'quiz' (un Objectif n'est pas encore atteint : réussir le quiz de ses pages), 'rejouer' (des Questions
//   sont prêtes), 'demain' (tout ce qui pouvait avancer aujourd'hui l'a fait) ou 'bientot' (rien répondu aujourd'hui ni
//   prêt : les Questions reviendront à leur date de révision, sans qu'on puisse promettre demain).
export function cheminVersAcquis({ objectifs = [], maitrise, questions = [] } = {}, maintenant) {
  if (!objectifs.length || maitrise?.palier === 'acquis') return null;
  const restantes = objectifs.filter((o) => !o.retenu).length;
  const pretes = questionsPourAcquis(questions, maintenant).length;
  const demain = servables(questions).some((q) => repondueAujourdhui(q, maintenant));
  const etape = objectifs.some((o) => !o.atteint) ? 'quiz' : pretes ? 'rejouer' : demain ? 'demain' : 'bientot';
  return { etape, restantes, pretes };
}
