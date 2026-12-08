// Aide des tests navigateur : un vrai serveur + un vrai Chrome/Chromium sans interface, piloté par le protocole de
// débogage (CDP), sans dépendance. L'appli est servie sur http://cartable.test:<port>/ (Chrome résout cartable.test
// vers 127.0.0.1) : page HORS contexte sécurisé, comme sur le NAS en HTTP.
//
// Exports :
//   trouverNavigateur({ env, plateforme, executable }) -> chemin | undefined. Ordre : env.CARTABLE_CHROME (s'il est exécutable), noms dans
//     le PATH (chromium, chromium-browser, google-chrome-stable, google-chrome), puis sur darwin les .app de /Applications.
//     `executable(chemin)` : « fichier exécutable ? » (par défaut : le vrai système de fichiers).
//   raison({ env, plateforme, executable }) -> false si un navigateur existe ; sinon, en CI (CI défini) lève une
//     erreur qui dit quoi installer, hors CI renvoie le message à passer en `{ skip: raison() }`.
//   ouvrirEnvironnement({ dossier, env = {} }) -> { base, hote, pids, cdp, jusqua, attendre, fermer }
//     `dossier` : dossier temporaire du test, déjà préparé, avec `dossier/eleves` ; il est supprimé par `fermer()`.
//     `env` s'ajoute à l'environnement du serveur (défauts : HOST 127.0.0.1, ELEVES_DIR dossier/eleves,
//     CLAUDE_BIN dossier/pas-de-claude, CARTABLE_PREPARATION 0). `base` finit par « / ».
//     `base` : adresse à charger DANS Chrome. `hote` : http://127.0.0.1:<port>/, l'adresse à utiliser côté Node
//     (`fetch`), car Node ne résout pas cartable.test. `pids` : { chrome, serveur }, pour vérifier l'arrêt.
//     `cdp` : { envoyer(méthode, params), evaluer(js) (attend les promesses, rend la valeur), erreursPage (tableau des
//     exceptions non rattrapées de la page), fermer() }.
//     `fermer()` : ferme le CDP, arrête Chrome puis le serveur (SIGTERM, 3 s, SIGKILL), supprime `dossier`.
//   jusqua(fn, message, delai = 10_000) : attend qu'`fn` renvoie une valeur vraie ; attendre(ms).
import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

export const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

export async function jusqua(fn, message, delai = 10_000) {
  const fin = Date.now() + delai;
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch { /* pas encore */ }
    if (Date.now() > fin) throw new Error(`Délai dépassé : ${message}`);
    await attendre(50);
  }
}

const fichierExecutable = (f) => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } };
const NOMS = ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome'];
const APPLICATIONS_MAC = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'];

export function trouverNavigateur({ env = process.env, plateforme = process.platform, executable = fichierExecutable } = {}) {
  if (env.CARTABLE_CHROME && executable(env.CARTABLE_CHROME)) return env.CARTABLE_CHROME;
  const dossiers = (env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const nom of NOMS) {
    const trouve = dossiers.map((d) => path.join(d, nom)).find(executable);
    if (trouve) return trouve;
  }
  if (plateforme === 'darwin') return APPLICATIONS_MAC.find(executable);
  return undefined;
}

export function raison(options = {}) {
  if (trouverNavigateur(options)) return false;
  const env = options.env ?? process.env;
  const cherche = `${env.CARTABLE_CHROME ? `CARTABLE_CHROME=${env.CARTABLE_CHROME} (pas un fichier exécutable), ` : ''}chromium, chromium-browser, google-chrome-stable, google-chrome dans le PATH${(options.plateforme ?? process.platform) === 'darwin' ? ', Google Chrome ou Chromium dans /Applications' : ''}`;
  if (env.CI !== undefined) throw new Error(`Aucun navigateur pour les tests navigateur en CI (cherché : ${cherche}). Installer Chrome ou Chromium, ou indiquer son chemin dans CARTABLE_CHROME.`);
  const message = `Chrome ou Chromium absent (cherché : ${cherche}) : tests navigateur ignorés ; CARTABLE_CHROME peut indiquer un chemin`;
  console.log(`# ${message}`);
  return message;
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

// Un test tué ne passe pas dans `fermer()` : les navigateurs lancés s'arrêtent avec le runner (comme les serveurs).
const navigateurs = new Set();
const arreterTout = () => { for (const p of navigateurs) p.kill('SIGKILL'); };
process.on('exit', arreterTout);
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { arreterTout(); process.exit(1); });

async function arreter(p) {
  if (!p || p.exitCode !== null) return;
  const fini = new Promise((r) => p.once('exit', r));
  p.kill('SIGTERM');
  await Promise.race([fini, attendre(3000)]);
  if (p.exitCode === null) { p.kill('SIGKILL'); await fini; }
}

export async function ouvrirEnvironnement({ dossier, env = {} }) {
  let serveur, chrome, cdp;
  const fermer = async () => {
    cdp?.fermer();
    await arreter(chrome);
    await arreter(serveur?.processus);
    await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  try {
    serveur = await lancerServeur({ env: { HOST: '127.0.0.1', ELEVES_DIR: path.join(dossier, 'eleves'), CLAUDE_BIN: path.join(dossier, 'pas-de-claude'), CARTABLE_PREPARATION: '0', ...env } });
    const profil = path.join(dossier, 'profil-chrome');
    chrome = spawn(trouverNavigateur(), ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-extensions', '--mute-audio',
      '--host-resolver-rules=MAP cartable.test 127.0.0.1', `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
    navigateurs.add(chrome);
    chrome.once('exit', () => navigateurs.delete(chrome));
    const portDebug = Number((await jusqua(() => fs.readFile(path.join(profil, 'DevToolsActivePort'), 'utf8'), 'navigateur démarré', 45_000)).split('\n')[0]);
    cdp = await ouvrirPage(portDebug);
    return { base: `http://cartable.test:${serveur.port}/`, hote: `http://127.0.0.1:${serveur.port}/`, pids: { chrome: chrome.pid, serveur: serveur.processus.pid }, cdp, jusqua, attendre, fermer };
  } catch (e) {
    await fermer();
    throw e;
  }
}
