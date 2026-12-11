// Veille des matières non soutenues (CONTEXT.md « Matière à surveiller », « Chapitre en difficulté », « question de
// veille » ; #250). Déceler une difficulté avant le bulletin : au Point, les questions de chaque notion vue (#292), une question
// de rétention sur la semaine précédente à tour de rôle, quelques questions de veille dans les Révisions du jour, et des
// alertes au parent. Rien ne bascule sans le parent. Fonctions pures.
// Tous les seuils : aucun cadre, hypothèses à mesurer (docs/cadres-scientifiques.md, « Décisions sans fondement écrit »).

import { matiereDe } from './point-semaine.js';
import { JOUR_MS } from './jour.js';

export const FENETRE_SEMAINES = 3; // fenêtre des alertes
export const REPONSES_MIN = 6; // réponses au moins dans la fenêtre pour juger
export const REUSSITE_MIN = 0.6; // alerte strictement sous ce taux de réussite
// Lacune (#297) : une notion du Point avec au moins LACUNE_ERREURS_MIN réponses fausses et moins de LACUNE_REUSSITE_MAX de
// réussite ; une suggestion vit SUGGESTION_SEMAINES semaines au plus.
export const LACUNE_ERREURS_MIN = 2;
export const LACUNE_REUSSITE_MAX = REUSSITE_MIN;
export const SUGGESTION_SEMAINES = 2;
// Recommandations du prof (#339, ADR 0008) : aucun cadre, hypothèses à mesurer. Un contrôle compte à partir de
// RECO_CONTROLE_JOURS jours ; il est urgent (rang 1) quand sa marge (jours restants moins séances nécessaires) est d'au plus
// RECO_MARGE_URGENTE jours ; une séance vient à bout de OBJECTIFS_PAR_SEANCE Objectifs, et une Leçon sans Objectifs encore
// fixés compte SEANCES_SANS_OBJECTIFS séances ; une Question sous RAPPEL_VISE_AU_CONTROLE de chances de rappel le jour du
// contrôle ajoute une séance ; l'encadré montre RECOMMANDATIONS_MAX recommandations au plus.
export const RECO_CONTROLE_JOURS = 10;
export const RECO_MARGE_URGENTE = 1;
export const OBJECTIFS_PAR_SEANCE = 2;
export const SEANCES_SANS_OBJECTIFS = 2;
export const RAPPEL_VISE_AU_CONTROLE = 0.8;
export const RECOMMANDATIONS_MAX = 3;
export const INTERRO_SANS_DATE_JOURS = 14; // une Interro décrite sans date redevient une Leçon scolaire ordinaire (#345)
// Journal du jour des recommandations (#341) : affichée RECO_LASSITUDE_JOURS jours sans être faite, une recommandation (hors
// rang 1) ne passe plus qu'un jour sur deux ; elle expire RECO_EXPIRATION_JOURS jours après sa première apparition ; le journal
// garde RECO_HISTORIQUE_JOURS jours d'historique (jours affichés, issue). Aucun cadre, hypothèses à mesurer.
export const RECO_LASSITUDE_JOURS = 3;
export const RECO_EXPIRATION_JOURS = 14;
export const RECO_HISTORIQUE_JOURS = 14;
// Autres sources (#340) : une notion vue au Point est un rang 2 jusqu'à RECO_VU_FORT_JOURS jours, un rang 3 ensuite, et ne compte
// plus à RECO_VU_MAX_JOURS jours (comme « Vu en classe » du Programme : le jour 14 est déjà passé) ; une Leçon scolaire sans
// signal de classe depuis RECO_VIEILLISSEMENT_JOURS jours passe au rang 4 ; après un échec « Claude est fatigué », le quota est
// tenu pour épuisé RECO_QUOTA_HEURES heures. Aucun cadre, hypothèses à mesurer.
export const RECO_VU_FORT_JOURS = 7;
export const RECO_VU_MAX_JOURS = 14;
export const RECO_VIEILLISSEMENT_JOURS = 28;
export const RECO_QUOTA_HEURES = 1;
// Vue parent des recommandations (#342) : une matière de la grille sans aucune donnée de classe depuis SEMAINES_SANS_DONNEE semaines
// est signalée. Préparer une interro (#344, #345) : notions du Point vues dans les SEMAINES_DU_POINT dernières semaines, LECONS_RECENTES
// Leçons proposées au rattachement, OBJECTIFS_INTERRO_MAX Objectifs au plus au premier tour d'une Interro décrite. Recalage (#346) :
// AJOUTS_MAX Objectifs ajoutés au plus par la première photo. Aucun cadre, hypothèses à mesurer.
export const SEMAINES_SANS_DONNEE = 4;
export const SEMAINES_DU_POINT = 4;
export const LECONS_RECENTES = 5;
export const OBJECTIFS_INTERRO_MAX = 4;
export const AJOUTS_MAX = 8;
export const RETENTION_PAR_SEMAINE = 2; // matières au plus interrogées sur la notion de la semaine précédente
// Estimation de durée du Point (aucun cadre) : journal photographié et confirmé, puis une question en 30 secondes.
export const POINT_MINUTES_FIXES = 2;
export const MINUTES_PAR_QUESTION = 0.5;

