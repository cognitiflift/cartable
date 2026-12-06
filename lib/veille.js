// Veille des matières non soutenues (CONTEXT.md « Matière à surveiller », « Chapitre en difficulté », « question de
// veille » ; #250). Déceler une difficulté avant le bulletin : au Point, une question par matière non soutenue (deux de
// plus après une erreur), une question de rétention sur la semaine précédente à tour de rôle, quelques questions de veille
// dans les Révisions du jour, et des alertes au parent. Rien ne bascule sans le parent. Fonctions pures.
// Tous les seuils : aucun cadre, hypothèses à mesurer (docs/cadres-scientifiques.md, « Décisions sans fondement écrit »).

import { matiereDe, POINT_MINUTES_MAX } from './point-semaine.js';
import { JOUR_MS } from './jour.js';

export const FENETRE_SEMAINES = 3; // fenêtre des alertes
export const REPONSES_MIN = 6; // réponses au moins dans la fenêtre pour juger
export const REUSSITE_MIN = 0.6; // alerte strictement sous ce taux de réussite
// Lacune (#297) : une notion du Point avec au moins LACUNE_ERREURS_MIN réponses fausses et moins de LACUNE_REUSSITE_MAX de
// réussite ; au plus ENCARTS_MAX encarts de suggestion à l'accueil, chacun SUGGESTION_SEMAINES semaines au plus.
export const LACUNE_ERREURS_MIN = 2;
export const LACUNE_REUSSITE_MAX = REUSSITE_MIN;
export const ENCARTS_MAX = 2;
export const SUGGESTION_SEMAINES = 2;
export const SONDAGE_QUESTIONS = 1; // questions par matière non soutenue au Point…
export const QUESTIONS_APRES_ERREUR = 2; // … et de plus après une erreur
export const RETENTION_PAR_SEMAINE = 2; // matières au plus interrogées sur la notion de la semaine précédente
// Estimation de durée du Point (aucun cadre) : journal photographié et confirmé, puis une question en 30 secondes.
export const POINT_MINUTES_FIXES = 2;
export const MINUTES_PAR_QUESTION = 0.5;
const QUESTIONS_SOUTENUE = 4;

// Questions à poser encore sur une notion sondée, d'après les réponses déjà données (true : juste).
export function questionsDeSondage(reponses = []) {
  if (!reponses.length) return SONDAGE_QUESTIONS;
  if (reponses.length === SONDAGE_QUESTIONS && reponses.every(Boolean)) return 0;
  return Math.max(0, SONDAGE_QUESTIONS + QUESTIONS_APRES_ERREUR - reponses.length);
}

// Matières non soutenues sondées cette semaine, dans le budget du Point ; les autres sont reportées. Ordre : celles que
// l'Élève a dites « dures » au dernier Point, puis jamais sondées, puis les moins récemment sondées (`derniers` :
// { categorie: 'AAAA-Www' }). `soutenues` : nombre de Matières à soutenir vues (3 ou 4 questions chacune) ; `retention` :
// questions de rétention prévues.
export function planSondage({ nonSoutenues = [], soutenues = 0, derniers = {}, retention = 0, dur = [] }) {
  const ordre = [...nonSoutenues].map((c, i) => ({ c, i, dur: dur.includes(c), d: derniers[c] ?? '' }))
    .sort((a, b) => b.dur - a.dur || a.d.localeCompare(b.d) || a.i - b.i).map((x) => x.c);
  let reste = POINT_MINUTES_MAX - POINT_MINUTES_FIXES - (soutenues * QUESTIONS_SOUTENUE + retention) * MINUTES_PAR_QUESTION;
  const parMatiere = (SONDAGE_QUESTIONS + QUESTIONS_APRES_ERREUR) * MINUTES_PAR_QUESTION;
  const sondees = [];
  const reportees = [];
  for (const c of ordre) {
    if (reste >= parMatiere) { sondees.push(c); reste -= parMatiere; } else reportees.push(c);
  }
  return { sondees, reportees };
}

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
