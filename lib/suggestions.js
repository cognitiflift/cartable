// Lacune et Leçon suggérée (#292, ticket #297) : quand le diagnostic d'une notion du Point montre une lacune, l'Élève est
// invité, sans reproche, à travailler la Leçon du chapitre ; le parent voit la suggestion et son issue. Fonctions pures.
// Seuils (lib/veille.js) : aucun cadre, hypothèses à mesurer.

import { LACUNE_ERREURS_MIN, LACUNE_REUSSITE_MAX, ENCARTS_MAX, SUGGESTION_SEMAINES } from './veille.js';
import { JOUR_MS } from './jour.js';

// Lacune : au moins `LACUNE_ERREURS_MIN` réponses fausses ET une réussite strictement sous `LACUNE_REUSSITE_MAX`.
export const estLacune = ({ justes = 0, repondues = 0 }) =>
  repondues > 0 && repondues - justes >= LACUNE_ERREURS_MIN && justes / repondues < LACUNE_REUSSITE_MAX;

export const cleSuggestion = ({ semaine, categorie, lecon }) => `${semaine}|${categorie}|${lecon}`;

// Suggestions à enregistrer : une par notion en lacune qui n'en a pas encore (même semaine, matière et Leçon).
// `diagnostics` : diagnosticsDuPoint ; `suggestions` : celles déjà enregistrées (point.json).
export function nouvellesSuggestions({ diagnostics = [], suggestions = [], maintenant }) {
  const connues = new Set(suggestions.map((s) => s.cle));
  return diagnostics
    .filter((d) => d.lecon && d.etat === 'resultat' && estLacune(d) && !connues.has(cleSuggestion(d)))
    .map((d) => ({ cle: cleSuggestion(d), semaine: d.semaine, categorie: d.categorie, notion: d.notion, lecon: d.lecon, date: new Date(maintenant).toISOString() }));
}

// Issue d'une suggestion : « suivie » dès qu'une Page de leçon de cette Leçon est terminée (un score de page, hors Pré-test
// et hors Point) depuis la suggestion ; « expiree » `SUGGESTION_SEMAINES` semaines après son apparition ; sinon null (active).
export function issueDeSuggestion(suggestion, lecon, maintenant) {
  const depuis = Date.parse(suggestion.date);
  if ((lecon?.scores ?? []).some((s) => s.page && !s.pretest && !s.point && Date.parse(s.date) >= depuis)) return 'suivie';
  return maintenant - depuis >= SUGGESTION_SEMAINES * 7 * JOUR_MS ? 'expiree' : null;
}

export const suggestionsAvecIssue = (suggestions = [], lecons = [], maintenant) =>
  suggestions.map((s) => ({ ...s, issue: issueDeSuggestion(s, lecons.find((l) => l.id === s.lecon), maintenant) }));

// Encarts de l'accueil : les suggestions actives, les plus récentes d'abord, `ENCARTS_MAX` au plus.
export const encartsDeLAccueil = (suggestions = [], lecons = [], maintenant) =>
  suggestionsAvecIssue(suggestions, lecons, maintenant).filter((s) => !s.issue && lecons.some((l) => l.id === s.lecon))
    .sort((a, b) => b.date.localeCompare(a.date) || a.cle.localeCompare(b.cle)).slice(0, ENCARTS_MAX)
    .map(({ cle, semaine, categorie, notion, lecon, date }) => ({ cle, semaine, categorie, notion, lecon, date }));

// Questions du Point ratées, d'une suggestion (même semaine et matière, hors rétention), avec la réponse choisie.
export const questionsPointRatees = (questions = [], suggestion) => questions.filter((q) => q.point
  && q.point.semaine === suggestion.semaine && q.point.categorie === suggestion.categorie && q.point.role !== 'retention'
  && (q.journal ?? []).some((r) => r.juste === false));
