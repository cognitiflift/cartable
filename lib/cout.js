// Coût d'un tour du prof : chaque appel à `claude -p` garde le coût et l'usage renvoyés dans sa réponse JSON,
// avec son type de tâche (lib/tache.js). Le coût sert d'indicateur relatif (abonnement Pro, ADR 0001).
import { TACHES, validerTache } from './tache.js';

const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

// Tour enregistré à partir de la réponse JSON de `claude -p` : tout champ absent ou mal formé vaut 0.
// `modeles` : Modèles réellement utilisés (plusieurs si un Modèle de secours a pris le relais).
export function coutDuTour(reponse, tache) {
  validerTache(tache);
  const usage = reponse?.usage ?? {};
  const modelUsage = reponse?.modelUsage;
  return {
    tache,
    coutUsd: nombre(reponse?.total_cost_usd),
    entree: nombre(usage.input_tokens),
    sortie: nombre(usage.output_tokens),
    cacheLu: nombre(usage.cache_read_input_tokens),
    cacheEcrit: nombre(usage.cache_creation_input_tokens),
    dureeMs: nombre(reponse?.duration_ms),
    modeles: modelUsage && typeof modelUsage === 'object' ? Object.keys(modelUsage) : [],
  };
}

const CHAMPS = ['coutUsd', 'entree', 'sortie', 'cacheLu', 'cacheEcrit', 'dureeMs'];

// Coût d'un tour et de sa relance (quiz mal formé corrigé avant l'Élève, #328) : un seul tour enregistré, qui garde
// le type de tâche et les autres champs du tour, avec les Modèles des deux appels. Un coût inconnu (null) ne change rien.
export function additionnerCouts(tour, relance) {
  if (!tour || !relance) return tour ?? relance;
  const somme = { ...tour, modeles: [...new Set([...(tour.modeles ?? []), ...(relance.modeles ?? [])])] };
  for (const champ of CHAMPS) somme[champ] = nombre(tour[champ]) + nombre(relance[champ]);
  somme.coutUsd = Math.round(somme.coutUsd * 1e6) / 1e6;
  return somme;
}

function additionner(tours) {
  const somme = { coutUsd: 0, tours: tours.length, entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, dureeMs: 0 };
  for (const tour of tours) for (const champ of CHAMPS) somme[champ] += nombre(tour[champ]);
  somme.coutUsd = Math.round(somme.coutUsd * 1e6) / 1e6; // sans bruit des additions flottantes
  return somme;
}

// Cumul de tours enregistrés : le total, et le détail par type de tâche (chaque type présent, même sans tour).
// Un tour mal formé est ignoré ; un tour d'un type inconnu compte seulement dans le total.
export function cumulerCouts(tours = []) {
  const valides = (Array.isArray(tours) ? tours : []).filter((t) => t && typeof t === 'object');
  return {
    total: additionner(valides),
    parTache: Object.fromEntries(TACHES.map((tache) => [tache, additionner(valides.filter((t) => t.tache === tache))])),
  };
}

const mediane = (valeurs) => {
  const tries = [...valeurs].sort((a, b) => a - b);
  const m = tries.length >> 1;
  return tries.length % 2 ? tries[m] : (tries[m - 1] + tries[m]) / 2;
};

// Mesures par tâche (#329) : durée médiane et Coût moyen des `derniers` tours les plus récents (par `date`), tous Élèves
// confondus. Un tour sans durée ne compte pas dans la médiane (`dureeMedianeS` null s'il n'en reste aucun) mais compte
// dans le Coût moyen. Une tâche sans tour vaut null. Un tour mal formé est ignoré.
export function mesuresParTache(tours = [], { derniers = 20 } = {}) {
  const valides = (Array.isArray(tours) ? tours : []).filter((t) => t && typeof t === 'object');
  return Object.fromEntries(TACHES.map((tache) => {
    const recents = valides.filter((t) => t.tache === tache)
      .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).slice(0, derniers);
    if (!recents.length) return [tache, null];
    const durees = recents.map((t) => nombre(t.dureeMs)).filter((d) => d > 0);
    return [tache, {
      tours: recents.length,
      dureeMedianeS: durees.length ? mediane(durees) / 1000 : null,
      coutMoyenUsd: Math.round(recents.reduce((s, t) => s + nombre(t.coutUsd), 0) / recents.length * 1e6) / 1e6,
    }];
  }));
}
