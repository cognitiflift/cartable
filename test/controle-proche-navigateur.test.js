// Contrôle proche sur l'accueil (#261) : bandeau de J-3 à J, le plus proche d'abord, absent à J-4 et après la date,
// félicitation sans Question due, clic vers les Révisions du jour. Vrai Chromium sans interface piloté par CDP (même
// harnais que test/archivage-navigateur.test.js), dates relatives à aujourd'hui. Ignoré avec un message sans Chromium.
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
const raison = CHROMIUM ? false : 'Chromium absent : test du contrôle proche en navigateur ignoré';
if (raison) console.log(`# ${raison}`);

let dossier, serveur, chrome, base, cdp, slug;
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
  const erreursPage = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && attentes.has(m.id)) { const { resolve, reject } = attentes.get(m.id); attentes.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') erreursPage.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  };
  const envoyer = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; attentes.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluer = async (expression) => {
    const { result, exceptionDetails } = await envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await envoyer('Runtime.enable');
  await envoyer('Page.enable');
  return { envoyer, evaluer, erreursPage, fermer: () => ws.close() };
}

// Jour local à n jours d'aujourd'hui (AAAA-MM-JJ).
const jourDans = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Une Question de QCM ratée il y a 3 jours : due aujourd'hui.
const banqueDue = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`0001-page.html#q${i}`, {
  id: `q${i}`, page: '0001-page.html',
  contenu: { enonce: `Question ${i} ?`, reponses: ['Juste', 'Faux'], bonne: 0, explication: 'Parce que.', objectifs: [] },
  journal: [{ date: new Date(Date.now() - 3 * 86_400_000).toISOString(), juste: false, origine: 'quiz' }],
}]));

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-ctrl-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Ctrl-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  const lecons = [
    ['Volcans', 3, 2], ['Fractions', 1, 3], ['Verbes', 2, 0], ['Loin', 4, 1], ['Passé', -1, 1],
  ];
  for (const [titre, jours, dues] of lecons) {
    const l = await store.creerLecon(slug, { sujet: titre, mode: 'revision', dateControle: jourDans(jours) });
    const dir = path.join(eleves, slug, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre, categorie: 'Sciences', objectifs: [] }));
    if (dues) await fs.writeFile(path.join(dir, 'questions.json'), JSON.stringify(banqueDue(dues)));
  }
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CLAUDE_BIN: path.join(dossier, 'pas-de-claude'), CARTABLE_PREPARATION: '0' },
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

test('Accueil : contrôles de J-3 à J en tête, le plus proche d’abord, félicitation sans question due, clic vers les Révisions', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.encarts-controles') && !!document.querySelector('.lecon')`), 'accueil avec les contrôles');

  assert.equal(await cdp.evaluer(`document.querySelectorAll('.encart-controle').length`), 1, 'une seule carte');
  assert.equal(await cdp.evaluer(`document.querySelector('.encart-controle strong').textContent`), '📅 Contrôle de Fractions demain : 3 questions à revoir', 'le plus proche en titre');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.encart-suivant')].map((s) => s.textContent)`), [
    'Ensuite : Contrôle de Verbes dans 2 jours, tout est revu ✓',
    'Ensuite : Contrôle de Volcans dans 3 jours : 2 questions à revoir',
  ], 'ni J-4 ni contrôle passé ; dans l’ordre');
  assert.equal(await cdp.evaluer(`document.querySelector('.encarts-controles').previousElementSibling === null`), true, 'en tête de l’accueil');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');

  await cdp.evaluer(`document.querySelector('a.encart-controle').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/revisions' && !!document.querySelector('.revisions')`), 'Révisions du jour ouvertes');
  assert.deepEqual(cdp.erreursPage, []);
});