// Matières non soutenues interrogées sur la notion de la semaine précédente : par groupes de deux, un groupe par semaine,
// à tour de rôle (deux groupes : chaque matière une semaine sur deux).
export function matieresRetention(matieres = [], semaine) {
  if (!matieres.length) return [];
  const groupes = [];
  for (let i = 0; i < matieres.length; i += RETENTION_PAR_SEMAINE) groupes.push(matieres.slice(i, i + RETENTION_PAR_SEMAINE));
  return groupes[Number(semaine.split('-W')[1]) % groupes.length];
}

// Réponses d'une Leçon dans la fenêtre : quiz de page (hors Pré-test et bonus, dont les interros photographiées) et
// Révisions du jour. [{ date, juste }].
function reponses(lecon, depuis) {
  const quiz = (lecon.scores ?? []).filter((s) => !s.pretest).flatMap((s) => (s.questions ?? []).filter((q) => !q.bonus).map((q) => ({ date: s.date, juste: q.juste === true })));
  const revisions = (lecon.questions ?? []).flatMap((q) => q.journal ?? []).filter((r) => r.origine === 'revision').map((r) => ({ date: r.date, juste: r.juste === true }));
  return [...quiz, ...revisions].filter((r) => Date.parse(r.date) >= depuis);
}

const enDifficulte = (rs) => rs.length >= REPONSES_MIN && rs.filter((r) => r.juste).length / rs.length < REUSSITE_MIN;
const compte = (rs) => `${rs.filter((r) => r.juste).length}/${rs.length} sur ${FENETRE_SEMAINES} semaines`;
// Ignorée : masquée tant qu'aucune nouvelle erreur n'est venue après le clic sur « Ignorer ».
const masquee = (ignorees, cle, rs) => ignorees[cle] && !rs.some((r) => !r.juste && Date.parse(r.date) > Date.parse(ignorees[cle]));

// Alertes de la Vue parent. `matieres` : Matières à surveiller (non soutenues) ; `chapitres` : Chapitres en difficulté
// (Leçons d'une Matière à soutenir). `ignorees` : { 'matiere:<categorie>' | 'chapitre:<id>': date ISO }.
export function alertesVeille({ lecons = [], soutenir = [], ignorees = {}, maintenant }) {
  const depuis = maintenant - FENETRE_SEMAINES * 7 * JOUR_MS;
  const parLecon = lecons.map((l) => ({ l, categorie: matiereDe(l), rs: reponses(l, depuis) }));
  const matieres = [...new Set(parLecon.map((x) => x.categorie))].filter((c) => c && !soutenir.includes(c)).flatMap((categorie) => {
    const siennes = parLecon.filter((x) => x.categorie === categorie);
    const rs = siennes.flatMap((x) => x.rs);
    const cle = `matiere:${categorie}`;
    if (!enDifficulte(rs) || masquee(ignorees, cle, rs)) return [];
    const pire = siennes.map((x) => ({ titre: x.l.titre, fausses: x.rs.filter((r) => !r.juste).length })).sort((a, b) => b.fausses - a.fausses)[0];
    return [{ cle, categorie, raison: `${categorie} : ${compte(rs)}, surtout « ${pire.titre} »` }];
  });
  const chapitres = parLecon.filter((x) => soutenir.includes(x.categorie) && !x.l.archivee).flatMap(({ l, categorie, rs }) => {
    const cle = `chapitre:${l.id}`;
    return enDifficulte(rs) && !masquee(ignorees, cle, rs) ? [{ cle, categorie, lecon: l.id, titre: l.titre, raison: `${l.titre} : ${compte(rs)}` }] : [];
  });
  return { matieres, chapitres };
}
