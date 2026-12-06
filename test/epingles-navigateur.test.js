// Épingles « Choisi pour toi » (#284) à largeur de téléphone : côté Élève, la section « Choisi pour toi » avant les
// thèmes, sans l'attendu Retenu ; côté Vue parent, la rubrique Programme (une matière par dépliant), le bouton Épingler
// qui redessine la matière ouverte, le refus de la 4e épingle, boutons ≥ 44 px, pas de défilement horizontal. Vrai
// Chromium sans interface piloté par CDP (même harnais que test/programme-navigateur.test.js). Ignoré sans Chromium.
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
const raison = CHROMIUM ? false : 'Chromium absent : test des épingles en navigateur ignoré';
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

// Attendus de la vraie liste de Sciences de S1 (attendus/secondaire-1/sciences.json), 15 dans l'ordre s1-sciences-01 à -15.
const ECOSYSTEME = 'Décrire un écosystème : biotope, biocénose et relations entre vivants (prédation, parasitisme, coopération, compétition)';
const JOUR_MS = 86_400_000;

// Leçon d'attendu Retenue en fixture : son Objectif « attendu » réussi à deux quiz à deux jours d'écart.
async function leconRetenue(store, eleves, id, texte) {
  const l = await store.creerLecon(slug, { sujet: texte, mode: 'libre', attendu: { id, categorie: 'Sciences', niveau: 'Secondaire 1', texte } });
  const dir = path.join(eleves, slug, 'lecons', l.id);
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: texte, categorie: 'Sciences', objectifs: [texte] }));
  const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
  etat.scores = [0, 1].map((i) => ({ score: 100, objectifs: [1], date: new Date(Date.now() - (2 - i) * JOUR_MS).toISOString() }));
  await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-epingles-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Epingles-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  await leconRetenue(store, eleves, 's1-sciences-02', ECOSYSTEME);
  await store.modifierProfil(slug, { epingles: { Sciences: ['s1-sciences-14', 's1-sciences-02'] } });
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
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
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

const sciencesParent = `[...document.querySelectorAll('.programme-parent-matiere')].find((d) => d.querySelector('summary strong').textContent === 'Sciences')`;
const boutons = `[...${sciencesParent}.querySelectorAll('.programme-attendu button')]`;

test('Élève : « Choisi pour toi » avant les thèmes, dans l’ordre des épingles, sans l’attendu Retenu', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/programme/Sciences'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.programme-attendu')`), 'vue Sciences');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.programme-theme h3')].map((t) => t.textContent)`), ['Choisi pour toi', 'Démarche scientifique', 'Biologie', 'Chimie', 'Physique']);
  const choisis = await cdp.evaluer(`[...document.querySelector('.programme-theme').querySelectorAll('.programme-attendu-texte')].map((t) => t.firstChild.textContent)`);
  assert.equal(choisis.length, 1);
  assert.match(choisis[0], /chaleur/);
  assert.deepEqual(cdp.erreursPage, []);
});

test('Vue parent : rubrique Programme, Épingler redessine la matière ouverte, 4e épingle refusée, boutons ≥ 44 px, sans défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.programme-parent-matiere').length === 10`), 'rubrique Programme affichée');
  assert.match(await cdp.evaluer(`${sciencesParent}.querySelector('.programme-resume').textContent`), /^1 sur 15 · 1 Retenu$/);
  await cdp.evaluer(`${sciencesParent}.querySelector('summary').click(); true`);
  await jusqua(() => cdp.evaluer(`${sciencesParent}.open`), 'Sciences ouverte');
  // L'attendu Retenu (2e) n'a pas de bouton : il a perdu son épingle (Profil compris) et ne s'épingle plus.
  const parRangee = await cdp.evaluer(`[...${sciencesParent}.querySelectorAll('.programme-attendu')].map((r) => r.querySelector('button')?.textContent ?? null)`);
  assert.equal(parRangee.length, 15);
  assert.deepEqual([parRangee[0], parRangee[1], parRangee[13]], ['📌 Épingler', null, 'Retirer l’épingle'], 'le Retenu a perdu son épingle');
  assert.deepEqual((await (await fetch(`${base}api/eleves/${slug}`)).json()).epingles, { Sciences: ['s1-sciences-14'] });
  assert.equal(await cdp.evaluer(`${boutons}.every((b) => b.getBoundingClientRect().height >= 43.5)`), true, 'boutons ≥ 44 px');

  for (const i of [0, 1]) {
    await cdp.evaluer(`${boutons}[${i}].click(); true`);
    await jusqua(() => cdp.evaluer(`${sciencesParent}?.open && ${boutons}[${i}].textContent === 'Retirer l’épingle'`), `épingle ${i} posée, matière toujours ouverte`);
  }
  await cdp.evaluer(`${boutons}[2].click(); true`);
  await jusqua(() => cdp.evaluer(`/Trois attendus au plus par matière/.test(${sciencesParent}.querySelector('.erreur[role=alert]:not(:empty)')?.textContent ?? '')`), 'refus de la 4e');
  assert.equal(await cdp.evaluer(`${boutons}[2].textContent`), '📌 Épingler');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');
  assert.deepEqual(cdp.erreursPage, []);
});
