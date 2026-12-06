// Vers Acquis : le terminus de la carte ouvre « Pour allumer Acquis », et « Rejouer les questions » (panneau et menu ⋯)
// sert ses Questions prêtes, joués dans un vrai Chromium sans interface piloté par CDP (harnais de l'archivage, #203).
// Ignoré avec un message si Chromium est absent. Serveur sur un port libre, dossier d'Élèves temporaire.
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
const raison = CHROMIUM ? false : 'Chromium absent : test de « Vers Acquis » en navigateur ignoré';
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

const clic = (sel) => cdp.evaluer(`document.querySelector(${JSON.stringify(sel)}).click(); true`);
const existe = (sel) => cdp.evaluer(`!!document.querySelector(${JSON.stringify(sel)})`);
const visible = (sel) => cdp.evaluer(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
const texte = (sel) => cdp.evaluer(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const touche = (key) => cdp.envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: 27 }); // Échap
const titres = () => cdp.evaluer(`[...document.querySelectorAll('.lecon h4')].map((h) => h.textContent)`);

async function ouvrirAccueil(largeur) {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: largeur, height: 800, deviceScaleFactor: 1, mobile: largeur < 600 });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => existe('.lecon'), 'accueil affiché');
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-acquis-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Acquis-Nav', age: 11, niveau: 'Primaire 6' })).slug;
  // Les volcans : un quiz réussi avant-hier couvre ses deux Objectifs ; ses deux Questions sont prêtes aujourd'hui.
  // Les rivières : aucun quiz, rien de prêt.
  for (const sujet of ['Les volcans', 'Les rivières']) {
    const l = await store.creerLecon(slug, { sujet, mode: 'libre' });
    const dir = path.join(eleves, slug, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: sujet, categorie: 'Sciences', objectifs: ['Dire où sort la lave', 'Nommer un volcan'] }));
    if (sujet !== 'Les volcans') continue;
    const questions = [
      { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.', objectifs: [1] },
      { id: 'q2', type: 'qcm', enonce: 'Le Vésuve est-il un volcan ?', reponses: ['Oui', 'Non'], bonne: 0, explication: 'Oui.', objectifs: [2] },
    ];
    await fs.mkdir(path.join(dir, 'lessons'), { recursive: true });
    await fs.writeFile(path.join(dir, 'lessons', '0001-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [1, 2], questions })}</script>`);
    const resultats = questions.map((q) => ({ id: q.id, enonce: q.enonce, choisie: q.reponses[0], bonne: q.reponses[0], juste: true, bonus: false, objectifs: q.objectifs, sur: true }));
    await store.enregistrerScore(slug, l.id, { score: 100, page: '0001-volcans.html', objectifs: [1, 2], questions: resultats }, { maintenant: Date.now() - 2 * 86_400_000 });
  }
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CLAUDE_BIN: path.join(dossier, 'pas-de-claude'), CARTABLE_PREPARATION: '0' },
  });
  await jusqua(async () => (await fetch(`${base}api/eleves`)).ok, 'serveur démarré');
  chrome = spawn(CHROMIUM, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-extensions', '--mute-audio',
    `--user-data-dir=${path.join(dossier, 'profil-chrome')}`, '--remote-debugging-port=0', 'about:blank',
  ], { stdio: 'ignore' });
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

const carte = (titre) => `[...document.querySelectorAll('.lecon')].find((c) => c.querySelector('h4').textContent === ${JSON.stringify(titre)})`;

test('Vers Acquis à 390 px : le terminus ouvre la règle, « Rejouer les questions » sert les Questions prêtes', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(390);
  // Le terminus pas encore allumé est un bouton nommé qui ouvre la règle et l'étape du jour.
  const terminus = await cdp.evaluer(`(() => { const b = ${carte('Les volcans')}.querySelector('button.terminus'); return { nom: b.getAttribute('aria-label'), ouvert: b.closest('.lecon').querySelector('details').open }; })()`);
  assert.deepEqual(terminus, { nom: 'Comment allumer Acquis\u00a0?', ouvert: false });
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('button.terminus').click(); true`);
  const chemin = await cdp.evaluer(`(() => { const c = ${carte('Les volcans')}; return { ouvert: c.querySelector('details').open, texte: c.querySelector('.vers-acquis').textContent, bouton: c.querySelector('.vers-acquis a.bouton')?.textContent }; })()`);
  assert.equal(chemin.ouvert, true);
  assert.match(chemin.texte, /des jours différents, avec du temps entre les deux/);
  assert.match(chemin.texte, /Tu peux déjà rejouer 2 questions de cette leçon/);
  assert.match(chemin.bouton, /Rejouer les questions$/);
  await jusqua(() => cdp.evaluer(`document.activeElement === ${carte('Les volcans')}.querySelector('summary')`), 'le focus va au résumé du panneau ouvert');
  assert.ok(await cdp.evaluer(`document.documentElement.scrollWidth - document.documentElement.clientWidth`) <= 0, 'sans défilement horizontal');

  // Les rivières : pas d'Objectif atteint, l'étape dit de réussir un quiz ; dans le ⋯, l'entrée dit pourquoi elle attend.
  assert.match(await cdp.evaluer(`${carte('Les rivières')}.querySelector('.vers-acquis-etape').textContent`), /réussis le quiz/);
  await cdp.evaluer(`${carte('Les rivières')}.querySelector('.menu-lecon-bouton').click(); true`);
  const attente = await cdp.evaluer(`(() => { const b = ${carte('Les rivières')}.querySelector('.menu-lecon-liste button'); return { texte: b.textContent, desactive: b.getAttribute('aria-disabled'), focus: document.activeElement === b }; })()`);
  assert.deepEqual(attente, { texte: 'Rejouer les questionsD’abord, réussis le quiz', desactive: 'true', focus: true });
  await touche('Escape');

  // Les volcans, par le ⋯ : l'écran « Réviser : Les volcans » sert ses deux Questions.
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('.menu-lecon-bouton').click(); true`);
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('.menu-lecon-liste button').click(); true`);
  await jusqua(async () => (await texte('h2'))?.includes('Rejouer\u00a0: Les volcans'), 'écran Rejouer les questions');
  await jusqua(() => existe('.revision-origine'), 'première Question servie');
  assert.match(await texte('.revision-origine'), /^Question 1 sur 2 · /);
  assert.deepEqual(cdp.erreursPage, []);
});
