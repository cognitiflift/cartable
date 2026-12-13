// Objectifs d'une Leçon (atteint, Retenu, À confirmer) et Pré-test : calculs purs sur les scores et la mémoire des
// Questions, sans accès disque. lib/store.js les ré-exporte.

const JOUR_MS = 86_400_000;

// Numéro d'un Objectif exposé : son `numero` (un Objectif retiré, #346, laisse un trou), à défaut son rang.
export const numeroObjectif = (o, i) => o?.numero ?? i + 1;

// Scores hors Pré-test : seuls ceux-là comptent pour la Maîtrise, les Objectifs atteints, les Étoiles et le Dépassement.
export const estPretest = (score) => score.pretest === true;
// Score du Point (#294) : une notion de Matière à soutenir répondue en Révision du jour compte pour les Objectifs atteints,
// pas pour le reste (Maîtrise, Niveau de Leçon, Retenu, Étoiles) : horsPretest l'écarte aussi.
export const estScoreDuPoint = (score) => score.point === true;
export const horsPretest = (scores = []) => scores.filter((s) => !estPretest(s) && !estScoreDuPoint(s));

export const QUIZ_REUSSI = 80; // score minimal d'un quiz réussi, en %

// Question comptée (hors bonus) restée sans aucun point : ni juste, ni crédit partiel (#256).
export const questionsSansPoint = (questions = []) => questions.filter((q) => q && !q.bonus && !q.juste && !(Number.isFinite(q.points) && q.points > 0));

// Défi réussi (#256) : au moins QUIZ_REUSSI % et aucune question comptée sans aucun point. Le Défi atteste la maîtrise
// de tous les Objectifs (Bloom 1968) ; une question entièrement fausse dit le contraire. Les bonus ne comptent jamais.
// Sans résultats par question (anciennes Leçons), le score seul fait foi. Règle unique, utilisée partout où un Défi est jugé.
export const defiReussi = ({ score, questions = [] }) => score >= QUIZ_REUSSI && questionsSansPoint(questions).length === 0;

// Objectifs (textes, numérotés à partir de 1 par leur position) : atteint dès qu'un score réussi le couvre.
// En Leçon libre, les quiz faits en Révisant ne comptent pas : la révision ne rapporte rien. Le Pré-test non plus.
export function objectifsAtteints(objectifs = [], scores = [], mode) {
  const comptes = scores.filter((s) => !estPretest(s) && s.score >= QUIZ_REUSSI && !(mode === 'libre' && s.reviser));
  const couverts = new Set(comptes.flatMap((s) => s.objectifs ?? []));
  return objectifs.map((texte, i) => ({ texte, atteint: couverts.has(i + 1) }));
}

// Retenu : Objectif atteint et couvert par au moins deux quiz réussis passés à au moins 24 heures d'intervalle. Les quiz
// faits en Révisant comptent, le Pré-test non. Calculé sur tous les scores : acquis pour toujours. `atteints` : voir
// objectifsAtteints. Un booléen par Objectif.
export function objectifsRetenus(atteints = [], scores = []) {
  const reussis = horsPretest(scores).filter((s) => s.score >= QUIZ_REUSSI && !Number.isNaN(Date.parse(s.date)));
  return atteints.map((o, i) => {
    const dates = reussis.filter((s) => s.objectifs?.includes(i + 1)).map((s) => Date.parse(s.date));
    return o.atteint && dates.length >= 2 && Math.max(...dates) - Math.min(...dates) >= JOUR_MS;
  });
}

// À confirmer : Objectif couvert par une question réussie (hors bonus) au Pré-test, et pas encore atteint par un vrai
// quiz. Un Pré-test sans résultats par question ne confirme rien. `atteints` : voir objectifsAtteints. Un booléen par
// Objectif.
function objectifsAConfirmer(atteints = [], scores = []) {
  const devines = new Set(scores.filter(estPretest).flatMap((s) => (s.questions ?? []).filter((q) => q.juste && !q.bonus).flatMap((q) => q.objectifs ?? [])));
  return atteints.map((o, i) => devines.has(i + 1) && !o.atteint);
}

