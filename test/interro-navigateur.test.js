// Préparer une interro (#344) : le bouton de l'accueil, l'écran (matière, jour, photo), le rattachement à une Leçon existante
// ou la nouvelle Leçon de révision, dans un vrai Chrome piloté par CDP à largeur de téléphone. Pas de vrai `claude` : le tour
// du prof échoue (carte d'erreur), mais la date et la photo sont déjà écrites.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();
let dossier, environnement, base, cdp, slug, slugVide, existante;

const jourDans = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lu = async (id, fichier = 'etat.json') => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, fichier), 'utf8'));

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-interro-'));
  const store = createStore(path.join(dossier, 'eleves'));
  slug = (await store.creerEleve({ pseudo: 'Interro-Nav', age: 11, niveau: 'Primaire 6' })).slug;
  slugVide = (await store.creerEleve({ pseudo: 'Interro-Vide', age: 11, niveau: 'Primaire 6' })).slug;
  const l = await store.creerLecon(slug, { sujet: 'Les fractions', mode: 'revision', dateControle: jourDans(10) });
  existante = l.id;
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre: 'Les fractions', categorie: 'Mathématiques', objectifs: ['Additionner'] }));
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

const ouvrir = async (eleve, hash = '#/') => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(eleve)}); location.hash = ${JSON.stringify(hash)}; location.reload(); true`);
};
const toucher = (selecteur, texte) => cdp.evaluer(`[...document.querySelectorAll(${JSON.stringify(selecteur)})].find((b) => b.textContent.trim() === ${JSON.stringify(texte)}).click(); true`);
const remplir = async (matiere, jour) => {
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.interro-formulaire')`), 'écran affiché');
  await toucher('.interro-choix button', matiere);
  await toucher('.interro-choix button', jour);
  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File([new Uint8Array([255, 216, 255, 217])], 'ma-lecon.jpg', { type: 'image/jpeg' }));
    const c = document.getElementById('interro-fichiers'); c.files = t.files; c.dispatchEvent(new Event('change')); return true; })()`);
  await cdp.evaluer(`document.querySelector('.interro-formulaire > button').click(); true`);
  await jusqua(() => cdp.evaluer(`!document.querySelector('.interro-rattachement').hidden`), 'rattachement affiché');
};

test('Accueil : le bouton est sous l’encadré, et là aussi quand l’encadré est caché, et mène à l’écran', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slug);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.lecon')`), 'accueil chargé');
  assert.equal(await cdp.evaluer(`document.querySelector('.encadre-prof + .bouton-interro')?.textContent`), '📝 Préparer une interro', 'sous l’encadré');
  await ouvrir(slugVide);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.bouton-interro')`), 'bouton affiché');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.encadre-prof').length`), 0, 'encadré caché');
  await cdp.evaluer(`document.querySelector('.bouton-interro').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/interro' && !!document.querySelector('.interro-formulaire')`), 'écran ouvert');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.interro-formulaire h3')].map((h) => h.textContent)`), ['1. Quelle matière ?', '2. Pour quand ?', '3. La photo de ta leçon']);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.interro-choix')[1].querySelectorAll('button').length`), 15, '14 jours et « Je ne sais pas encore »');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.interro-choix')[1].querySelector('button').textContent`), 'demain');
  // Il manque des choses : l'appli le dit, rien n'est envoyé.
  await cdp.evaluer(`document.querySelector('.interro-formulaire > button').click(); true`);
  assert.equal(await cdp.evaluer(`document.querySelector('.interro-formulaire .erreur').textContent`), 'Choisis une matière');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Nouvelle leçon : l’entrée de révision mène au même écran', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slug, '#/nouvelle-lecon');
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.voies-boutons')`), 'écran affiché');
  assert.equal(await cdp.evaluer(`document.querySelector('#voie-revision')`), null, 'plus de formulaire de révision');
  await toucher('.voies-boutons a', '📝 Préparer une interro');
  await jusqua(() => cdp.evaluer(`location.hash === '#/interro' && !!document.querySelector('.interro-formulaire')`), 'écran ouvert');
});

test('Une Leçon existante choisie reçoit la date de contrôle et la photo, sans nouvelle Leçon', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slug, '#/interro');
  await remplir('Mathématiques', 'demain');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.interro-rattachement h3')].map((h) => h.textContent)`), ['Tes leçons récentes'], 'sans titre : pas de meilleure correspondance, pas de notion');
  assert.equal(await cdp.evaluer(`[...document.querySelectorAll('.interro-rattachement button')].map((b) => b.textContent).at(-1)`), "C'est autre chose");
  await toucher('.interro-rattachement button', 'Les fractions');
  await jusqua(async () => (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons', existante, 'sources')).catch(() => [])).includes('01.jpg'), 'photo rangée');
  assert.equal((await lu(existante)).dateControle, jourDans(1), 'la nouvelle date remplace l’ancienne');
  assert.equal((await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).length, 1, 'aucune nouvelle Leçon');
  assert.deepEqual(cdp.erreursPage, []);
});

test('« C’est autre chose » avec une photo crée une Leçon de révision datée', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slug, '#/interro');
  await remplir('Français', 'Je ne sais pas encore');
  await toucher('.interro-rattachement button', "C'est autre chose");
  await jusqua(() => cdp.evaluer(`!!document.querySelector('dialog.cadrage')`), 'Cadrage posé');
  for (let i = 0; i < 3 && await cdp.evaluer(`!!document.querySelector('dialog.cadrage')`); i++) {
    await cdp.evaluer(`document.querySelector('dialog.cadrage .cadrage-choix button').click(); true`);
    await new Promise((r) => setTimeout(r, 300));
  }
  await jusqua(async () => (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).length === 2, 'nouvelle Leçon créée');
  const ids = (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).filter((i) => i !== existante);
  const etat = await lu(ids[0]);
  assert.equal(etat.mode, 'revision');
  assert.equal(etat.dateControle, undefined, '« Je ne sais pas encore » : pas de date');
});
