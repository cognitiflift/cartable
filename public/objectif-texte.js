// Textes de l'Objectif du jour (#243), dans ses deux modes : en activité (révisions ou page) ou en minutes de temps actif.
// Module pur, partagé par l'accueil, le Profil et les tests.

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const MINUTES_PROPOSEES = [10, 15, 20, 30];
export const MINUTES_DEFAUT = 15;

// Réglage du Profil : la question et les deux réponses, dites au parent.
export const REGLAGE_OBJECTIF = {
  titre: 'Objectif du jour',
  activite: 'En activité : 5 révisions ou une page de leçon',
  minutes: 'En minutes de travail',
  aide: 'Seul le temps passé sur une page, un quiz ou les révisions compte ; une pause de plus de 2 minutes est mise de côté. Rien n’est bloqué : l’objectif atteint est annoncé à la fin d’une page ou des révisions.',
};

// Bandeau de l'accueil : ce qui reste à faire aujourd'hui (`o` : objectifDuJour du serveur).
export function libelleObjectif(o) {
  if (o.atteint) return 'Objectif du jour atteint';
  if (o.mode === 'minutes') return `Objectif du jour : ${o.minutes}/${o.minutesVisees} minutes de travail`;
  return `Objectif du jour : ${o.revisions}/${o.revisionsVisees} révisions ou ${pluriel(o.pagesVisees, 'page')}`;
}

// Réparation proposée le jour du retour (`r` : reparation du serveur) : deux fois l'Objectif du jour.
export function libelleReparation(r) {
  const fait = r.minutesVisees
    ? `${r.minutes}/${r.minutesVisees} minutes de travail`
    : `${r.revisions}/${r.revisionsVisees} révisions ou ${r.pages}/${pluriel(r.pagesVisees, 'page')}`;
  return `🩹 Ta série peut reprendre : aujourd’hui, fais deux fois l’Objectif du jour (${fait}) et hier sera réparé.`;
}

// Fin d'une Révision du jour où l'objectif vient d'être atteint (même phrase que le Retour de quiz, lib/retour.js).
export const ANNONCE_OBJECTIF = '🎯 Objectif du jour atteint : une Étoile de plus ! Tu peux t’arrêter là, ou continuer si tu en as envie.';
