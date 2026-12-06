// Fin de Leçon libre (#262) dans un vrai Chromium sans interface piloté par CDP : tous les Objectifs atteints, l'Étape
// suivante montre « Continuer : <ensuite> » et « J'ai fini pour aujourd'hui » si le prof a prévu une suite, rien sinon.
// Faux `claude` qui répond sans ligne CHOIX. Ignoré si Chromium est absent ; dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const RACINE = path.join(import.meta.dirname, '..');
const dansLePath = (nom) => (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, nom)).find((f) => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } });
const CHROMIUM = ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome'].map(dansLePath).find(Boolean);
const raison = CHROMIUM ? false : 'Chromium absent : test de la suite de Leçon libre ignoré';
if (raison) console.log(`# ${raison}`);

let dossier, serveur, chrome, base, cdp;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const portLibre = () => new Promise((resolve, reject) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on('error', reject);
});
async function jusqua(fn, message, delai = 10_000) {
  const fin = Date.now() + delai;
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch { /* pas encore */ }
    if (Date.now() > fin) throw new Error(`Délai dépassé : ${message}`);
    await attendre(50);
  }
}

async function ouvrirPage(portDebug) {
  const cibles = await (await fetch(`http://127.0.0.1:${portDebug}/json/list`)).json();
  const ws = new WebSocket(cibles.find((c) => c.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('CDP injoignable')); });
  let id = 0;
  const attentes = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && attentes.has(m.id)) { const { resolve, reject } = attentes.get(m.id); attentes.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
  };
  const envoyer = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; attentes.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluer = async (expression) => {
    const { result, exceptionDetails } = await envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await envoyer('Runtime.enable');
  await envoyer('Page.enable');
  return { envoyer, evaluer, fermer: () => ws.close() };
}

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
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, CARTABLE_PREPARATION: '0' },
  });
  await jusqua(async () => (await fetch(`${base}api/eleves`)).ok, 'serveur démarré');
  chrome = spawn(CHROMIUM, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-extensions', '--mute-audio',
    `--user-data-dir=${path.join(dossier, 'profil-chrome')}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  const portDebug = Number((await jusqua(() => fs.readFile(path.join(dossier, 'profil-chrome', 'DevToolsActivePort'), 'utf8'), 'Chromium démarré', 45_000)).split('\n')[0]);
  cdp = await ouvrirPage(portDebug);
});

after(async () => {
  cdp?.fermer();
  for (const p of [chrome, serveur]) {
    if (p && p.exitCode === null) {
      const fini = new Promise((r) => p.once('exit', r));
      p.kill('SIGTERM');
      await Promise.race([fini, attendre(3000)]);
      if (p.exitCode === null) { p.kill('SIGKILL'); await fini; }
    }
  }
  if (dossier) await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); // Chromium écrit encore son profil juste après sa fin
});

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
  const envoyer = (route) => fetch(`${base}api/eleves/${slug}/lecons/${id}/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  assert.equal((await envoyer('scores')).status, 201);
  assert.equal((await envoyer('retours')).status, 200);
  await ouvrir(slug, `#/lecon/${id}`);
  await jusqua(() => cliquer('➡️ Étape suivante'), 'Étape suivante proposée');
  // Tour du prof fini : son dernier message n'est plus le Retour de quiz, et l'écran n'attend plus.
  await jusqua(async () => {
    const { messages } = await (await fetch(`${base}api/eleves/${slug}/lecons/${id}`)).json();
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
  const lecon = await (await fetch(`${base}api/eleves/${lecons.avec.slug}/lecons/${lecons.avec.id}`)).json();
  assert.ok(!lecon.terminee && !lecon.archivee);
});

test('Suite de Leçon libre (#262) : sans suite prévue, pas de bouton « Continuer : », les pistes du prof', { skip: raison, timeout: 60_000 }, async () => {
  await finirLecon(lecons.sans);
  const vus = await boutons();
  assert.ok(!vus.some((b) => b.startsWith('Continuer :')), vus.join(' | '));
  assert.deepEqual(vus, ['Les gardiens célèbres', "J'ai fini pour aujourd'hui"]);
});
