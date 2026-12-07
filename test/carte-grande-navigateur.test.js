// Cartes en diorama et ouvertes en grand (spec #302, ticket #304) : jouées dans un vrai Chromium sans interface, piloté par
// le protocole de débogage (CDP), sans dépendance (même harnais que test/ceremonie-navigateur.test.js). Ignoré avec un
// message si Chromium est absent. Un Élève avec deux cartes de ligne (5 calques, ancienne à 3 calques) et un Badge.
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
const raison = CHROMIUM ? false : 'Chromium absent (chromium, chromium-browser, google-chrome) : test des cartes en grand ignoré';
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

// Un calque reconnaissable : un rectangle à l'identifiant donné.
const svg = (idCalque) => `<svg viewBox="0 0 200 280"><rect id="${idCalque}" width="200" height="280" fill="var(--nuit)"/></svg>`;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const profil = await createStore(eleves).creerEleve({ pseudo: 'Cdp-Grande', age: 11, niveau: 'Primaire 6' });
  slug = profil.slug;
  const ligne = (lecon, titre, calques) => ({ lecon, titre, categorie: 'sciences', objectifs: 3, jourAcquisition: '2026-11-02', etat: 'prete', essais: 1, calques, prete: '2026-11-02T10:00:00.000Z', retourne: '2026-11-03T10:00:00.000Z' });
  const cartes = { version: 1, livraison: '2026-10-01T10:00:00.000Z', son: false, ecartees: [], paliers: { 'memoire/bronze': { retourne: '2026-10-02T10:00:00.000Z' } },
    cartes: {
      '0002-dunes': ligne('0002-dunes', 'Les dunes', { l1: svg('a1'), l2: svg('a2'), heros: svg('a3') }), // fichier ancien : trois calques
      '0001-volcans': ligne('0001-volcans', 'Les volcans', [svg('c1'), svg('c2'), svg('c3'), svg('c4'), svg('c5')]),
    } };
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(cartes));
  await fs.writeFile(path.join(eleves, slug, 'badges.json'), JSON.stringify({ version: 1, badges: { memoire: { bronze: { jour: '2026-10-02', ajoute: '2026-10-02T10:00:00.000Z' } } } }));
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
  if (dossier) await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

// Ouvre Mes badges (Mon réseau et les Badges), mouvement réduit ou non ; `avant` : script posé avant le chargement de la page.
let scriptAvant;
async function ouvrirBadges({ mouvementReduit = false, avant = '' } = {}) {
  if (scriptAvant) await cdp.envoyer('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptAvant });
  scriptAvant = avant ? (await cdp.envoyer('Page.addScriptToEvaluateOnNewDocument', { source: avant })).identifier : null;
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: mouvementReduit ? 'reduce' : 'no-preference' }] });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?badges=${Date.now()}#/badges` });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && location.hash === '#/badges' && document.getElementById('app')?.ariaBusy === 'false' && document.querySelectorAll('ul[aria-label="Mon réseau"] .carte-ligne-carte').length === 2 && !!document.querySelector('.cartes-badges .carte-badge-carte')`), 'Mes badges au repos');
}

const evaluer = (js) => cdp.evaluer(js);
const existe = (sel) => evaluer(`!!document.querySelector(${JSON.stringify(sel)})`);
const VOLCANS = 'ul[aria-label="Mon réseau"] li[data-cle="ligne/0001-volcans"] .carte-ligne-carte';
const DUNES = 'ul[aria-label="Mon réseau"] li[data-cle="ligne/0002-dunes"] .carte-ligne-carte';
const BADGE = '.cartes-badges .carte-badge-carte';
const GRANDE = 'dialog.carte-grande[open] .carte-ligne-carte';

// Les identifiants des rectangles dans l'ordre du document, ceux du fond puis celui du héros ; la profondeur (translateZ) de chaque couche.
const empilement = (sel) => evaluer(`(() => { const c = document.querySelector(${JSON.stringify(sel)});
  const z = (e) => { const m = getComputedStyle(e).transform; return m === 'none' ? 0 : Number(m.match(/matrix3d\\((.*)\\)/)?.[1].split(',')[14] ?? 0); };
  return { fond: [...c.querySelectorAll('.cl-cadre .cl-calque rect')].map((r) => r.id), heros: c.querySelector('.cl-heros rect')?.id,
    zHeros: z(c.querySelector('.cl-heros')), zTexte: z(c.querySelector('.cl-texte')) }; })()`);
