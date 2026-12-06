// Programme de l'Élève (#280) à largeur de téléphone : bouton sous les Leçons (absent pour un niveau sans liste),
// matières avec résumé, vue Sciences par thème dans l'ordre du référentiel, attendus dessinés par `station` avec leur
// état en mots, texte long rendu en entier, pas de défilement horizontal. Vrai Chromium sans interface piloté par CDP
// (même harnais que test/controle-proche-navigateur.test.js). Ignoré avec un message sans Chromium.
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
const raison = CHROMIUM ? false : 'Chromium absent : test du Programme en navigateur ignoré';
if (raison) console.log(`# ${raison}`);

let dossier, serveur, chrome, base, cdp, slug, slugSansListe, slugVu;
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

// Attendus de la vraie liste de Sciences de S1 (attendus/secondaire-1/sciences.json).
const ECOSYSTEME = 'Décrire un écosystème : biotope, biocénose et relations entre vivants (prédation, parasitisme, coopération, compétition)';
const JOUR_MS = 86_400_000;

// Leçon d'attendu en fixture : son Objectif « attendu » réussi à un quiz (atteint), ou à deux quiz à deux jours d'écart (Retenu).
async function leconDAttendu(store, eleves, id, texte, quiz) {
  const l = await store.creerLecon(slug, { sujet: texte, mode: 'libre', attendu: { id, categorie: 'Sciences', niveau: 'Secondaire 1', texte } });
  const dir = path.join(eleves, slug, 'lecons', l.id);
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: texte, categorie: 'Sciences', objectifs: [texte] }));
  const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
  etat.scores = Array.from({ length: quiz }, (_, i) => ({ score: 100, objectifs: [1], date: new Date(Date.now() - (2 - i) * JOUR_MS).toISOString() }));
  await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
  return l.id;
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-programme-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Prog-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  slugSansListe = (await store.creerEleve({ pseudo: 'Sans-Liste', age: 12, niveau: 'Autre' })).slug;
  await leconDAttendu(store, eleves, 's1-sciences-02', ECOSYSTEME, 2);
  await leconDAttendu(store, eleves, 's1-sciences-10', 'Distinguer un mélange d\'un corps pur avec un modèle moléculaire et différencier soluté, solvant et solution', 1);
  // « Vu en classe » (#283) : un Point d'il y a 3 jours relie une notion de Sciences à s1-sciences-10 ; FHGES sans attendu.
  slugVu = (await store.creerEleve({ pseudo: 'Vu-Classe', age: 12, niveau: 'Secondaire 1' })).slug;
  const date = new Date(Date.now() - 3 * JOUR_MS);
  date.setHours(18, 0, 0, 0);
  await fs.writeFile(path.join(eleves, slugVu, 'point.json'), JSON.stringify({ points: [{ semaine: '2026-W48', date: date.toISOString(), matieres: [
    { categorie: 'Sciences', notion: 'Les mélanges et corps purs', questions: false, attendu: 's1-sciences-10', creneaux: [{ jour: 'lundi', periodes: [1] }] },
    { categorie: 'FHGES', notion: 'Les cartes', questions: false },
  ] }] }));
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

const ouvrirAccueil = async (s) => {
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(s)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.lecons-tete')`), 'accueil affiché');
};

