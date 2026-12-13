// Bilan proposé par le parent (#354) à largeur de téléphone : dans la rubrique Programme de la Vue parent, « Proposer un Bilan »
// de la matière et de chaque thème, « Retirer la proposition » à la place une fois proposé, une seule proposition par matière
// (la nouvelle remplace l'ancienne), boutons ≥ 44 px, pas de défilement horizontal. Vrai Chrome/Chromium sans interface piloté par
// CDP via test/aide-navigateur.js. Ignoré sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, hote, cdp, slug;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-proposition-'));
  const store = createStore(path.join(dossier, 'eleves'));
  slug = (await store.creerEleve({ pseudo: 'Proposition-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, hote, cdp } = environnement);
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
});

after(async () => { await environnement?.fermer(); });

const sciences = `[...document.querySelectorAll('.programme-parent-matiere')].find((d) => d.querySelector('summary strong').textContent === 'Sciences')`;
const boutons = `[...${sciences}.querySelectorAll('.programme-proposition button, .programme-theme > .actions-parent button')]`;
const textes = () => cdp.evaluer(`${boutons}.map((b) => b.textContent)`);

test('Vue parent : Proposer un Bilan (matière, thème), une seule par matière, Retirer la proposition, boutons ≥ 44 px, sans défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.programme-parent-matiere').length === 10`), 'rubrique Programme affichée');
  await cdp.evaluer(`${sciences}.querySelector('summary').click(); true`);
  await jusqua(() => cdp.evaluer(`${sciences}.open`), 'Sciences ouverte');
  const depart = await textes();
  assert.equal(depart.length, 5, 'la matière et ses quatre thèmes');
  assert.deepEqual(depart, ['Proposer un Bilan de la matière', ...Array(4).fill('Proposer un Bilan')]);
  assert.equal(await cdp.evaluer(`${boutons}.every((b) => b.getBoundingClientRect().height >= 43.5)`), true, 'boutons ≥ 44 px');

  // Un thème (Biologie, 3e bouton : matière, Démarche scientifique, Biologie) : « Retirer la proposition » à sa place.
  await cdp.evaluer(`${boutons}[2].click(); true`);
  await jusqua(() => cdp.evaluer(`${sciences}?.open && ${boutons}[2].textContent === 'Retirer la proposition'`), 'thème proposé, matière toujours ouverte');
  assert.deepEqual((await textes()).map((t) => t === 'Retirer la proposition'), [false, false, true, false, false]);
  assert.equal(await cdp.evaluer(`${boutons}[2].getAttribute('aria-label')`), 'Retirer la proposition : Biologie');
  const [matiere] = (await (await fetch(`${hote}api/eleves/${slug}/parent/programme`)).json()).matieres.filter((m) => m.categorie === 'Sciences');
  assert.deepEqual([matiere.proposition.perimetre, matiere.proposition.theme], ['theme', 'Biologie']);
  assert.deepEqual((await (await fetch(`${hote}api/eleves/${slug}/lecons`)).json()), [], 'aucune Leçon');

  // La matière : remplace la proposition du thème (une seule par matière).
  await cdp.evaluer(`${boutons}[0].click(); true`);
  await jusqua(() => cdp.evaluer(`${boutons}[0].textContent === 'Retirer la proposition'`), 'matière proposée');
  assert.deepEqual((await textes()).map((t) => t === 'Retirer la proposition'), [true, false, false, false, false]);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');

  await cdp.evaluer(`${boutons}[0].click(); true`);
  await jusqua(() => cdp.evaluer(`${boutons}.every((b) => b.textContent.startsWith('Proposer un Bilan'))`), 'proposition retirée');
  const apres = (await (await fetch(`${hote}api/eleves/${slug}/parent/programme`)).json()).matieres.find((m) => m.categorie === 'Sciences');
  assert.equal(apres.proposition, null);
  assert.deepEqual(cdp.erreursPage, []);
});
