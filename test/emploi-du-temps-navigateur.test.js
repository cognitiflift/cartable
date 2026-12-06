// Emploi du temps de la Vue parent (#267) : dépôt d'une photo, relevé par un faux claude (la grille de référence de la
// spec #265), relecture à largeur de téléphone, correction, réduction d'une alternance, enregistrement, puis saisie à
// la main ; dans un vrai Chromium sans interface piloté par CDP (WebSocket natif de Node). Ignoré avec un message si Chromium est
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
const raison = CHROMIUM ? false : 'Chromium absent : test de l’Emploi du temps en navigateur ignoré';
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

// Faux claude : recopie la grille de référence (S1) dans grille.json.
const FAUX = `#!/bin/sh
cp '${path.join(import.meta.dirname, 'emploi-du-temps-s1.json')}' grille.json
echo '{"result":"ok","session_id":"s","is_error":false,"total_cost_usd":0.1}'
`;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  slug = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Horaire', age: 12, niveau: 'Secondaire 1' })).slug;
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

// Helpers évalués dans la page : une case de la grille en relecture, un bouton par son texte.
const CASE = (numero, jour) => `document.querySelector('[data-cle="case-${numero}-${jour}"]')`;
const BOUTON = (texte) => `[...document.querySelectorAll('.edt-parent button')].find((b) => b.textContent === ${JSON.stringify(texte)})`;
const cliquer = (expr) => cdp.evaluer(`(() => { ${expr}.click(); return true; })()`);
const saisir = (expr, valeur) => cdp.evaluer(`(() => { const el = ${expr}; el.value = ${JSON.stringify(valeur)}; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); return true; })()`);

test('Vue parent, au téléphone : relire la grille de l’horaire, corriger une case, réduire une alternance, enregistrer, puis remplir à la main', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('#edt-fichiers')`), 'dépôt de l’horaire affiché');
  assert.match(await cdp.evaluer(`document.querySelector('.edt-parent').textContent`), /Pas encore d’emploi du temps/);

  // Une photo choisie par programme (DataTransfer), puis « Lire l'horaire » : la grille de référence à relire.
  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File(['photo'], 'horaire.jpg', { type: 'image/jpeg' }));
    document.querySelector('#edt-fichiers').files = t.files; return true; })()`);
  await cliquer(BOUTON('Lire l’horaire'));
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.edt-relecture tbody tr').length === 8`), 'grille à relire affichée', 15_000);
  assert.ok(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), 'pas de défilement horizontal à 375 px');
  const hauteurs = await cdp.evaluer(`[...document.querySelectorAll('.edt-bouton-case')].map((b) => b.getBoundingClientRect().height)`);
  assert.ok(Math.min(...hauteurs) >= 44, `cases d'au moins 44 px (${Math.min(...hauteurs)})`);
  assert.match(await cdp.evaluer(`${CASE(5, 'mardi')}.ariaLabel`), /FMTT \(Formation manuelle, technique et technologique\) ou Maths G2 \(Mathématiques\), en alternance/);
  assert.match(await cdp.evaluer(`${CASE(7, 'vendredi')}.ariaLabel`), /pas un cours \(gestion de classe\)/);
  assert.match(await cdp.evaluer(`${CASE(7, 'mardi')}.ariaLabel`), /pas cours/);

  // Réduire l'alternance du mardi 5 à Maths G2.
  await cliquer(CASE(5, 'mardi'));
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.edt-edition')`), 'éditeur de la case ouvert');
  await cliquer(BOUTON('Garder seulement Maths G2'));
  await jusqua(() => cdp.evaluer(`${CASE(5, 'mardi')}.textContent === 'Maths G2'`), 'alternance réduite');
  // Corriger le lundi 1 : Sciences, « Éveil ».
  await cliquer(CASE(1, 'lundi'));
  await jusqua(() => cdp.evaluer(`document.querySelector('.edt-edition strong')?.textContent === 'Lundi, Période 1'`), 'éditeur du lundi 1');
  await cdp.evaluer(`(() => { const s = document.querySelector('[data-cle="categorie-0"]'); s.value = 'Sciences'; s.dispatchEvent(new Event('change')); return true; })()`);
  assert.ok(await cdp.evaluer(`!!document.querySelector('[data-cle="appliquer-0"]')`), 'la correction peut valoir pour les autres cases « Français »');
  assert.equal(await cdp.evaluer(`!!document.querySelector('[data-cle="retirer-periode"]')`), false, 'une Période qui a des cours ne se retire pas');
  await saisir(`document.querySelector('[data-cle="intitule-0"]')`, 'Éveil');
  // Mercredi 7, vide : un moment qui n'est pas un cours.
  await cliquer(CASE(7, 'mercredi'));
  await cliquer(`document.querySelector('[data-cle="sorte-pasUnCours"]')`);
  await saisir(`document.querySelector('[data-cle="moment"]')`, 'Étude');
  await cliquer(BOUTON('Enregistrer l’emploi du temps'));
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.edt-active')`), 'grille enregistrée');
  assert.match(await cdp.evaluer(`document.querySelector('.edt-active').textContent`), /Enregistré le/);
  const enregistree = (await (await fetch(`${base}api/eleves/${slug}/parent/emploi-du-temps`)).json()).active.grille;
  assert.deepEqual(enregistree.periodes[0].cases.lundi, { type: 'cours', matieres: [{ categorie: 'Sciences', intitule: 'Éveil' }] });
  assert.deepEqual(enregistree.periodes[4].cases.mardi, { type: 'cours', matieres: [{ categorie: 'Mathématiques', intitule: 'Maths G2' }] });
  assert.deepEqual(enregistree.periodes[6].cases.mercredi, { type: 'pasUnCours', intitule: 'Étude' });
  assert.ok(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), 'grille active sans défilement horizontal');

  // Recharger, puis remplir à la main : une seule case, une 9e Période ajoutée.
  await cliquer(BOUTON('Recharger'));
  await cliquer(BOUTON('Remplir à la main'));
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.edt-relecture tbody tr').length === 8`), 'grille vierge');
  await cliquer(BOUTON('Enregistrer l’emploi du temps'));
  assert.match(await cdp.evaluer(`document.querySelector('.edt-relecture .erreur').textContent`), /Remplis au moins une case/);
  await cliquer(BOUTON('Ajouter la Période 9'));
  await cliquer(CASE(9, 'jeudi'));
  await cliquer(`document.querySelector('[data-cle="sorte-cours"]')`);
  await saisir(`document.querySelector('[data-cle="intitule-0"]')`, 'Latin');
  await cliquer(BOUTON('Enregistrer l’emploi du temps'));
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.edt-active')`), 'grille à la main enregistrée');
  const main = (await (await fetch(`${base}api/eleves/${slug}/parent/emploi-du-temps`)).json()).active.grille;
  assert.deepEqual(main.periodes.map((p) => p.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(main.periodes[8].cases.jeudi, { type: 'cours', matieres: [{ categorie: 'Français', intitule: 'Latin' }] });
  const fichier = JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'emploi-du-temps.json'), 'utf8'));
  assert.equal(fichier.grilles.length, 2, 'l’ancienne grille est gardée');
});
