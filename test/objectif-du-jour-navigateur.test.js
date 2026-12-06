// Annonce de l'Objectif du jour (#243) dans un vrai Chromium sans interface piloté par CDP : seulement en fin de Révision
// du jour ou au Retour de quiz d'une Page de leçon ; rien n'est bloqué. Ignoré si Chromium est absent ; dossier temporaire.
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
const raison = CHROMIUM ? false : 'Chromium absent : test de l’annonce de l’Objectif du jour ignoré';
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
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CARTABLE_PREPARATION: '0' },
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
  const envoyer = (route) => fetch(`${base}api/eleves/${slugPage}/lecons/${leconPage}/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  assert.equal((await envoyer('scores')).status, 201);
  assert.equal((await envoyer('retours')).status, 200);
  await ouvrir(slugPage, `#/lecon/${leconPage}`);
  await jusqua(annonceVisible, 'annonce dans le Retour de quiz');
  assert.ok(await cdp.evaluer(`[...document.querySelectorAll('button')].some((b) => !b.disabled && !b.closest('[hidden]') && /Étape suivante|Revoir|Défi/.test(b.textContent))`), 'un Rebond reste proposé');
});
