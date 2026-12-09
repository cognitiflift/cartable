// Page suivante préparée pendant le quiz (#74) : quand une Page de leçon est affichée, l'appli fait préparer en
// arrière-plan, dans un emplacement à part, la page du Rebond le plus probable. Elle ne devient une Page de leçon que si
// l'Élève choisit ce Rebond et que le résultat de son quiz ne contredit pas la prévision ; sinon, elle est écartée. Si
// aucune page ne s'est préparée pendant le quiz, une se prépare après son Retour, avec ses résultats.
import { QUIZ_REUSSI, horsPretest, estPretest, defiReussi } from './store.js';

// Quiz enregistré réussi : un quiz de Défi suit la règle du Défi sans trou (#256), les autres le seul seuil.
const scoreReussi = (s) => (s.defi === true ? defiReussi(s) : s.score >= QUIZ_REUSSI);
import { actionRetourQuiz, tousObjectifsAtteints, missionAElargir, estAuBoutDeSaMission, estLeconScolaire } from './agent.js';

// Rebonds dont la page peut être préparée : ceux qui créent une page sans rien demander à l'Élève.
const REBONDS_PREPARABLES = ['suivante', 'revoir', 'defi'];

// Prévision pour la Leçon lue `lecon`, dont la dernière page a le quiz du Kit `quiz` (null sans quiz du Kit) :
// { action, reussi, page, resultatsConnus }, ou null quand rien n'est à préparer (Pré-test, Rebond déjà choisi, Leçon
// qui se termine, mission à élargir…). `historique` : quiz de révision récents de l'Élève (voir historiqueRevision).
// Pendant le quiz (`resultatsConnus` false), `reussi` : le quiz de la page affichée est supposé réussi. En Leçon libre,
// toujours (l'Étape suivante suppose qu'il avance) ; en révision (ou en Révisant), si au moins la moitié des
// HISTORIQUE_REVISION derniers quiz de révision de l'Élève sont réussis, ou sans quiz de révision : Défi ; sinon Revoir.
// Après le Retour de ce quiz (`resultatsConnus` true), le premier Rebond proposé, réussi ou non selon son score : ses
// résultats sont alors transmis au prof.
export function pagePrevue(lecon, quiz, historique = []) {
  const { mode, scores = [], pages = [], quizEnAttente, rebondsProposes = [], defiEnCours = false, reviserEnCours = false, objectifs = [] } = lecon;
  if (!quiz || quiz.pretest) return null;
  const page = pages.at(-1);
  const dernier = scores.at(-1);
  const resultatsConnus = !quizEnAttente && rebondsProposes.length > 0 && dernier?.page === page && !estPretest(dernier);
  if (!resultatsConnus && (!quizEnAttente || rebondsProposes.length)) return null;
  const revision = mode === 'revision' || reviserEnCours;
  const recents = historique.slice(-HISTORIQUE_REVISION);
  const reussi = resultatsConnus ? scoreReussi(dernier) : !revision || recents.filter(scoreReussi).length * 2 >= recents.length;
  const action = resultatsConnus ? rebondsProposes[0] : actionRetourQuiz(reussi ? 100 : 0, mode, defiEnCours, reviserEnCours);
  if (!REBONDS_PREPARABLES.includes(action)) return null;
  // Tous les Objectifs atteints et quiz réussi : le prof proposera des pistes pour élargir la mission, pas une page.
  if (action === 'suivante' && reussi && tousObjectifsAtteints(lecon)) return null;
  // Leçon libre dont le quiz affiché couvre chaque Objectif encore non atteint : sa réussite (prévue) mènera aussi à
  // élargir la mission. Une Leçon scolaire garde sa règle « au bout de sa mission », jugée au Retour du quiz.
  // Objectifs couverts : ceux du quiz, plus ceux propres à chaque question (Kit : `objectifs` par question).
  const couverts = [...(quiz.objectifs ?? []), ...(quiz.questions ?? []).flatMap((x) => x.objectifs ?? [])];
  if (action === 'suivante' && reussi && !resultatsConnus && !estLeconScolaire(lecon) && objectifs.length > 0
    && objectifs.every((o, i) => o.atteint || couverts.includes(i + 1))) return null;
  return { action, reussi, page, resultatsConnus };
}

// Nombre de quiz de révision récents qui font la prévision en révision.
export const HISTORIQUE_REVISION = 10;

// Historique de révision d'un Élève, d'après ses Leçons lues `lecons` : ses HISTORIQUE_REVISION derniers quiz faits en
// révision (Leçon en révision, ou Leçon libre qu'il Révisait), toutes Leçons confondues, hors Pré-test et Point, par date.
export function historiqueRevision(lecons = []) {
  return lecons
    .flatMap((l) => horsPretest(l.scores).filter((s) => l.mode === 'revision' || s.reviser === true))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(-HISTORIQUE_REVISION);
}

// Bilan des pages préparées d'un Élève, d'après leurs issues [{ date, utilisee }] : retenues, inutilisées et taux
// d'inutilisation (en %, null sans page préparée). Chaque page inutilisée coûte un tour de plus : au-delà de
// SEUIL_INUTILISEES sur les FENETRE_JOURS derniers jours (avec au moins MINIMUM_PREPARATIONS pages), la préparation
// est suspendue, pour ne pas faire grimper le coût ; elle reprend quand ces pages sortent de la fenêtre.
export const SEUIL_INUTILISEES = 0.5;
export const FENETRE_JOURS = 14;
export const MINIMUM_PREPARATIONS = 6;

export function bilanPreparations(historique = [], maintenant = Date.now()) {
  const taux = (issues) => issues.filter((p) => !p.utilisee).length / issues.length;
  const inutilisees = historique.filter((p) => !p.utilisee).length;
  const recentes = historique.filter((p) => maintenant - Date.parse(p.date) <= FENETRE_JOURS * 86_400_000);
  return {
    suspendue: recentes.length >= MINIMUM_PREPARATIONS && taux(recentes) > SEUIL_INUTILISEES,
    utilisees: historique.length - inutilisees,
    inutilisees,
    tauxInutilisation: historique.length ? Math.round(taux(historique) * 100) : null,
  };
}

// La page préparée selon `prevision` peut-elle servir pour le Rebond `action`, choisi dans la Leçon lue `lecon` (après
// le Retour du quiz) ? Il faut le même Rebond, un quiz de la page prévue réussi ou raté comme prévu, et pas de mission à
// élargir (tous les Objectifs atteints et ce quiz réussi).
export function preparationUtilisable(prevision, action, lecon) {
  if (!prevision || prevision.action !== action) return false;
  const dernier = lecon.scores?.at(-1);
  if (!dernier || dernier.pretest || dernier.page !== prevision.page) return false;
  if (scoreReussi(dernier) !== prevision.reussi) return false;
  return !(action === 'suivante' && (missionAElargir(lecon) || estAuBoutDeSaMission(lecon)));
}
