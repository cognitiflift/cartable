// Tendance des Matières à soutenir (CONTEXT.md « Vue parent », #247) : pour chaque matière, semaine par semaine, la notion
// vue au Point de la semaine et son score, les notions encore fragiles, les interros corrigées photographiées (Leçons de
// révision et leurs erreurs), le dernier bulletin et les Leçons par chapitre. Fonction pure : rien n'est enregistré.
// Aucune comparaison avec d'autres élèves, aucune note inventée : seulement ce qui a été relevé ou répondu.

import { semaineDe, matiereDe, scoreDuPoint } from './point-semaine.js';
import { QUIZ_REUSSI } from './objectifs.js';
import { estNonAcquis } from './bulletin.js';
import { JOUR_MS } from './jour.js';

// Un Point est « raté » sous le seuil d'un quiz réussi (80 %). Le repère des deux semaines : aucun cadre, hypothèse à mesurer.
export const SEUIL_POINT_RATE = QUIZ_REUSSI;
const SEMAINE_MS = 7 * JOUR_MS;

const rate = (s) => s?.score != null && s.score < SEUIL_POINT_RATE;
// Les deux semaines les plus récentes qui ont un Point de cette matière se suivent, et les deux sont ratées.
function deuxSemainesRatees(semaines) {
  const [a, b] = semaines;
  return Boolean(a && b && rate(a) && rate(b) && semaineDe(Date.parse(b.date) + SEMAINE_MS) === a.semaine);
}

const texteResultat = ({ forme, valeur, sur }) => (forme === 'points' ? `${valeur ?? '?'}${sur ? ` / ${sur}` : ''}` : String(valeur ?? ''));

function bulletinDe(bulletins, categorie) {
  const b = [...(bulletins ?? [])].reverse().find((x) => x.releve?.matieres?.some((m) => m.categorie === categorie));
  if (!b) return null;
  const m = b.releve.matieres.find((x) => x.categorie === categorie);
  return {
    date: b.date,
    resultat: texteResultat(m.resultat ?? {}),
    competences: (m.competences ?? []).filter((c) => estNonAcquis(c.appreciation)).map((c) => `${c.intitule} : ${c.appreciation}`),
  };
}

// `bulletins` : dans l'ordre d'enregistrement (le dernier est le plus récent).
export function tendanceMatieres({ matieres = [], points = [], lecons = [], bulletins = [] }) {
  const leconDe = (id) => lecons.find((l) => l.id === id);
  return matieres.map((categorie) => {
    const semaines = points
      .flatMap((p) => p.matieres.filter((m) => m.categorie === categorie && m.notion).map((m) => {
        const r = scoreDuPoint(m, p.date, leconDe(m.lecon));
        return { semaine: p.semaine, date: p.date, notion: m.notion, lecon: m.lecon ?? null, score: r?.score ?? null, ratees: r?.ratees ?? null };
      }))
      .sort((a, b) => b.semaine.localeCompare(a.semaine));
    const siennes = lecons.filter((l) => matiereDe(l) === categorie && !l.archivee);
    return {
      categorie,
      bulletin: bulletinDe(bulletins, categorie),
      semaines,
      deuxSemainesRatees: deuxSemainesRatees(semaines),
      fragiles: siennes.flatMap((l) => (l.objectifs ?? []).filter((o) => o.atteint && !o.retenu).map((o) => ({ lecon: l.id, titreLecon: l.titre, texte: o.texte }))),
      interros: siennes.filter((l) => l.mode === 'revision').map((l) => {
        const s = (l.scores ?? []).find((x) => !x.pretest);
        return { lecon: l.id, titre: l.titre, semaine: semaineDe(Date.parse(l.creee)), ratees: s ? (s.questions ?? []).filter((q) => !q.bonus && !q.juste).length : null };
      }),
      lecons: siennes.map((l) => ({ id: l.id, titre: l.titre, palier: l.maitrise?.palier ?? null, dateControle: l.dateControle ?? null })),
    };
  });
}