// Stabilité FSRS (jours) à partir de laquelle une Question est tenue pour retenue (spec #47 : « une stabilité d'au
// moins quelques jours »). 5 jours, calés sur la règle des deux succès espacés qu'elle remplace (paramètres FSRS-6
// par défaut, voir lib/memoire.js) : une seule réponse juste donne 2,3 jours, deux le même jour 2,3 jours (FSRS-6
// ne les compte pas comme une révision), deux à un jour d'écart 7,3 jours, deux à deux jours d'écart 11 jours.
// Une réponse fausse la fait retomber sous 2 jours.
export const STABILITE_RETENU = 5;

// Retenu d'après la mémoire (spec #47, ticket #67) : pour chaque Objectif que couvre au moins une Question de la
// Banque, true quand l'Objectif est atteint et que toutes ces Questions ont une stabilité (`stabilite`, voir lireLecon)
// d'au moins STABILITE_RETENU ;
// il suit alors la mémoire (une Question oubliée le fait perdre). null pour un Objectif qu'aucune Question ne couvre :
// il garde la règle des deux succès espacés.
export function objectifsRetenusParLaMemoire(atteints = [], questions = []) {
  return atteints.map((o, i) => {
    const couvrantes = questions.filter((q) => q.contenu?.objectifs?.includes(i + 1));
    if (!couvrantes.length) return null;
    return o.atteint && couvrantes.every((q) => (q.stabilite ?? 0) >= STABILITE_RETENU);
  });
}

// État de chaque Objectif, tel que la Leçon l'expose : { texte, atteint, retenu, aConfirmer }. `questions` : Banque de
// Questions de la Leçon avec leur mémoire (vide pour les anciennes Leçons), sur laquelle s'appuie Retenu quand elle
// couvre l'Objectif.
// `aConfirmerTous` (#353) : Bilan de thème sans aucun raté, dont les attendus deviennent les Objectifs sans Pré-test ; tant
// qu'aucun vrai quiz ne les atteint, ils sont tous à confirmer.
export function etatObjectifs(textes = [], scores = [], mode, questions = [], { aConfirmerTous = false } = {}) {
  const atteints = objectifsAtteints(textes, scores, mode);
  const parLaMemoire = objectifsRetenusParLaMemoire(atteints, questions);
  const retenus = objectifsRetenus(atteints, scores).map((r, i) => parLaMemoire[i] ?? r);
  const aConfirmer = objectifsAConfirmer(atteints, scores).map((c, i) => c || (aConfirmerTous && !atteints[i].atteint));
  return atteints.map((o, i) => ({ ...o, retenu: retenus[i], aConfirmer: aConfirmer[i] }));
}

// Dernier vrai quiz réussi (ou aucun) ; un Défi suit sa règle.
export function dernierQuizReussi(lecon) {
  const dernier = horsPretest(lecon.scores ?? []).at(-1);
  return !dernier || (dernier.defi === true ? defiReussi(dernier) : dernier.score >= QUIZ_REUSSI);
}

// Leçon scolaire : ouverte par un Document source (révision), le Point de la semaine, un attendu, un Bilan ou un Bilan
// d'épreuve. Reconnue à son origine, pas à ses réponses au Cadrage.
export const estLeconScolaire = (l = {}) => l.mode === 'revision' || Boolean(l.point || l.attendu || l.bilan);

// Au bout de sa mission : Leçon scolaire (hors révision, qui garde son Défi) dont tous les Objectifs sont atteints et le
// dernier vrai quiz réussi. Pas d'élargissement : le prof félicite, l'appli propose de s'arrêter. Prédicat unique,
// lu par les consignes, les Réponses imposées et la suite annoncée (lib/store.js).
// Objectifs d'une Leçon scolaire (hors révision) tous atteints : le prof n'annonce plus de suite (#310).
export const objectifsScolairesAtteints = (lecon = {}) => estLeconScolaire(lecon) && lecon.mode !== 'revision'
  && (lecon.objectifs?.length ?? 0) > 0 && lecon.objectifs.every((o) => o.atteint);
export const estAuBoutDeSaMission = (lecon = {}) => objectifsScolairesAtteints(lecon) && dernierQuizReussi(lecon);

// Contrôle à venir : un nombre de jours entier, aujourd'hui compris (`joursAvantControle`, lib/store.js).
export const aUnControleAVenir = (lecon = {}) => Number.isInteger(lecon.joursAvantControle) && lecon.joursAvantControle >= 0;
