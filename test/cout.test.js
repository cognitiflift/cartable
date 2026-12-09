import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coutDuTour, cumulerCouts, additionnerCouts, mesuresParTache } from '../lib/cout.js';
import { TACHES, validerTache } from '../lib/tache.js';

test('Types de tâche : un ensemble fermé (première Séance, page, Rebond, Propositions, Variantes, carte), tout autre refusé', () => {
  assert.deepEqual(TACHES, ['premiereSeance', 'page', 'rebond', 'propositions', 'variantes', 'carte', 'carteBadge', 'bulletin', 'emploiDuTemps', 'point', 'questionsPoint']);
  assert.equal(validerTache('rebond'), 'rebond');
  assert.throws(() => validerTache('retourQuiz'), /Type de tâche inconnu/);
});

test('Coût d\'un tour : coût, usage, durée et Modèle tirés de la réponse JSON de claude -p', () => {
  const reponse = {
    type: 'result', result: 'ok', session_id: 's', duration_ms: 12345, total_cost_usd: 0.0421,
    usage: { input_tokens: 12, output_tokens: 900, cache_read_input_tokens: 30000, cache_creation_input_tokens: 5000 },
    modelUsage: { 'claude-sonnet-5-5': { costUSD: 0.04 }, 'claude-haiku-5-5': { costUSD: 0.0021 } },
  };
  assert.deepEqual(coutDuTour(reponse, 'page'), {
    tache: 'page', coutUsd: 0.0421, entree: 12, sortie: 900, cacheLu: 30000, cacheEcrit: 5000, dureeMs: 12345,
    modeles: ['claude-sonnet-5-5', 'claude-haiku-5-5'],
  });
});

test('Coût d\'un tour : les champs absents ou mal formés valent 0, sans erreur', () => {
  assert.deepEqual(coutDuTour({ result: 'ok', total_cost_usd: 'cher', usage: null }, 'rebond'), {
    tache: 'rebond', coutUsd: 0, entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, dureeMs: 0, modeles: [],
  });
  assert.equal(coutDuTour(undefined, 'page').coutUsd, 0);
});

test('Coût d\'un tour relancé (#328) : la relance s\'ajoute au tour, ses Modèles en plus, sans changer son type de tâche', () => {
  const tour = { ...coutDuTour({ total_cost_usd: 0.1, duration_ms: 1000, usage: { input_tokens: 10, output_tokens: 5 }, modelUsage: { opus: {} } }, 'page'), relais: true };
  const relance = coutDuTour({ total_cost_usd: 0.2, duration_ms: 500, usage: { input_tokens: 1, cache_read_input_tokens: 7 }, modelUsage: { opus: {}, sonnet: {} } }, 'page');
  assert.deepEqual(additionnerCouts(tour, relance), {
    tache: 'page', coutUsd: 0.3, entree: 11, sortie: 5, cacheLu: 7, cacheEcrit: 0, dureeMs: 1500, modeles: ['opus', 'sonnet'], relais: true,
  });
  // Coût inconnu d'un côté : l'autre reste tel quel.
  assert.equal(additionnerCouts(tour, undefined), tour);
  assert.equal(additionnerCouts(null, relance), relance);
});

test('Coût d\'un tour : un type de tâche inconnu est refusé', () => {
  assert.throws(() => coutDuTour({}, 'bavardage'), /tâche/);
});

test('Cumul : total des tours et détail par type de tâche, chaque type présent même sans tour', () => {
  const tours = [
    { tache: 'premiereSeance', coutUsd: 0.1, entree: 10, sortie: 100, cacheLu: 1000, cacheEcrit: 500, dureeMs: 2000, modeles: ['m'] },
    { tache: 'rebond', coutUsd: 0.2, entree: 20, sortie: 200, cacheLu: 2000, cacheEcrit: 0, dureeMs: 3000, modeles: ['m'] },
    { tache: 'rebond', coutUsd: 0.05, entree: 1, sortie: 2, cacheLu: 3, cacheEcrit: 4, dureeMs: 5, modeles: [] },
  ];
  const vide = { coutUsd: 0, tours: 0, entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, dureeMs: 0 };
  assert.deepEqual(cumulerCouts(tours), {
    total: { coutUsd: 0.35, tours: 3, entree: 31, sortie: 302, cacheLu: 3003, cacheEcrit: 504, dureeMs: 5005 },
    parTache: {
      premiereSeance: { coutUsd: 0.1, tours: 1, entree: 10, sortie: 100, cacheLu: 1000, cacheEcrit: 500, dureeMs: 2000 },
      page: vide,
      rebond: { coutUsd: 0.25, tours: 2, entree: 21, sortie: 202, cacheLu: 2003, cacheEcrit: 4, dureeMs: 3005 },
      propositions: vide,
      variantes: vide,
      carte: vide,
      carteBadge: vide,
      bulletin: vide,
      emploiDuTemps: vide,
      point: vide,
      questionsPoint: vide,
    },
  });
  assert.deepEqual(cumulerCouts([]).total, vide);
  assert.deepEqual(cumulerCouts(undefined).total, vide);
});

test('Cumul : un tour d\'un type inconnu ou mal formé compte dans le total sans casser le détail', () => {
  const { total, parTache } = cumulerCouts([{ tache: 'ancien', coutUsd: 0.5 }, null]);
  assert.equal(total.coutUsd, 0.5);
  assert.equal(total.tours, 1);
  assert.equal(total.entree, 0);
  assert.deepEqual(Object.keys(parTache), ['premiereSeance', 'page', 'rebond', 'propositions', 'variantes', 'carte', 'carteBadge', 'bulletin', 'emploiDuTemps', 'point', 'questionsPoint']);
});

const t = (jour, dureeMs, coutUsd, tache = 'page') => ({ tache, coutUsd, dureeMs, date: `2026-02-${String(jour).padStart(2, '0')}T08:00:00.000Z` });

test('Mesures par tâche : médiane (impaire, paire) et Coût moyen ; une tâche sans tour vaut null', () => {
  const impair = mesuresParTache([t(1, 10_000, 0.1), t(2, 50_000, 0.2), t(3, 30_000, 0.3)]);
  assert.deepEqual(impair.page, { tours: 3, dureeMedianeS: 30, coutMoyenUsd: 0.2 });
  assert.equal(impair.rebond, null);
  assert.equal(mesuresParTache([t(1, 10_000, 0.1), t(2, 20_000, 0.1)]).page.dureeMedianeS, 15);
  assert.deepEqual(Object.keys(mesuresParTache([])), TACHES);
});

test('Mesures par tâche : un tour sans durée compte dans le Coût moyen, pas dans la médiane ; sans aucune durée, médiane null', () => {
  const m = mesuresParTache([t(1, 0, 0.3), t(2, 40_000, 0.1), t(3, undefined, 0.2)]).page;
  assert.equal(m.dureeMedianeS, 40);
  assert.equal(m.coutMoyenUsd, 0.2);
  assert.equal(mesuresParTache([t(1, 0, 0.4)]).page.dureeMedianeS, null);
});

test('Mesures par tâche : les 20 plus récents seulement (par date), les tours mal formés ignorés', () => {
  const tours = Array.from({ length: 21 }, (_, i) => t(21 - i, 1000, i === 20 ? 100 : 0.1)); // le plus ancien (jour 1) coûte 100
  const m = mesuresParTache([...tours, null, 'x'], { derniers: 20 }).page;
  assert.equal(m.tours, 20);
  assert.equal(m.coutMoyenUsd, 0.1);
});
