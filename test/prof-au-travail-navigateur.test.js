// Le prof au travail (pixel art) et la bascule vers les Révisions du jour, dans un vrai Chrome ou Chromium sans interface
// piloté par CDP : pendant que le prof prépare une page (faux `claude` tenu par un fichier témoin), l'écran montre le
// prof, puis passe tout seul aux révisions s'il y en a à faire ; sinon il reste sur le prof. Ignoré si le navigateur est absent.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, temoin;
const eleves = {};

const quiz = (n) => JSON.stringify({ objectifs: [], questions: [...Array(n)].map((_, i) => ({ id: `q${i}`, type: 'qcm', enonce: `Question ${i} ?`, reponses: ['oui', 'non'], bonne: 0, explication: '' })) });
const fausses = (n) => [...Array(n)].map((_, i) => ({ id: `q${i}`, enonce: `Question ${i} ?`, choisie: 'non', bonne: 'oui', juste: false, sur: false }));

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-prof-travail-'));
  const store = createStore(path.join(dossier, 'eleves'));
  // Une Leçon à commencer (ouverte par le Point : bouton « Commencer »), pour chaque Élève.
  const nouvelleLecon = async (slug) => (await store.creerLecon(slug, { sujet: 'Les volcans', mode: 'libre', point: { categorie: 'Sciences', notion: 'Les volcans' } })).id;
  const avec = (await store.creerEleve({ pseudo: 'Cdp-Prof-Revisions', age: 11, niveau: 'Primaire 6' })).slug;
  // Révisions dues : trois Questions ratées la veille dans une autre Leçon.
  const ancienne = (await store.creerLecon(avec, { sujet: 'Les fractions', mode: 'libre' })).id;
  await fs.mkdir(path.join(store.leconDir(avec, ancienne), 'lessons'), { recursive: true });
  await fs.writeFile(path.join(store.leconDir(avec, ancienne), 'lessons', '0001-fractions.html'), `<script type="application/json" id="cartable-quiz">${quiz(3)}</script>`);
  await store.enregistrerScore(avec, ancienne, { score: 0, page: '0001-fractions.html', questions: fausses(3) }, { maintenant: Date.now() - 86_400_000 });
  eleves.avec = { slug: avec, id: await nouvelleLecon(avec) };
  const sans = (await store.creerEleve({ pseudo: 'Cdp-Prof-Sans', age: 11, niveau: 'Primaire 6' })).slug;
  eleves.sans = { slug: sans, id: await nouvelleLecon(sans) };
  temoin = path.join(dossier, 'attendre');
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
while [ -e '${temoin}' ]; do sleep 0.05; done
mkdir -p lessons
echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan"]}' > lesson.json
echo '<p>écrite</p>' > lessons/0001-page.html
echo '{"result":"Voici ta première page.","session_id":"s-1","is_error":false}'
`, { mode: 0o755 });
  environnement = await ouvrirEnvironnement({ dossier, env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier } });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

const commencer = async ({ slug, id }) => {
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?o=${Date.now()}#/lecon/${id}` });
  await jusqua(() => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commencer'); if (!b) return false; b.click(); return true; })()`), 'bouton Commencer');
};
const profVisible = () => cdp.evaluer(`!!document.querySelector('.seance-centre .prof-pixel')`);
const revisionsOuvertes = () => cdp.evaluer(`document.querySelector('.revisions-en-attente')?.style.display === ''`);

test('Prof au travail : pendant la première page, le prof dessiné, puis les Révisions du jour s’ouvrent seules', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await fs.writeFile(temoin, '');
  try {
    await commencer(eleves.avec);
    await jusqua(profVisible, 'prof dessiné');
    assert.equal(await revisionsOuvertes(), false, 'pas de bascule immédiate');
    await jusqua(revisionsOuvertes, 'révisions ouvertes seules', 8000);
    assert.ok(await cdp.evaluer(`!!document.querySelector('.revisions-en-attente .fiche-barre .prof-pixel.petit')`), 'le petit prof dans la barre');
  } finally {
    await fs.rm(temoin, { force: true });
  }
  await jusqua(() => cdp.evaluer(`document.querySelector('.revisions-en-attente').textContent.includes('Ta page est prête')`), 'page prête annoncée');
});

test('Prof au travail : sans révision due, l’écran reste sur le prof', { skip: raison, timeout: 60_000 }, async () => {
  await fs.writeFile(temoin, '');
  try {
    await commencer(eleves.sans);
    await jusqua(profVisible, 'prof dessiné');
    await attendre(4000);
    assert.equal(await revisionsOuvertes(), false);
    assert.ok(await profVisible());
  } finally {
    await fs.rm(temoin, { force: true });
  }
});
