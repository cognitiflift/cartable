// Bulletin de la Vue parent (#244) : dépôt d'une photo, relevé par un faux claude, relecture corrigée puis enregistrement,
// dans un vrai Chromium sans interface piloté par CDP (WebSocket natif de Node). Ignoré avec un message si Chromium est
// absent. Serveur sur un port libre, Élèves dans un dossier temporaire ; tout est arrêté et supprimé en fin de test.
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
const raison = CHROMIUM ? false : 'Chromium absent : test du bulletin en navigateur ignoré';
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

// Faux claude : écrit un relevé de S1 en appréciations (FHGES « Non acquis », Sciences « Non évalué »).
const FAUX = `#!/bin/sh
cat > releve.json <<'FIN'
{"echelle":"A = Acquis, NA = Non acquis, NE = Non évalué","matieres":[
  {"intitule":"FHGES","categorie":"FHGES","resultat":{"forme":"appreciation","valeur":"Non acquis"},"competences":[{"intitule":"Lire une carte","appreciation":"Non acquis"}],"remarques":""},
  {"intitule":"Sciences","categorie":"Sciences","resultat":{"forme":"appreciation","valeur":"Non évalué"},"competences":[],"remarques":""}
]}
FIN
echo '{"result":"ok","session_id":"s","is_error":false,"total_cost_usd":0.1}'
`;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  slug = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Bulletin', age: 12, niveau: 'Secondaire 1' })).slug;
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, FAUX, { mode: 0o755 });
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CLAUDE_BIN: faux, CARTABLE_PREPARATION: '0' },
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

test('Vue parent : déposer un bulletin, relire et corriger le relevé, l’enregistrer', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('#bulletin-fichiers')`), 'dépôt du bulletin affiché');

  // Un fichier choisi par programme (DataTransfer), puis « Lire le bulletin ».
  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File(['photo'], 'bulletin.jpg', { type: 'image/jpeg' }));
    document.querySelector('#bulletin-fichiers').files = t.files;
    [...document.querySelectorAll('.bulletin-depot button')].find((b) => b.textContent === 'Lire le bulletin').click(); return true; })()`);
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.matiere-releve').length === 2`), 'relevé à relire affiché', 15_000);
  const coches = await cdp.evaluer(`[...document.querySelectorAll('.bulletin-relecture .cases-matieres input:checked')].map((i) => i.parentElement.textContent.trim())`);
  assert.deepEqual(coches, ['FHGES'], '« Non évalué » n’est pas proposé');

  // Correction : une remarque ajoutée aux Sciences, puis enregistrement.
  await cdp.evaluer(`(() => { const t = document.querySelectorAll('.matiere-releve')[1].querySelectorAll('textarea')[1]; t.value = 'Absent au contrôle.'; t.dispatchEvent(new Event('input')); return true; })()`);
  await cdp.evaluer(`[...document.querySelectorAll('.bulletin-relecture button')].find((b) => b.textContent === 'Enregistrer le bulletin').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.bulletins-precedents details')`), 'bulletin enregistré');
  assert.match(await cdp.evaluer(`document.querySelector('.bulletins-precedents').textContent`), /Absent au contrôle\./);
  const soutenues = await cdp.evaluer(`[...document.querySelectorAll('.matieres-soutenir input:checked')].map((i) => i.parentElement.textContent.trim())`);
  assert.deepEqual(soutenues, ['FHGES']);
  const enregistre = await (await fetch(`${base}api/eleves/${slug}/parent/bulletins`)).json();
  assert.deepEqual(enregistre.matieresASoutenir, ['FHGES']);
  assert.equal(enregistre.bulletins.length, 1);
});

test('Vue parent : Prérequis acquis décochés par défaut, cochés puis toujours cochés après rechargement (#279)', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.prerequis-acquis input')`), 'case Prérequis acquis affichée');
  assert.equal(await cdp.evaluer(`document.querySelector('.prerequis-acquis input').checked`), false);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');
  await cdp.evaluer(`document.querySelector('.prerequis-acquis input').click(); true`);
  await jusqua(async () => (await (await fetch(`${base}api/eleves/${slug}`)).json()).prerequisAcquis === true, 'Prérequis acquis enregistrés');
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelector('.prerequis-acquis input')?.checked === true`), 'toujours cochés après rechargement');
});
