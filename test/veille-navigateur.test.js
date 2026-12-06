// Alertes de veille dans la Vue parent (#250) : Matière à surveiller, Ignorer, Passer en Matière à soutenir, dans un vrai Chromium sans interface piloté par CDP.
// Ignoré avec un message si Chromium est absent. Élèves dans un dossier temporaire, supprimé en fin de test.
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
const raison = CHROMIUM ? false : 'Chromium absent : test des alertes de veille en navigateur ignoré';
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

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Cdp-Veille', age: 12, niveau: 'Secondaire 1' })).slug;
  // Sciences et FHGES, non soutenues : 1/6 la veille, sous le seuil de 60 %.
  const hier = Date.now() - 86_400_000;
  const questions = [true, false, false, false, false, false].map((juste, i) => ({ id: `q${i}`, enonce: `Q${i}`, choisie: 'a', bonne: juste ? 'a' : 'b', juste }));
  for (const [categorie, notion] of [['Sciences', 'Les états de la matière'], ['FHGES', 'Les cartes']]) {
    const id = (await store.creerLecon(slug, { sujet: notion, mode: 'libre', point: { categorie, notion } })).id;
    await store.enregistrerScore(slug, id, { page: 'p.html', questions }, { maintenant: hier });
  }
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

test('Vue parent : alertes de veille, Ignorer et Passer en Matière à soutenir', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.alerte-veille').length === 2`), 'alertes affichées');
  const textes = await cdp.evaluer(`[...document.querySelectorAll('.alerte-veille')].map((a) => a.textContent)`);
  assert.ok(textes.some((t) => /Matière à surveiller : Sciences/.test(t) && /Sciences : 1\/6 sur 3 semaines, surtout « /.test(t)));
  assert.ok(textes.some((t) => /Matière à surveiller : FHGES/.test(t)));

  // Ignorer Sciences : l'alerte disparaît, rien n'a basculé.
  const cliquer = (titre, bouton) => cdp.evaluer(`(() => { const a = [...document.querySelectorAll('.alerte-veille')].find((x) => x.querySelector('h5').textContent.includes(${JSON.stringify(titre)}));
    [...a.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(bouton)}).click(); return true; })()`);
  await cliquer('Sciences', 'Ignorer');
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.alerte-veille').length === 1`), 'Sciences ignorée');

  // Passer FHGES en Matière à soutenir : elle devient un Chapitre en difficulté, avec un lien vers la Leçon.
  await cliquer('FHGES', 'Passer en Matière à soutenir');
  await jusqua(() => cdp.evaluer(`document.querySelector('.alerte-veille h5')?.textContent === 'Chapitre en difficulté en FHGES'`), 'chapitre en difficulté');
  assert.equal(await cdp.evaluer(`!!document.querySelector('.alerte-veille a.lien-lecon[href^="#/apercu/"]')`), true);
  const soutenir = await (await fetch(`${base}api/eleves/${slug}/parent/bulletins`)).json();
  assert.deepEqual(soutenir.matieresASoutenir, ['FHGES']);
});
