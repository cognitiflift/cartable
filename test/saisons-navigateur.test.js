// Saisons de carte (spec #302, ticket #306) : jouées dans un vrai Chromium sans interface (même harnais que
// test/carte-grande-navigateur.test.js). Ignoré avec un message si Chromium est absent. Un Élève avec quatre cartes de ligne :
// Saison 1 seule, Saison 2 avec ajout (et une Saison 3 à découvrir), Saison 2 sans ajout (particules), Saisons 2 à 4 vues.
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
const raison = CHROMIUM ? false : 'Chromium absent (chromium, chromium-browser, google-chrome) : test des Saisons de carte ignoré';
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
  const profil = await createStore(eleves).creerEleve({ pseudo: 'Cdp-Saisons', age: 11, niveau: 'Primaire 6' });
  slug = profil.slug;
  const ligne = (lecon, titre, saisons, ajout = null) => ({ lecon, titre, categorie: 'sciences', objectifs: 4, jourAcquisition: '2026-01-10', etat: 'prete', essais: 1,
    calques: [svg(`${lecon}-1`), svg(`${lecon}-2`), svg(`${lecon}-3`)], ajout, prete: '2026-01-10T10:00:00.000Z', retourne: '2026-01-11T10:00:00.000Z', ...(saisons && { saisons }) });
  const vue = (saison, jour) => ({ saison, jour, vue: '2026-12-01T10:00:00.000Z' });
  const cartes = { version: 1, livraison: '2026-01-01T10:00:00.000Z', son: false, ecartees: [], paliers: {},
    cartes: {
      '0001-volcans': ligne('0001-volcans', 'Les volcans', [vue(2, '2026-02-09'), { saison: 3, jour: '2026-04-10', vue: null }], svg('ajout-volcans')),
      '0002-dunes': ligne('0002-dunes', 'Les dunes', [vue(2, '2026-02-09'), vue(3, '2026-04-10'), vue(4, '2027-01-10')], svg('ajout-dunes')),
      '0003-forets': ligne('0003-forets', 'Les forêts', [vue(2, '2026-02-09')]),
      '0004-glaciers': ligne('0004-glaciers', 'Les glaciers', null),
    } };
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(cartes));
  await fs.writeFile(path.join(eleves, slug, 'badges.json'), JSON.stringify({ version: 1, badges: {} }));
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
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && location.hash === '#/badges' && document.getElementById('app')?.ariaBusy === 'false' && document.querySelectorAll('ul[aria-label="Mon réseau"] .carte-ligne-carte').length === 4`), 'Mes badges au repos');
}


const evaluer = (js) => cdp.evaluer(js);
const existe = (sel) => evaluer(`!!document.querySelector(${JSON.stringify(sel)})`);
const carte = (id) => `ul[aria-label="Mon réseau"] li[data-cle="ligne/${id}"] .carte-ligne-carte`;
const GRANDE = 'dialog.carte-grande[open] .carte-ligne-carte';
const focusEt = (sel) => evaluer(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.click(); return true; })()`);
const echap = async () => {
  for (const type of ['keyDown', 'keyUp']) await cdp.envoyer('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
};
// Les couches de Saison d'une carte : ce qui est dans le document, la couleur du cadre, le nombre de crans dorés.
const couches = (sel) => evaluer(`(() => { const c = document.querySelector(${JSON.stringify(sel)});
  const a = (s) => !!c.querySelector(s);
  return { ajout: c.querySelector('.cl-ajout rect')?.id ?? null, particules: a('.cl-poussiere'), grave: a('.cl-grave'), lisere: a('.cl-lisere'), astre: a('.cl-astre'),
    crans: c.querySelectorAll('.cl-saisons em').length, nouveau: a('.nouveau'), cadre: getComputedStyle(c.querySelector('.cl-bord')).boxShadow, libelle: c.getAttribute('aria-label'),
    pousse: [...c.querySelectorAll('.pousse')].map((e) => e.className.replace(' pousse', '')) }; })()`);
const carteDuFichier = async (id) => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'cartes.json'), 'utf8')).cartes[id];

