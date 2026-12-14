// Écran Mon profil : quand le Quota utilisé (GET …/couts) met du temps à venir, le formulaire reste affiché. Avant,
// l'indicateur d'attente du routeur remplaçait l'écran déjà dessiné et seul « Vue parent » restait. Vrai Chromium sans
// interface piloté par CDP. Ignoré avec un message sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let environnement, base, cdp;

before(async () => {
  if (raison) return;
  const dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-profil-nav-'));
  const profil = await createStore(path.join(dossier, 'eleves')).creerEleve({ pseudo: 'Profil-Nav', age: 12, niveau: 'Secondaire 1' });
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(profil.slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.querySelector('#nav a')`), 'accueil chargé');
});

after(async () => { await environnement?.fermer(); });

test('Mon profil : un Quota utilisé lent ne fait pas disparaître le formulaire', { skip: raison, timeout: 30_000 }, async () => {
  // GET …/couts retardé de 1,5 s, bien au-delà du délai de l'indicateur d'attente (400 ms).
  await cdp.evaluer(`const f = window.fetch; window.fetch = async (url, o) => { if (String(url).endsWith('/couts')) await new Promise((r) => setTimeout(r, 1500)); return f(url, o); }; true`);
  await cdp.evaluer(`location.hash = '#/profil'; true`);
  await attendre(800); // l'indicateur serait posé, les coûts pas encore là
  assert.equal(await cdp.evaluer(`!!document.querySelector('#app form')`), true, 'formulaire affiché pendant la lecture des coûts');
  await jusqua(() => cdp.evaluer(`document.querySelector('#app .cout')?.textContent.startsWith('Quota utilisé')`), 'Quota utilisé affiché');
  assert.equal(await cdp.evaluer(`document.querySelector('#app h2')?.textContent`), 'Mon profil');
  assert.equal(await cdp.evaluer(`!!document.querySelector('#app form')`), true, 'formulaire toujours là');
  assert.equal(await cdp.evaluer(`[...document.querySelectorAll('#app button')].filter((b) => b.textContent.includes('Vue parent')).length`), 1);
  assert.equal(await cdp.evaluer(`!!document.querySelector('.attente-chargement')`), false);
});
