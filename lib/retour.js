import { QUIZ_REUSSI, depassementReussi, questionsSansPoint } from './store.js';
import { compterJustes, estPartiel } from '../public/kit/v1/quiz-logique.js';
import { accorder, pluriel } from './pluriel.js';
import { PALIER_SURPRISE } from './badges.js';

// Retour de quiz instantané (ADR 0002, mise à jour) : l'appli le compose elle-même, sans tour du prof, à partir de
// phrases préparées selon le score, ce qui est réussi, le Dépassement, les Étoiles nouvelles et la suite. Toujours
// encourageant : un score faible ne commence jamais par le chiffre, et les questions ratées sont commentées par le prof
// en tête de la Page de leçon suivante. Aucune tournure ne s'accorde au genre de l'Élève.

// « page » : Étoile d'une page réussie en Leçon libre, une fois par Étoile.
const LIBELLES_ETOILES = { quiz: 'quiz réussi', bonus: 'questions bonus réussies', defi: 'Défi réussi', page: 'page réussie' };

// Trois tournures par palier (`m` : « 4 réponses sur 5 », ou « 80 % » sans résultats par question), pour que le
// Retour ne soit pas toujours le même. Le rang du quiz dans la Leçon choisit la tournure : même quiz, même texte.
const TOURNURES = [
  { min: 100, phrases: [(m) => `Parfait : ${m} ! 🎉`, (m) => `Sans faute : ${m} ! 🎉`, (m) => `Tout juste : ${m} ! 🎉`] },
  { min: QUIZ_REUSSI, phrases: [(m) => `Bravo, quiz réussi : ${m} ! 👏`, (m) => `Quiz réussi, bien joué : ${m} ! 👏`, (m) => `Belle réussite : ${m} ! 👏`] },
  { min: 50, phrases: [(m) => `Bien joué : ${m}. Tu es sur la bonne voie ! 💪`, (m) => `Bel effort : ${m}. Tu y es presque ! 💪`, (m) => `Ça avance : ${m}. Continue comme ça ! 💪`] },
  { min: 0, phrases: [(m) => `Pas encore, mais ça viendra : ${m}. 🌱`, (m) => `Pas encore, et c'est normal en apprenant : ${m}. 🌱`, (m) => `Pas encore : ${m}. Chaque erreur t'apprend quelque chose. 🌱`] },
];

// Mesure de la phrase (#255) : réponses justes, puis justes en partie (points entre 0 et 1 exclus, hors bonus) s'il
// y en a, pour que la phrase s'accorde au % qui compte le crédit partiel. Le palier reste choisi d'après le %.
function phraseScore(score, { justes, partielles, total }, rang, defiTroue = false) {
  const enPartie = partielles ? `, et ${partielles} ${partielles > 1 ? 'justes' : 'juste'} en partie` : '';
  const mesure = total ? `${justes} ${justes > 1 ? 'réponses justes' : 'réponse juste'} sur ${total}${enPartie}` : `${score} %`;
  // Défi troué (#256) : jamais « réussi », le palier « presque » au plus.
  const { phrases } = TOURNURES.find((t) => (defiTroue ? Math.min(score, QUIZ_REUSSI - 1) : score) >= t.min);
  return phrases[rang % phrases.length](mesure);
}

function phraseDepassement(bonus) {
  if (!bonus) return null;
  if (depassementReussi(bonus)) return `🚀 Dépassement réussi : ${pluriel(bonus.reussies, 'question')} bonus sur ${bonus.total} !`;
  if (bonus.reussies === 1) return `🚀 1 question bonus réussie sur ${bonus.total} : bravo d'avoir poussé plus loin !`;
  if (bonus.total === 1) return '🚀 La question bonus allait plus loin que la leçon : elle ne compte pas dans ton score.';
  return '🚀 Les questions bonus allaient plus loin que la leçon : elles ne comptent pas dans ton score.';
}

function phraseEtoiles(etoiles = []) {
  if (!etoiles.length) return null;
  const libelles = [...new Set(etoiles)].map((e) => accorder(etoiles.filter((x) => x === e).length, LIBELLES_ETOILES[e]));
  return `⭐ ${accorder(etoiles.length, 'Nouvelle Étoile')} : ${libelles.join(', ')} !`;
}

// Fusées gagnées par ce quiz : une par nouvelle page avec un Dépassement réussi (plusieurs seulement quand un Retour
// précédent a échoué).
function phraseFusees(n = 0) {
  if (n <= 0) return null;
  return n === 1 ? '🚀 Nouvelle Fusée pour cette page !' : `🚀 ${n} nouvelles Fusées !`;
}

