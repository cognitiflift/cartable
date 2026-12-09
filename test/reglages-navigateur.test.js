// Écran Réglages (#327) à largeur de téléphone : bouton sous la grille de « Qui es-tu ? », deux groupes titrés, une
// liste Modèle et une liste Effort par appel avec « (conseillé) », changement enregistré au `change`, retour aux
// réglages conseillés. Vrai Chromium sans interface piloté par CDP. Ignoré avec un message sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, hote, cdp;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-reglages-nav-'));
  await createStore(path.join(dossier, 'eleves')).creerEleve({ pseudo: 'Regl-Nav', age: 10, niveau: 'Primaire 5' });
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, hote, cdp } = environnement);
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
});

after(async () => { await environnement?.fermer(); });

const reglagesDuServeur = async () => (await (await fetch(`${hote}api/reglages`)).json()).taches;

test('Réglages : bouton sur « Qui es-tu ? », deux groupes, « (conseillé) », changement enregistré, retour aux conseils', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.evaluer(`localStorage.removeItem('pseudo'); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('button.bouton-reglages')`), 'bouton Réglages');
  assert.equal(await cdp.evaluer(`document.querySelector('h2').textContent`), 'Qui es-tu ?');
  assert.equal(await cdp.evaluer(`document.querySelector('button.bouton-reglages').textContent`), '⚙️ Réglages');
  assert.equal(await cdp.evaluer(`document.querySelector('.grille').compareDocumentPosition(document.querySelector('button.bouton-reglages')) & Node.DOCUMENT_POSITION_FOLLOWING`), 4, 'sous la grille');

  await cdp.evaluer(`document.querySelector('button.bouton-reglages').click(); true`);
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.reglages-groupe').length === 2`), 'deux groupes');
  assert.equal(await cdp.evaluer(`location.hash`), '#/reglages');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.reglages-groupe h3')].map((t) => t.textContent)`), ['L\'Élève attend', 'En arrière-plan']);
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.reglages-groupe')].map((g) => g.querySelectorAll('.reglage').length)`), [4, 7]);
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.reglages-groupe')[0].querySelectorAll('.reglage strong')].map((s) => s.textContent)`), ['Pré-test', 'Page de leçon', 'Rebond', 'Propositions']);
  assert.equal(await cdp.evaluer(`document.getElementById('reglage-page-modele').selectedOptions[0].textContent`), 'Opus (conseillé)');
  assert.equal(await cdp.evaluer(`document.getElementById('reglage-propositions-modele').selectedOptions[0].textContent`), 'Haiku (conseillé)');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('#reglage-page-effort option')[0].textContent`), 'faible (conseillé)');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'sans défilement horizontal');

  await cdp.evaluer(`const s = document.getElementById('reglage-page-modele'); s.value = 'sonnet'; s.dispatchEvent(new Event('change')); true`);
  await jusqua(async () => (await reglagesDuServeur()).find((t) => t.cle === 'page').effectif.modele === 'sonnet', 'Modèle enregistré');
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.reglage-change')`), 'tâche marquée changée');
  await cdp.evaluer(`const e = document.getElementById('reglage-page-effort'); e.value = 'medium'; e.dispatchEvent(new Event('change')); true`);
  await jusqua(async () => JSON.stringify((await reglagesDuServeur()).find((t) => t.cle === 'page').effectif) === '{"modele":"sonnet","effort":"medium"}', 'effort enregistré');
  await jusqua(() => cdp.evaluer(`document.getElementById('reglage-page-effort').value === 'medium' && document.getElementById('reglage-page-modele').value === 'sonnet'`), 'listes à jour');

  await cdp.evaluer(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Revenir aux réglages conseillés').click(); true`);
  await jusqua(async () => (await reglagesDuServeur()).every((t) => !t.change), 'réglages conseillés rétablis');
  await jusqua(() => cdp.evaluer(`document.getElementById('reglage-page-modele').value === 'opus' && !document.querySelector('.reglage-change')`), 'écran revenu au conseil');
});

test('Réglages (#329) : « pas encore de tour » à vide, puis durée habituelle et Coût moyen une fois des tours enregistrés', { skip: raison, timeout: 60_000 }, async () => {
  const texte = (cle) => cdp.evaluer(`document.getElementById('reglage-${cle}-modele').closest('.reglage').querySelector('.reglage-mesures').textContent`);
  await cdp.evaluer(`location.hash = '#/reglages'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.reglage-mesures')`), 'mesures affichées');
  assert.equal(await texte('page'), 'pas encore de tour');
  const tour = { tache: 'propositions', coutUsd: 0.21, entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, dureeMs: 48_000, modeles: [], date: '2026-03-01T10:00:00.000Z' };
  await fs.writeFile(path.join(dossier, 'eleves', 'regl-nav', 'couts-propositions.json'), JSON.stringify([tour]));
  await cdp.evaluer(`location.reload(); true`);
  await jusqua(async () => (await texte('propositions')) === '48 s d\'habitude · 0,21 $ en moyenne', 'mesure des Propositions');
  assert.equal(await texte('page'), 'pas encore de tour');
});