const focusEt = (sel) => evaluer(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.click(); return true; })()`);
const echap = async () => {
  for (const type of ['keyDown', 'keyUp']) await cdp.envoyer('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
};
const px = (sel) => evaluer(`Number(document.querySelector(${JSON.stringify(sel)}).style.getPropertyValue('--px') || 0)`);

test('Diorama : une carte à 5 calques et une carte ancienne à 3 se dessinent, calques dans l\'ordre, titre et pastille devant le héros', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  const cinq = await empilement(VOLCANS), trois = await empilement(DUNES);
  assert.deepEqual(cinq.fond, ['c1', 'c2', 'c3', 'c4']);
  assert.equal(cinq.heros, 'c5');
  assert.deepEqual(trois.fond, ['a1', 'a2']);
  assert.equal(trois.heros, 'a3');
  for (const c of [cinq, trois]) { assert.ok(c.zHeros > 0, 'le héros sort du plan de la carte'); assert.ok(c.zTexte > c.zHeros, 'le titre et la pastille restent devant le héros'); }
  const badge = await empilement(BADGE);
  assert.equal(await evaluer(`document.querySelectorAll(${JSON.stringify(`${BADGE} .cl-cadre .cl-calque`)}).length`), 2, 'le dessin du code d\'un Badge reste à trois calques');
  assert.ok(badge.zTexte > badge.zHeros, 'même diorama pour les Badges');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Ouvrir en grand : toucher une petite carte ouvre le dialogue ; Retourner la retourne ; Échap ferme et rend le focus', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  assert.equal(await existe('dialog[open]'), false);
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert');
  assert.equal(await evaluer(`document.querySelector(${JSON.stringify(VOLCANS)}).classList.contains('retournee')`), false, 'toucher n\'a pas retourné la petite carte');
  assert.equal(await evaluer(`document.querySelectorAll(${JSON.stringify(`${GRANDE} .cl-cadre .cl-calque`)}).length`), 4, 'la carte en grand a ses cinq calques');
  assert.deepEqual(await evaluer(`[...document.querySelectorAll('dialog.carte-grande[open] button')].map((b) => b.textContent)`), ['Retourner', 'Fermer']);
  assert.equal(await evaluer(`document.querySelector('dialog.carte-grande[open]').getAttribute('aria-label')`), 'Carte en grand : Les volcans');
  assert.equal(await evaluer(`document.querySelector(${JSON.stringify(GRANDE)}).classList.contains('retournee')`), false);
  await evaluer(`[...document.querySelectorAll('dialog.carte-grande[open] button')].find((b) => b.textContent === 'Retourner').click(); true`);
  assert.equal(await evaluer(`document.querySelector(${JSON.stringify(GRANDE)}).classList.contains('retournee')`), true, 'Retourner');
  await echap();
  await jusqua(async () => !(await existe('dialog[open]')), 'Échap ferme le dialogue');
  assert.equal(await evaluer(`document.activeElement === document.querySelector(${JSON.stringify(VOLCANS)})`), true, 'le focus revient à la petite carte');
  // « Fermer » ferme aussi, une carte de Badge s'ouvre de la même façon.
  await focusEt(BADGE);
  await jusqua(() => existe('dialog.carte-grande[open] .carte-badge-carte'), 'Badge ouvert en grand');
  assert.equal(await evaluer(`document.querySelectorAll('dialog.carte-grande[open] .carte-badge-carte .cl-cadre .cl-calque').length`), 2);
  await evaluer(`[...document.querySelectorAll('dialog.carte-grande[open] button')].find((b) => b.textContent === 'Fermer').click(); true`);
  await jusqua(async () => !(await existe('dialog[open]')), 'Fermer ferme le dialogue');
  assert.equal(await evaluer(`document.activeElement === document.querySelector(${JSON.stringify(BADGE)})`), true, 'le focus revient à la carte de Badge');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Mouvement : les petites cartes ne bougent pas seules, la carte en grand respire au repos puis s\'arrête', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  await attendre(1500);
  assert.equal(await px(VOLCANS), 0, 'une petite carte reste à plat');
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert');
  const vues = new Set();
  for (let i = 0; i < 8; i++) { vues.add(await px(GRANDE)); await attendre(250); }
  assert.ok(vues.size > 3, `la carte en grand respire (${[...vues].join(', ')})`);
  assert.equal(await px(VOLCANS), 0, 'la petite carte derrière ne bouge pas');
  // La respiration est bornée (WCAG 2.2.2) : passé le délai, la carte se pose.
  await jusqua(async () => { const a = await px(GRANDE); await attendre(300); return a === await px(GRANDE); }, 'la respiration s\'arrête d\'elle-même', 12_000);
  assert.deepEqual(cdp.erreursPage, []);
});

test('Mouvement réduit : rien ne bouge seul, la carte en grand reste à plat', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges({ mouvementReduit: true });
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert');
  await attendre(1500);
  assert.equal(await px(GRANDE), 0);
  assert.equal(await evaluer(`new DOMMatrix(getComputedStyle(document.querySelector(${JSON.stringify(`${GRANDE} .cl-incl`)})).transform).isIdentity`), true, 'ni inclinaison');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Gyroscope : hors HTTPS, aucun bouton et aucune erreur, même sans DeviceOrientationEvent ; en HTTPS sur iOS, un bouton si le premier geste n\'a pas suffi', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges({ avant: `Object.defineProperty(window, 'isSecureContext', { get: () => false }); window.DeviceOrientationEvent = class { static requestPermission() { throw new Error('ne doit pas être appelée hors HTTPS'); } };` });
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert');
  assert.equal(await existe('dialog.carte-grande[open] .cg-gyro'), false, 'aucun bouton gyroscope hors HTTPS');
  assert.deepEqual(cdp.erreursPage, []);
  await echap();

  // Hors HTTPS, Chrome ne définit pas DeviceOrientationEvent (le NAS servi par son adresse IP) : la carte s'ouvre quand même.
  await ouvrirBadges({ avant: `Object.defineProperty(window, 'isSecureContext', { get: () => false }); delete window.DeviceOrientationEvent;` });
  assert.equal(await evaluer(`'DeviceOrientationEvent' in window`), false);
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert sans DeviceOrientationEvent');
  assert.equal(await existe('dialog.carte-grande[open] .cg-gyro'), false);
  assert.deepEqual(cdp.erreursPage, []);
  await echap();

  await ouvrirBadges({ avant: `Object.defineProperty(window, 'isSecureContext', { get: () => true }); window.DeviceOrientationEvent = class { static requestPermission() { return Promise.reject(new DOMException('geste requis', 'NotAllowedError')); } };` });
  await focusEt(VOLCANS);
  await jusqua(() => existe(GRANDE), 'dialogue en grand ouvert');
  await jusqua(() => existe('dialog.carte-grande[open] .cg-gyro'), 'bouton gyroscope proposé');
  assert.deepEqual(cdp.erreursPage, []);
});
