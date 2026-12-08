// Annonce de l'Objectif du jour (#243) dans un vrai Chrome ou Chromium sans interface piloté par CDP : seulement en fin de Révision
// du jour ou au Retour de quiz d'une Page de leçon ; rien n'est bloqué. Ignoré si le navigateur est absent (échec en CI) ; dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, hote, base, cdp;

const ANNONCE = '🎯 Objectif du jour atteint';
const page = (n) => `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [], questions: [...Array(n)].map((_, i) => ({ id: `q${i}`, type: 'qcm', enonce: `Question ${i} ?`, reponses: ['oui', 'non'], bonne: 0, explication: '' })) })}</script>`;
const fausses = (n) => [...Array(n)].map((_, i) => ({ id: `q${i}`, enonce: `Question ${i} ?`, choisie: 'non', bonne: 'oui', juste: false, sur: false }));
let slugRevision, slugPage, leconPage;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  // Révision : cinq Questions ratées la veille, dues aujourd'hui ; l'Objectif (mode activité) : 5 réponses en Révision.
  slugRevision = (await store.creerEleve({ pseudo: 'Cdp-Obj-Revision', age: 11, niveau: 'Primaire 6' })).slug;
  const id = (await store.creerLecon(slugRevision, { sujet: 'Les volcans', mode: 'libre' })).id;
  await fs.mkdir(path.join(store.leconDir(slugRevision, id), 'lessons'), { recursive: true });
  await fs.writeFile(path.join(store.leconDir(slugRevision, id), 'lessons', '0001-volcans.html'), page(5));
  await store.enregistrerScore(slugRevision, id, { score: 0, page: '0001-volcans.html', questions: fausses(5) }, { maintenant: Date.now() - 86_400_000 });
  // Page : une Leçon avec une page, son quiz sera envoyé aujourd'hui.
  slugPage = (await store.creerEleve({ pseudo: 'Cdp-Obj-Page', age: 11, niveau: 'Primaire 6' })).slug;
  leconPage = (await store.creerLecon(slugPage, { sujet: 'Les fractions', mode: 'libre' })).id;
  await fs.mkdir(path.join(store.leconDir(slugPage, leconPage), 'lessons'), { recursive: true });
  await fs.writeFile(path.join(store.leconDir(slugPage, leconPage), 'lessons', '0001-fractions.html'), page(3));
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
  hote = base.replace('cartable.test', '127.0.0.1'); // appels de l'API depuis Node : cartable.test n'est résolu que par Chrome
});

after(async () => { await environnement?.fermer(); });

const ouvrir = async (slug, hash) => {
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?o=${Date.now()}${hash}` });
};
const annonceVisible = () => cdp.evaluer(`document.getElementById('app').textContent.includes(${JSON.stringify(ANNONCE)})`);
const cliquer = (texte) => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(texte)} && !x.closest('[hidden]')); if (!b) return false; b.click(); return true; })()`);

test('Objectif du jour (#243) : annoncé à la fin de la Révision du jour, jamais au milieu, et rien n’est bloqué', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await ouvrir(slugRevision, '#/revisions');
  for (let i = 1; i <= 5; i++) {
    await jusqua(() => cdp.evaluer(`document.querySelector('.revision-origine')?.textContent.includes('question ${i} sur 5')`), `question ${i}`);
    assert.equal(await annonceVisible(), false, `pas d’annonce à la question ${i}`);
    assert.ok(await cliquer('🤷 Je ne sais pas'));
    await jusqua(() => cliquer(i < 5 ? 'Question suivante ▶️' : 'Continuer ▶️'), `suite après la question ${i}`);
  }
  await jusqua(annonceVisible, 'annonce en fin de série');
  // Rien n'est bloqué : l'Élève peut continuer ou rentrer. L'annonce vient dès la dernière réponse (#243), l'écran de fin
  // ensuite : on attend ses boutons.
  await jusqua(() => cdp.evaluer(`[...document.querySelectorAll('button')].some((b) => b.textContent === '💪 Encore des questions' && !b.disabled)`), 'écran de fin');
  assert.ok(await cliquer('← Mes leçons'));
  await jusqua(() => cdp.evaluer(`location.hash === '#/' && !!document.querySelector('.lecon a')`), 'accueil');
  assert.equal(await annonceVisible(), false, 'l’accueil ne la répète pas');
});

test('Objectif du jour (#243) : annoncé au Retour de quiz d’une Page de leçon, l’Élève continue s’il le veut', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slugPage, `#/lecon/${leconPage}`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.seance-tete')`), 'Séance ouverte');
  assert.equal(await annonceVisible(), false, 'pas d’annonce avant la fin de la page');
  const corps = { score: 0, page: '0001-fractions.html', questions: fausses(3) };
  const envoyer = (route) => fetch(`${hote}api/eleves/${slugPage}/lecons/${leconPage}/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  assert.equal((await envoyer('scores')).status, 201);
  assert.equal((await envoyer('retours')).status, 200);
  await ouvrir(slugPage, `#/lecon/${leconPage}`);
  await jusqua(annonceVisible, 'annonce dans le Retour de quiz');
  assert.ok(await cdp.evaluer(`[...document.querySelectorAll('button')].some((b) => !b.disabled && !b.closest('[hidden]') && /Étape suivante|Revoir|Défi/.test(b.textContent))`), 'un Rebond reste proposé');
});