// Paliers de Badge nouvellement atteints ([{ nom, palier }]), annoncés ensemble dans une seule phrase accordée, par le
// Retour de quiz et par l'écran de fin de Révision du jour : les Paliers d'un même Badge sont regroupés (« Curieux,
// bronze et argent »), et un badge surprise (Palier « unique ») s'annonce par son seul nom. null sans nouveau Palier.
export function phraseBadges(paliers = []) {
  if (!paliers.length) return null;
  const parBadge = new Map();
  for (const { nom, palier } of paliers) parBadge.set(nom, [...(parBadge.get(nom) ?? []), palier]);
  const badges = [...parBadge].map(([nom, ps]) => {
    const nommes = ps.filter((p) => p !== PALIER_SURPRISE);
    return nommes.length ? `${nom}, ${nommes.join(' et ')}` : nom;
  });
  return `🏅 ${paliers.length > 1 ? 'Nouveaux badges' : 'Nouveau badge'} : ${badges.join(' ; ')} !`;
}

// Objectif du jour atteint (#243) : annoncé une fois par jour, seulement à la fin d'une Page de leçon (Retour de quiz)
// ou d'une Révision du jour, jamais au milieu. Rien ne s'arrête : l'Élève continue s'il le veut.
export const PHRASE_OBJECTIF = '🎯 Objectif du jour atteint : une Étoile de plus ! Tu peux t’arrêter là, ou continuer si tu en as envie.';

// Ce qui vient après le quiz, selon l'action : toute nouvelle page commence par un encart sur ce qui a été raté.
function phraseSuite(action, rate, sansPoint = 0) {
  if (action === 'revoir' && sansPoint) {
    return sansPoint > 1 ? `Presque ! ${sansPoint} questions sont restées sans aucun point : on les revoit.` : 'Presque ! Une question est restée sans aucun point : on la revoit.';
  }
  if (action === 'terminee') return '🏁 Défi réussi : ta Leçon est terminée !';
  if (action === 'revoir') return 'La page Revoir reprendra les questions que tu as ratées.';
  if (action === 'defi') return "Envie de montrer ce que tu sais ? Le Défi t'attend !";
  return rate ? 'La prochaine page commencera par ce que tu as raté.' : null;
}

// Retour du Pré-test : ni score ni Étoile, l'écart entre ce que l'Élève pensait savoir et ce qu'il a trouvé (voir
// lib/pretest.js ; null sans résultats par question), puis l'annonce de la suite.
// `nouveauxBadges` : Paliers de Badge atteints par ce Retour, [{ nom, palier }] (le Pré-test ne rapporte ni Étoile ni Fusée).
// `objectifDuJour` : l'Objectif du jour vient d'être atteint (#243).
export function texteRetourPretest(ecart, nouveauxBadges = [], { objectifDuJour = false } = {}) {
  return [
    ecart ? ecart.texte : "Merci d'avoir deviné ! 🔮",
    "Ce Pré-test ne compte pas : ton prof va s'en servir pour choisir ta première page.",
    phraseBadges(nouveauxBadges),
    objectifDuJour && PHRASE_OBJECTIF,
  ].filter(Boolean).join('\n');
}

// `questions` : résultats par question validés (voir lib/resultats.js), absents pour les anciennes Leçons.
// `rang` : nombre de quiz déjà faits dans la Leçon, pour varier les tournures.
// `nouvellesFusees` : nombre de Fusées gagnées depuis le Retour précédent.
// `nouveauxBadges` : Paliers de Badge atteints par ce quiz, [{ nom, palier }].
// `objectifDuJour` : l'Objectif du jour vient d'être atteint (#243), annoncé avant la suite.
// `defiTroue` : Défi à 80 % ou plus raté pour une question comptée sans aucun point (#256), dit sans reproche.
export function texteRetourQuiz({ defiTroue = false, score, action, bonus = null, nouvellesEtoiles = [], nouvellesFusees = 0, nouveauxBadges = [], questions = [], rang = 0, objectifDuJour = false }) {
  const reussies = { ...compterJustes(questions), partielles: questions.filter((q) => !q.bonus && estPartiel(q)).length };
  const rate = reussies.total ? reussies.justes < reussies.total : score < 100;
  return [
    phraseScore(score, reussies, rang, defiTroue),
    phraseDepassement(bonus),
    phraseEtoiles(nouvellesEtoiles),
    phraseFusees(nouvellesFusees),
    phraseBadges(nouveauxBadges),
    objectifDuJour && PHRASE_OBJECTIF,
    phraseSuite(action, rate, defiTroue ? questionsSansPoint(questions).length : 0),
  ].filter(Boolean).join('\n');
}