test('Programme : bouton sous les Leçons, matières avec résumé, Sciences par thème, stations et états en mots, texte entier, sans défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slug);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('a.bouton-programme')`), 'bouton du Programme');
  assert.equal(await cdp.evaluer(`document.querySelector('a.bouton-programme').textContent`), '🗺️ Mon programme');
  assert.equal(await cdp.evaluer(`document.querySelector('.reseau').compareDocumentPosition(document.querySelector('a.bouton-programme')) & Node.DOCUMENT_POSITION_FOLLOWING`), 4, 'sous les Leçons');

  await cdp.evaluer(`document.querySelector('a.bouton-programme').click(); true`);
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.programme-matiere').length === 10`), 'les 10 matières de S1');
  const sciences = await cdp.evaluer(`[...document.querySelectorAll('.programme-matiere')].find((m) => m.querySelector('strong').textContent === 'Sciences').querySelector('.programme-resume').textContent`);
  assert.equal(sciences, '2 sur 15 · 1 Retenu');
  assert.doesNotMatch(await cdp.evaluer(`document.getElementById('app').textContent`), /%/);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal (matières)');

  await cdp.evaluer(`[...document.querySelectorAll('.programme-matiere')].find((m) => m.querySelector('strong').textContent === 'Sciences').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/programme/Sciences' && !!document.querySelector('.programme-attendu')`), 'vue Sciences');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.programme-theme h3')].map((t) => t.textContent)`), ['Démarche scientifique', 'Biologie', 'Chimie', 'Physique']);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-attendu .station').length`), 15, 'une station par attendu');
  const etats = await cdp.evaluer(`[...document.querySelectorAll('.programme-attendu')].map((a) => [a.querySelector('.station').className, a.querySelector('small').textContent])`);
  assert.deepEqual(etats[0], ['station pas-encore', 'pas commencé']);
  assert.ok(etats.some(([c, e]) => c === 'station retenue' && e === 'Retenu'), 'un attendu Retenu');
  assert.ok(etats.some(([c, e]) => c === 'station atteinte' && e === 'atteint'), 'un attendu atteint');

  const long = await cdp.evaluer(`(() => {
    const a = [...document.querySelectorAll('.programme-attendu')].find((x) => x.textContent.includes('biocénose'));
    const t = a.querySelector('.programme-attendu-texte');
    const hauteurLigne = parseFloat(getComputedStyle(t).lineHeight) || 20;
    return { texte: t.firstChild.textContent, haut: t.getBoundingClientRect().height > 2 * hauteurLigne, coupe: getComputedStyle(t).textOverflow, cible: a.getBoundingClientRect().height >= 44, large: a.getBoundingClientRect().width > innerWidth * 0.8 };
  })()`);
  assert.equal(long.texte.replace(/ /g, ' '), ECOSYSTEME, 'texte entier');
  assert.equal(long.haut, true, 'sur plusieurs lignes');
  assert.notEqual(long.coupe, 'ellipsis');
  assert.equal(long.cible, true, 'cible tactile ≥ 44 px');
  assert.equal(long.large, true, 'pleine largeur');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal (Sciences)');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelector('.programme').childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent)`), [], 'aucun texte parasite (sections vides)');

  // Toucher un attendu sans Leçon (#281) : une seule question, « Tu en sais déjà… » ; annuler ne crée rien.
  await cdp.evaluer(`document.querySelector('button.programme-attendu').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('dialog.cadrage[open]')`), 'question du Cadrage');
  assert.match(await cdp.evaluer(`document.querySelector('dialog.cadrage h2').textContent`), /^Sur « .* », tu en sais déjà…$/);
  assert.equal(await cdp.evaluer(`!!document.querySelector('.cadrage-etape')`), false, 'pas de « Question 1 sur 2 »');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('button.programme-attendu:disabled').length`), 15, 'rangées désactivées');
  await cdp.evaluer(`document.querySelector('dialog.cadrage .annuler').click(); true`);
  await jusqua(() => cdp.evaluer(`!document.querySelector('dialog.cadrage') && !document.querySelector('button.programme-attendu:disabled')`), 'Cadrage annulé');
  // Un attendu qui a sa Leçon d'attendu l'ouvre directement.
  await cdp.evaluer(`[...document.querySelectorAll('button.programme-attendu')].find((x) => x.textContent.includes('biocénose')).click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash.startsWith('#/lecon/')`), 'Leçon d’attendu ouverte');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Programme : pas de bouton pour un niveau sans liste d’attendus', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugSansListe);
  assert.equal(await cdp.evaluer(`!!document.querySelector('a.bouton-programme')`), false);
});

test('Programme : « Vu en classe » en tête de Sciences avec le jour du Point, absent en FHGES', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugVu);
  await cdp.evaluer(`location.hash = '#/programme/Sciences'; true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.programme-attendu')`), 'vue Sciences');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.programme-theme h3')].map((t) => t.textContent)`), ['Vu en classe', 'Démarche scientifique', 'Biologie', 'Chimie', 'Physique'], 'en tête, avant les thèmes');
  const jour = new Date(Date.now() - 3 * JOUR_MS);
  const attendu = `vu le ${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][jour.getDay()]} ${String(jour.getDate()).padStart(2, '0')}/${String(jour.getMonth() + 1).padStart(2, '0')}`;
  const vu = await cdp.evaluer(`[...document.querySelectorAll('.programme-vu .programme-attendu')].map((a) => [a.querySelector('.station').className, a.textContent])`);
  assert.equal(vu.length, 1);
  assert.equal(vu[0][0], 'station pas-encore', 'sa station');
  assert.match(vu[0][1], /mélange/);
  assert.match(vu[0][1], /pas commencé/);
  assert.ok(vu[0][1].endsWith(attendu), `« ${attendu} »`);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-attendu .station').length`), 16, 'il reste aussi sous son thème');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');

  await cdp.evaluer(`location.hash = '#/programme/FHGES'; true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/programme/FHGES' && document.querySelector('.programme h2')?.textContent === 'FHGES'`), 'vue FHGES');
  assert.equal(await cdp.evaluer(`!!document.querySelector('.programme-vu')`), false, 'pas de « Vu en classe » sans attendu relié');
  assert.deepEqual(cdp.erreursPage, []);
});