test('Saisons : chaque Saison vue ajoute ses couches, le cadre garde la couleur de la Catégorie, les crans dorés disent le nombre', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  const [glaciers, forets, volcans, dunes] = await Promise.all(['0004-glaciers', '0003-forets', '0001-volcans', '0002-dunes'].map((id) => couches(carte(id))));
  assert.deepEqual([glaciers.ajout, glaciers.particules, glaciers.grave, glaciers.lisere, glaciers.astre, glaciers.crans], [null, false, false, false, false, 0], 'Saison 1 : la carte telle quelle');
  assert.deepEqual([forets.ajout, forets.particules, forets.grave, forets.crans], [null, true, false, 1], 'Saison 2 sans ajout : des particules de lumière');
  assert.deepEqual([volcans.ajout, volcans.particules, volcans.grave, volcans.crans], ['ajout-volcans', false, false, 1], 'Saison 2 avec ajout ; la Saison 3 à découvrir n\'est pas encore montrée');
  assert.deepEqual([dunes.ajout, dunes.grave, dunes.lisere, dunes.astre, dunes.crans], ['ajout-dunes', true, true, true, 3], 'Saisons 2 à 4');
  for (const c of [forets, volcans, dunes]) assert.equal(c.cadre, glaciers.cadre, 'le cadre garde la couleur de la Catégorie');
  assert.equal(await evaluer(`document.querySelector(${JSON.stringify(carte('0002-dunes'))}).querySelector('.cl-grave').style.getPropertyValue('--motif').startsWith('url(')`), true);
  assert.deepEqual(cdp.erreursPage, []);
});

test('Saisons : la Saison à découvrir porte « Nouveau », sans date ni décompte pour l\'Élève', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  const nouveaux = await evaluer(`[...document.querySelectorAll('ul[aria-label="Mon réseau"] .nouveau')].map((n) => n.closest('li').dataset.cle)`);
  assert.deepEqual(nouveaux, ['ligne/0001-volcans']);
  const volcans = await couches(carte('0001-volcans'));
  assert.match(volcans.libelle, /Nouveau : une Saison à découvrir/);
  const textes = await evaluer(`[...document.querySelectorAll('.carte-ligne-carte')].map((c) => c.getAttribute('aria-label') + ' ' + c.textContent).join(' ')`);
  assert.doesNotMatch(textes, /2026-\d\d-\d\d|\d+ jours|prochaine Saison/);
  assert.deepEqual(cdp.erreursPage, []);
});

test('Saisons : toucher la Saison à découvrir ouvre la mini-cérémonie, les ajouts poussent, la vue est enregistrée une seule fois', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges();
  assert.equal((await carteDuFichier('0001-volcans')).saisons[1].vue, null);
  await focusEt(carte('0001-volcans'));
  await jusqua(() => existe(GRANDE), 'cérémonie ouverte');
  const dans = await couches(GRANDE);
  assert.deepEqual(dans.pousse, ['cl-grave'], 'la Saison 3 pousse sous les yeux de l\'Élève, la 2 est déjà là');
  assert.equal(dans.crans, 2);
  assert.equal(dans.nouveau, false, 'pas de « Nouveau » dans la cérémonie');
  assert.equal(await evaluer(`getComputedStyle(document.querySelector(${JSON.stringify(`${GRANDE} .cl-grave`)})).animationName`), 'sa-apparait');
  const vue = await jusqua(async () => (await carteDuFichier('0001-volcans')).saisons[1].vue, 'vue enregistrée');
  await echap();
  await jusqua(async () => !(await existe('dialog[open]')), 'cérémonie fermée');
  await jusqua(async () => !(await existe(`${carte('0001-volcans')} .nouveau`)), '« Nouveau » disparu de la carte');
  const apres = await couches(carte('0001-volcans'));
  assert.deepEqual([apres.grave, apres.crans], [true, 2], 'la carte montre maintenant la Saison 3');
  // Toucher encore ouvre la carte en grand comme d'habitude : rien ne pousse, la vue ne bouge pas.
  await focusEt(carte('0001-volcans'));
  await jusqua(() => existe(GRANDE), 'carte en grand ouverte');
  assert.deepEqual((await couches(GRANDE)).pousse, []);
  assert.equal((await carteDuFichier('0001-volcans')).saisons[1].vue, vue, 'la vue n\'est enregistrée qu\'une fois');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Saisons sous mouvement réduit : la carte apparaît d\'emblée avec ses ajouts, sans animation', { skip: raison, timeout: 30_000 }, async () => {
  await ouvrirBadges({ mouvementReduit: true });
  await focusEt(carte('0001-volcans'));
  await jusqua(() => existe(GRANDE), 'cérémonie ouverte');
  assert.equal(await existe(`${GRANDE} .cl-grave`), true);
  for (const sel of ['.cl-grave', '.cl-ajout svg']) assert.equal(await evaluer(`getComputedStyle(document.querySelector(${JSON.stringify(`${GRANDE} ${sel}`)})).animationName`), 'none', `${sel} sans animation`);
  assert.deepEqual(cdp.erreursPage, []);
});
