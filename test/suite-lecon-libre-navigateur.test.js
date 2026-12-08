// Fin de Leçon libre (#262) dans un vrai Chrome ou Chromium sans interface piloté par CDP : tous les Objectifs atteints, l'Étape
// suivante montre « Continuer : <ensuite> » et « J'ai fini pour aujourd'hui » si le prof a prévu une suite, rien sinon.
// Faux `claude` qui répond sans ligne CHOIX. Ignoré si le navigateur est absent (échec en CI) ; dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, hote, base, cdp;

const page = `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [1], questions: [{ id: 'q0', type: 'qcm', enonce: 'Question ?', reponses: ['oui', 'non'], bonne: 0, explication: '' }] })}</script>`;
const lecons = {};

// Leçon libre d'une page, son unique Objectif atteint par un quiz réussi, avec ou sans suite prévue dans lesson.json.
async function preparer(store, pseudo, ensuite) {
  const slug = (await store.creerEleve({ pseudo, age: 11, niveau: 'Primaire 6' })).slug;
  const id = (await store.creerLecon(slug, { sujet: 'Le football', mode: 'libre' })).id;
  const dir = store.leconDir(slug, id);
  await fs.mkdir(path.join(dir, 'lessons'), { recursive: true });
  await fs.writeFile(path.join(dir, 'lessons', '0001-passes.html'), page);
  const meta = JSON.parse(await fs.readFile(path.join(dir, 'lesson.json'), 'utf8').catch(() => '{}'));
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ ...meta, objectifs: ['Faire une passe'], ...(ensuite && { ensuite }) }));
  return { slug, id };
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  lecons.avec = await preparer(store, 'Cdp-Suite-Avec', 'Deviner où part le ballon');
  lecons.sans = await preparer(store, 'Cdp-Suite-Sans', null);
  const reponse = JSON.stringify({ result: "Bravo, tu as tout réussi ! Que veux-tu découvrir ensuite ?\nCHOIX: Les gardiens célèbres | Non, j'ai fini", session_id: 's-suite', is_error: false, total_cost_usd: 0.01, duration_ms: 10, usage: { input_tokens: 1, output_tokens: 1 } });
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh\nprintf '%s\\n' '${reponse.replace(/'/g, `'\\''`)}'\n`, { mode: 0o755 });
  environnement = await ouvrirEnvironnement({ dossier, env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier } });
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
const boutons = () => cdp.evaluer(`[...document.querySelectorAll('.choix button')].map((b) => b.textContent.trim())`);
const cliquer = (debut) => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(debut)}) && !x.closest('[hidden]')); if (!b) return false; b.click(); return true; })()`);

// Quiz réussi puis Retour : l'Étape suivante est proposée ; l'Élève la choisit.
async function finirLecon({ slug, id }) {
  const corps = { score: 100, page: '0001-passes.html', objectifs: [1], questions: [{ id: 'q0', enonce: 'Question ?', choisie: 'oui', bonne: 'oui', juste: true, sur: true }] };
  const envoyer = (route) => fetch(`${hote}api/eleves/${slug}/lecons/${id}/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  assert.equal((await envoyer('scores')).status, 201);
  assert.equal((await envoyer('retours')).status, 200);
  await ouvrir(slug, `#/lecon/${id}`);
  await jusqua(() => cliquer('➡️ Étape suivante'), 'Étape suivante proposée');
  // Tour du prof fini : son dernier message n'est plus le Retour de quiz, et l'écran n'attend plus.
  await jusqua(async () => {
    const { messages } = await (await fetch(`${hote}api/eleves/${slug}/lecons/${id}`)).json();
    return messages.at(-1)?.role === 'agent' && !messages.at(-1).retourQuiz && !(await cdp.evaluer(`document.body.textContent.includes('prépare la suite')`));
  }, 'réponse du prof');
}

test('Suite de Leçon libre (#262) : avec une suite prévue, « Continuer : <suite> », les pistes du prof et « J’ai fini pour aujourd’hui »', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await finirLecon(lecons.avec);
  const vus = await boutons();
  // La suite prévue en tête, la piste du prof ensuite, « J'ai fini pour aujourd'hui » en dernier, sans « Je ne sais pas ».
  assert.deepEqual(vus, ['Continuer : Deviner où part le ballon', 'Les gardiens célèbres', "J'ai fini pour aujourd'hui"]);
  // La Leçon reste ouverte : pas Terminée, toujours dans Mes leçons.
  const lecon = await (await fetch(`${hote}api/eleves/${lecons.avec.slug}/lecons/${lecons.avec.id}`)).json();
  assert.ok(!lecon.terminee && !lecon.archivee);
});

test('Suite de Leçon libre (#262) : sans suite prévue, pas de bouton « Continuer : », les pistes du prof', { skip: raison, timeout: 60_000 }, async () => {
  await finirLecon(lecons.sans);
  const vus = await boutons();
  assert.ok(!vus.some((b) => b.startsWith('Continuer :')), vus.join(' | '));
  assert.deepEqual(vus, ['Les gardiens célèbres', "J'ai fini pour aujourd'hui"]);
});
