// « Ton prof te recommande » sur l'accueil (#339) : les contrôles sous 10 jours, le plus urgent d'abord, caché sans besoin,
// aucune raison de Lacune. Vrai Chrome/Chromium sans interface piloté par CDP via test/aide-navigateur.js, dates relatives
// à aujourd'hui. Ignoré avec un message sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, slug, slugVide, ids, slugJour, idsJour, storeJour;

// Jour local à n jours d'aujourd'hui (AAAA-MM-JJ).
const jourDans = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-ctrl-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Ctrl-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  const cree = async (pseudo, lecons) => {
    const eleve = (await store.creerEleve({ pseudo, age: 12, niveau: 'Secondaire 1' })).slug;
    const ids = [];
    for (const [titre, categorie, jours] of lecons) {
      const l = await store.creerLecon(eleve, { sujet: titre, mode: 'revision', dateControle: jourDans(jours) });
      await fs.writeFile(path.join(eleves, eleve, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre, categorie, objectifs: [] }));
      ids.push(l.id);
    }
    return [eleve, ids];
  };
  [slug, ids] = await cree('Reco-Nav', [['Volcans', 'Sciences', 9], ['Fractions', 'Mathématiques', 1], ['Verbes', 'Français', 4], ['Loin', 'Histoire', 12], ['Passé', 'Géographie', -1]]);
  [slugVide] = await cree('Reco-Vide', [['Loin', 'Histoire', 12], ['Passé', 'Géographie', -1]]);
  storeJour = store;
  [slugJour, idsJour] = await cree('Reco-Jour', [['Verbes', 'Français', 9]]);
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

const ouvrirAccueil = async (eleve) => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(eleve)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.lecon')`), 'accueil chargé');
};

test('Accueil : l’encadré est en tête, avec les contrôles sous 10 jours, le plus urgent d’abord, et mène à la Leçon', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slug);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.encadre-prof')`), 'encadré affiché');
  assert.equal(await cdp.evaluer(`document.querySelector('.encadre-prof h2').textContent`), 'Ton prof te recommande');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.recommandation')].map((r) => [r.querySelector('strong').textContent, r.querySelector('.doux')?.textContent, r.querySelector('.encart-action').textContent])`), [
    ['Prépare ton contrôle de Mathématiques', 'C’est pour demain', 'Continuer →'],
    ['Prépare ton contrôle de Français', `C’est pour ${await cdp.evaluer(`new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(new Date(Date.now() + 4 * 86_400_000))`)}`, 'Continuer →'],
    ['Prépare ton contrôle de Sciences', `C’est pour ${await cdp.evaluer(`new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(new Date(Date.now() + 9 * 86_400_000))`)}`, 'Continuer →'],
  ], 'ni J+12 ni contrôle passé ; le plus urgent d’abord');
  assert.equal(await cdp.evaluer(`document.querySelector('.encadre-prof').previousElementSibling === null`), true, 'en tête de l’accueil');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.encarts-controles, .encart-lacune').length`), 0, 'les anciens encarts ont disparu');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');
  assert.equal(await cdp.evaluer(`document.querySelector('.recommandation').getAttribute('href')`), `#/lecon/${ids[1]}`);
  await cdp.evaluer(`document.querySelector('a.recommandation').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/lecon/${ids[1]}'`), 'Leçon ouverte');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Accueil : sans besoin faisable, l’encadré est caché', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugVide);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.encadre-prof').length`), 0);
  assert.deepEqual(cdp.erreursPage, []);
});

test('Accueil : liste figée, ✓ après un quiz réussi, puis « Nouveau » pour un contrôle qui arrive', { skip: raison, timeout: 60_000 }, async () => {
  // Un contrôle de Français dans 9 jours (rang 2), figé au premier affichage.
  const [idVerbes] = idsJour;
  await ouvrirAccueil(slugJour);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.encadre-prof')`), 'encadré affiché');
  const lignes = () => cdp.evaluer(`[...document.querySelectorAll('.recommandation')].map((r) => [r.querySelector('strong').firstChild.textContent, !!r.querySelector('.recommandation-nouveau'), r.querySelector('.recommandation-fait')?.textContent ?? null])`);
  assert.deepEqual(await lignes(), [['Prépare ton contrôle de Français', false, null]]);
  // Un quiz de page réussi dans la Leçon : au rechargement, la recommandation est cochée ✓.
  const envoi = await cdp.evaluer(`fetch('/api/eleves/${slugJour}/lecons/${idVerbes}/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ score: 90, page: '0001-page.html' }) }).then((r) => r.status)`);
  assert.equal(envoi, 201);
  await cdp.evaluer(`location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.recommandation-fait')`), '✓ affiché');
  assert.deepEqual(await lignes(), [['Prépare ton contrôle de Français', false, '✓ Fait']]);
  assert.equal(await cdp.evaluer(`document.querySelector('.tout-fait').textContent`), 'Tout ce que je t’ai conseillé est fait ✓');
  // Un contrôle demain (rang 1) arrive en cours de journée : il entre avec « Nouveau ».
  const l = await storeJour.creerLecon(slugJour, { sujet: 'Fractions', mode: 'revision', dateControle: jourDans(1) });
  await fs.writeFile(path.join(dossier, 'eleves', slugJour, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre: 'Fractions', categorie: 'Mathématiques', objectifs: [] }));
  await cdp.evaluer(`location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.recommandation-nouveau')`), 'Nouveau affiché');
  assert.deepEqual(await lignes(), [['Prépare ton contrôle de Français', false, '✓ Fait'], ['Prépare ton contrôle de Mathématiques', true, null]]);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.tout-fait').length`), 0);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('nav .recommandation-nouveau').length`), 0, 'aucun badge dans la navigation');
  assert.deepEqual(cdp.erreursPage, []);
});
