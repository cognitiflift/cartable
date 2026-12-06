// Série « Mes questions de la semaine » (#292, ticket #295) : les questions du Point (marqueur `point`, #293) de la semaine,
// posées en une seule série d'environ POINT_MINUTES_MAX minutes. Module pur : il reçoit les Leçons lues (avec leur Banque
// et son journal) et les Points de l'Élève ; rien ne se stocke, tout se déduit des réponses déjà données (journal), donc
// « Plus tard » ne perd rien et la relance n'a besoin d'aucun tour du prof.
// Ordre : Matières à soutenir d'abord (leurs questions), puis les matières non soutenues, les moins récemment testées
// d'abord, entrelacées (2 questions chacune), puis la question de rétention. Ce qui dépasse le budget n'est pas dans la
// série : la Révision du jour le sert dès le lendemain (#294). Les seuils sont des hypothèses à mesurer (docs/cadres-scientifiques.md).

import { POINT_MINUTES_MAX } from './point-semaine.js';
import { POINT_MINUTES_FIXES, MINUTES_PAR_QUESTION } from './veille.js';
import { estPointAServir } from './banque.js';
import { aReviser } from './revisions.js';

export const QUESTIONS_SERIE_MAX = Math.floor((POINT_MINUTES_MAX - POINT_MINUTES_FIXES) / MINUTES_PAR_QUESTION);

const dernierTest = (q) => Math.max(-Infinity, ...(q.journal ?? []).map((r) => Date.parse(r.date)).filter((t) => !Number.isNaN(t)));

// `points` : les Points de l'Élève (pointsDe), pour savoir quelles matières sont encore « en-cours » de préparation.
export function serieDuPoint({ lecons = [], points = [], semaine }) {
  const tout = lecons.filter((l) => !l.archivee).flatMap((l) => (l.questions ?? []).filter((q) => q.point).map((q) => ({ l, q })));
  const dernier = {}; // matière -> dernière réponse à une question du Point d'une autre semaine
  for (const { q } of tout) if (q.point.semaine !== semaine) dernier[q.point.categorie] = Math.max(dernier[q.point.categorie] ?? -Infinity, dernierTest(q));
  const deLaSemaine = tout.filter(({ q }) => q.point.semaine === semaine && !q.signalement && !q.horsRevision);
  const categories = [...new Set(deLaSemaine.map(({ q }) => q.point.categorie))]
    .map((c, i) => ({ c, i })).sort((a, b) => (dernier[a.c] ?? -Infinity) - (dernier[b.c] ?? -Infinity) || a.i - b.i).map(({ c }) => c);
  const deMatiere = (c, f) => deLaSemaine.filter(({ q }) => q.point.categorie === c && f(q.point));
  const soutenues = categories.filter((c) => deMatiere(c, (p) => p.role === 'soutenir').length);
  const autres = categories.filter((c) => !soutenues.includes(c));

  const base = soutenues.flatMap((c) => deMatiere(c, (p) => !p.reserve));
  const premieres = autres.map((c) => deMatiere(c, (p) => !p.reserve && p.role !== 'retention'));
  for (let i = 0; i < Math.max(0, ...premieres.map((x) => x.length)); i++) for (const x of premieres) if (x[i]) base.push(x[i]);
  for (const c of autres) base.push(...deMatiere(c, (p) => p.role === 'retention'));
  const dansLeBudget = base.slice(0, QUESTIONS_SERIE_MAX);

  // Relance : une des 2 premières réponses d'une matière non soutenue est fausse -> ses questions de réserve s'ajoutent.
  const relance = autres.flatMap((c, i) => (premieres[i].slice(0, 2).some(({ q }) => q.journal?.at(-1)?.juste === false) ? deMatiere(c, (p) => p.reserve) : []));
  const restantes = [...dansLeBudget, ...relance].filter(({ q }) => estPointAServir(q));
  const enPreparation = points.some((p) => p.semaine === semaine && p.matieres.some((m) => m.preparation === 'en-cours'));
  return {
    questions: restantes.map(({ l, q }) => ({ ...aReviser(l, q), role: q.point.role, categorie: q.point.categorie, ...(q.point.reserve && { reserve: true }) })),
    restantes: restantes.length,
    enPreparation,
  };
}
