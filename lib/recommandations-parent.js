// Vue parent des recommandations (spec #338 §5, ticket #342) : ce que le prof recommande à l'Élève et pourquoi, l'historique
// de 14 jours avec l'issue de chacune, les cibles que le parent a écartées, les matières de la grille où l'appli ne voit
// aucune donnée de classe. Fonctions pures sur le journal `recommandations.json` (lib/recommandations.js) : l'écriture un à un
// est celle de store.modifierRecommandations. Les cibles écartées vivent dans le journal, `ecartees: [{ cible, libelle, date }]`.

import { RECO_HISTORIQUE_JOURS } from './veille.js';
import { jourLocal, jourValide, dateValide, minuitDu, JOUR_MS } from './jour.js';

// « Sans donnée de classe depuis 4 semaines » : aucun cadre, hypothèse à mesurer (spec #338 §1.7, vieillissement).
export const SEMAINES_SANS_DONNEE = 4;
export const CIBLE_VALIDE = /^(lecon|notion|attendu|bilan):.{1,200}$/;

const ecarteesDe = (journal) => journal?.ecartees ?? [];

// Ne plus recommander cette cible : le journal reçoit `ecartees` ; la liste du jour la perd au prochain calcul, sans bruit.
export function ecarterCible(journal, { cible, libelle, maintenant }) {
  if (ecarteesDe(journal).some((e) => e.cible === cible)) return journal;
  const entree = { cible, libelle: String(libelle ?? '').slice(0, 200) || cible, date: new Date(maintenant).toISOString() };
  return { ...(journal ?? { jour: null, liste: [], suivi: [] }), ecartees: [...ecarteesDe(journal), entree] };
}

// Rétablir : la cible peut être recommandée de nouveau (au prochain affichage de l'accueil).
export function retablirCible(journal, cible) {
  if (!ecarteesDe(journal).some((e) => e.cible === cible)) return journal;
  return { ...journal, ecartees: ecarteesDe(journal).filter((e) => e.cible !== cible) };
}

// Le filtre à combiner avec celui du journal : `(candidate) => cible écartée`.
export function ecarteurDesCibles(journal) {
  const cibles = new Set(ecarteesDe(journal).map((e) => e.cible));
  return (c) => cibles.has(c.cible);
}

const jourDe = (iso) => jourLocal(Date.parse(iso));
const ecartDeJours = (a, b) => Math.round((minuitDu(b) - minuitDu(a)) / JOUR_MS);

// Ce que la Vue parent reçoit. `aujourdhui` : la liste du jour (sans les cibles écartées depuis) avec toutes ses raisons (Bulletin, soutien, Lacune compris).
// `historique` : les apparitions en cours ou finies depuis RECO_HISTORIQUE_JOURS jours au plus, la plus récente d'abord, avec
// l'issue (null en cours, 'faite', 'disparue', 'expiree'). `ecartees` : les cibles à rétablir.
export function vueParent(journal, { lecons = [], maintenant }) {
  const jour = jourLocal(maintenant);
  const { liste = [], suivi = [] } = journal ?? {};
  const nomDe = (f) => lecons.find((l) => l.id === f.lecon)?.titre ?? liste.find((e) => e.cible === f.cible)?.libelle ?? f.cible;
  return {
    aujourdhui: journal?.jour === jour
      ? liste.filter((e) => !ecarteesDe(journal).some((x) => x.cible === e.cible)).map((e) => ({ cible: e.cible, libelle: e.libelle, matiere: e.matiere, source: e.source, rang: e.rang, raisons: (e.raisons ?? []).map((r) => r.texte), faite: Boolean(e.faiteLe) }))
      : [],
    historique: suivi.filter((f) => f.issue === null || (jourValide(f.fin) && ecartDeJours(f.fin, jour) <= RECO_HISTORIQUE_JOURS))
      .map((f) => ({ cible: f.cible, nom: nomDe(f), depuis: jourDe(f.depuis), jours: f.jours.length, issue: f.issue }))
      .sort((a, b) => b.depuis.localeCompare(a.depuis)),
    ecartees: ecarteesDe(journal).map(({ cible, libelle }) => ({ cible, libelle })),
  };
}

// Les matières de la grille de l'Emploi du temps (cases « cours »), sans doublon.
const matieresDeLaGrille = (grille) => [...new Set((grille?.periodes ?? []).flatMap((p) => Object.values(p.cases ?? {})
  .flatMap((c) => (c?.type === 'cours' ? (c.matieres ?? []).map((m) => m.categorie) : []))))];

// Les matières de la grille sans aucune donnée de classe depuis SEMAINES_SANS_DONNEE semaines : ni Point (matière vue), ni
// date de contrôle d'une Leçon (passée dans la fenêtre ou à venir), ni Bulletin daté dans la fenêtre. Par ordre alphabétique.
export function matieresSansDonnee({ grille, points = [], lecons = [], bulletins = [], maintenant }) {
  const depuis = maintenant - SEMAINES_SANS_DONNEE * 7 * JOUR_MS;
  const recent = (date) => dateValide(date) && Date.parse(date) >= depuis;
  const premierJour = jourLocal(depuis);
  const avecDonnee = new Set([
    ...points.filter((p) => recent(p.date)).flatMap((p) => (p.matieres ?? []).filter((m) => m.etat !== 'rien').map((m) => m.categorie)),
    ...lecons.filter((l) => jourValide(l.dateControle) && l.dateControle >= premierJour).map((l) => l.point?.categorie ?? l.bilan?.categorie ?? l.attendu?.categorie ?? l.categorie),
    ...bulletins.filter((b) => recent(b.date)).flatMap((b) => (b.releve?.matieres ?? []).map((m) => m.categorie)),
  ]);
  return matieresDeLaGrille(grille).filter((m) => !avecDonnee.has(m)).sort((a, b) => a.localeCompare(b));
}
