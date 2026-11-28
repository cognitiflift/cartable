// Temps actif et règle de l'Objectif du jour (spec #242, ticket #243). Le temps actif est le temps passé sur une Page
// de leçon, un quiz ou une Révision du jour : l'écran note l'instant de chaque geste (réponse, toucher, touche, défilement)
// et l'envoie ; l'appli additionne les écarts entre deux gestes qui se suivent de PAUSE_MAX_MS au plus. Une pause plus
// longue ne compte pas, un onglet laissé ouvert sans geste non plus. Enregistré dans l'Espace personnel, par jour local,
// comme événements datés { type: 'temps-actif', date, jour, secondes }. Module pur.
// La pause de 2 minutes et les durées proposées sont des hypothèses à mesurer (docs/cadres-scientifiques.md).

import { dateValide, jourLocal, jourValide } from './jour.js';

export const PAUSE_MAX_MS = 2 * 60_000;
export const MODES_OBJECTIF = ['activite', 'minutes'];
export const MINUTES_PROPOSEES = [10, 15, 20, 30];
export const MINUTES_DEFAUT = 15;

// Temps actif (secondes entières) par jour local, à partir des instants des gestes (ms) : { 'AAAA-MM-JJ': secondes }.
// Un écart à cheval sur minuit est partagé entre les deux jours.
export function tempsActifParJour(instants = []) {
  const tries = [...new Set(instants.filter((x) => Number.isFinite(x)))].sort((x, y) => x - y);
  const ms = {};
  for (let i = 1; i < tries.length; i++) {
    let debut = tries[i - 1];
    const fin = tries[i];
    if (fin - debut > PAUSE_MAX_MS) continue;
    while (debut < fin) {
      const minuit = new Date(debut).setHours(24, 0, 0, 0);
      const bout = Math.min(fin, minuit);
      ms[jourLocal(debut)] = (ms[jourLocal(debut)] ?? 0) + bout - debut;
      debut = bout;
    }
  }
  return Object.fromEntries(Object.entries(ms).map(([j, t]) => [j, Math.round(t / 1000)]).filter(([, s]) => s > 0));
}

// Temps actif enregistré (secondes) par jour local, d'après les événements `temps-actif` de l'Élève.
export function secondesParJour(evenements = []) {
  const parJour = {};
  for (const e of evenements) {
    if (e?.type !== 'temps-actif' || !dateValide(e.date) || !jourValide(e.jour) || !(e.secondes > 0)) continue;
    parJour[e.jour] = (parJour[e.jour] ?? 0) + e.secondes;
  }
  return parJour;
}

// Règle de l'Objectif du jour lue dans le Profil : { mode: 'activite' } (Profils existants, sans réglage) ou
// { mode: 'minutes', minutes }.
export function regleObjectif(profil) {
  if (profil?.objectifMode !== 'minutes') return { mode: 'activite' };
  return { mode: 'minutes', minutes: MINUTES_PROPOSEES.includes(profil.objectifMinutes) ? profil.objectifMinutes : MINUTES_DEFAUT };
}
