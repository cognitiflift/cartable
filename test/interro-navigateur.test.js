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
let dossier, environnement, base, cdp, slug, slugVide, slugSecondaire, existante;

const jourDans = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lu = async (id, fichier = 'etat.json') => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, fichier), 'utf8'));

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-interro-'));
  const store = createStore(path.join(dossier, 'eleves'));
  slug = (await store.creerEleve({ pseudo: 'Interro-Nav', age: 11, niveau: 'Primaire 6' })).slug;
  slugVide = (await store.creerEleve({ pseudo: 'Interro-Vide', age: 11, niveau: 'Primaire 6' })).slug;
  slugSecondaire = (await store.creerEleve({ pseudo: 'Interro-Sec', age: 13, niveau: 'Secondaire 1' })).slug;
  const l = await store.creerLecon(slug, { sujet: 'Les fractions', mode: 'revision', dateControle: jourDans(10) });
  existante = l.id;
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre: 'Les fractions', categorie: 'Mathématiques', objectifs: ['Additionner'] }));
  await store.modifierPoint(slug, () => [{ points: [{ semaine: '2026-W01', date: new Date().toISOString(), matieres: [{ categorie: 'Histoire', notion: 'La Révolution belge', etat: 'vu' }] }] }, null]);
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
const remplir = async (matiere, jour, { mots } = {}) => {
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.interro-formulaire')`), 'écran affiché');
  await toucher('.interro-choix button', matiere);
  await toucher('.interro-choix button', jour);
  if (mots) await cdp.evaluer(`(() => { const c = document.getElementById('interro-mots'); c.value = ${JSON.stringify(mots)}; c.dispatchEvent(new Event('input')); return true; })()`);
  else await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File([new Uint8Array([255, 216, 255, 217])], 'ma-lecon.jpg', { type: 'image/jpeg' }));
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

test('Secondaire 1 : l’écran propose les matières du niveau, pas les 9 de base', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrir(slugSecondaire, '#/interro');
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.interro-formulaire')`), 'écran affiché');
  const matieres = await cdp.evaluer(`[...document.querySelectorAll('.interro-choix')[0].querySelectorAll('button')].map((b) => b.textContent)`);
  assert.ok(matieres.includes('FHGES'), 'FHGES proposée');
  assert.ok(matieres.includes('Langue moderne'), 'Langue moderne proposée');
  assert.ok(!matieres.includes('Histoire'), 'Histoire (matière de base) absente');
  const statuts = await cdp.evaluer(`Promise.all(${JSON.stringify(matieres)}.map((m) => fetch('/api/eleves/${slugSecondaire}/interro/rattachement?categorie=' + encodeURIComponent(m)).then((r) => r.status)))`);
  assert.deepEqual([...new Set(statuts)], [200], 'le serveur accepte chaque matière proposée');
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
  assert.doesNotMatch(await cdp.evaluer(`document.querySelector('.interro-rattachement').textContent`), /false|null|undefined/, 'aucun faux ne s’écrit dans la carte');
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
  assert.deepEqual(etat.interro, { categorie: 'Français', mots: '' }, 'la matière choisie reste dans la Leçon');
});

test('Des mots sans photo : « C’est autre chose » crée une Interro décrite marquée par sa matière et ses mots', { skip: raison, timeout: 60_000 }, async () => {
  const connues = new Set(await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons')));
  await ouvrir(slug, '#/interro');
  await remplir('Sciences', 'demain', { mots: 'les volcans et les séismes' });
  await toucher('.interro-rattachement button', "C'est autre chose");
  await jusqua(() => cdp.evaluer(`!!document.querySelector('dialog.cadrage')`), 'Cadrage posé');
  for (let i = 0; i < 3 && await cdp.evaluer(`!!document.querySelector('dialog.cadrage')`); i++) {
    await cdp.evaluer(`document.querySelector('dialog.cadrage .cadrage-choix button').click(); true`);
    await new Promise((r) => setTimeout(r, 300));
  }
  let id;
  await jusqua(async () => { id = (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).find((i) => !connues.has(i)); return Boolean(id); }, 'nouvelle Leçon créée');
  const etat = await lu(id);
  assert.deepEqual(etat.interro, { categorie: 'Sciences', mots: 'les volcans et les séismes' });
  assert.equal(etat.mode, 'revision');
  assert.equal(etat.dateControle, jourDans(1));
  assert.equal(await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons', id, 'sources')).catch(() => null), null, 'pas de Document source');
});

test('Une notion du Point choisie au rattachement : la nouvelle Leçon la porte', { skip: raison, timeout: 60_000 }, async () => {
  const connues = new Set(await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons')));
  await ouvrir(slug, '#/interro');
  await remplir('Histoire', 'demain');
  await toucher('.interro-rattachement button', 'La Révolution belge');
  await jusqua(() => cdp.evaluer(`!!document.querySelector('dialog.cadrage')`), 'Cadrage posé');
  for (let i = 0; i < 3 && await cdp.evaluer(`!!document.querySelector('dialog.cadrage')`); i++) {
    await cdp.evaluer(`document.querySelector('dialog.cadrage .cadrage-choix button').click(); true`);
    await new Promise((r) => setTimeout(r, 300));
  }
  let id;
  await jusqua(async () => { id = (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).find((i) => !connues.has(i)); return Boolean(id); }, 'nouvelle Leçon créée');
  assert.deepEqual((await lu(id)).interro, { categorie: 'Histoire', mots: 'La Révolution belge' });
});

test('Des mots, une Leçon existante choisie : elle reçoit la date, sans photo ni nouvelle Leçon', { skip: raison, timeout: 60_000 }, async () => {
  const avant = (await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).length;
  const photosAvant = await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons', existante, 'sources')).catch(() => []);
  await ouvrir(slug, '#/interro');
  await remplir('Mathématiques', 'demain', { mots: 'les fractions' });
  assert.equal(await cdp.evaluer(`document.querySelector('.interro-rattachement h3').textContent`), 'Ça ressemble à', 'les mots servent de titre au rattachement');
  await toucher('.interro-rattachement button', 'Les fractions');
  await jusqua(async () => (await lu(existante)).dateControle === jourDans(1), 'date posée');
  assert.equal((await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).length, avant);
  assert.deepEqual(await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons', existante, 'sources')).catch(() => []), photosAvant, 'aucune photo de plus');
});

test('Accueil : une Interro décrite sans date demande « tu connais la date ? » et propose la photo ; poser la date la fait disparaître', { skip: raison, timeout: 60_000 }, async () => {
  const store = createStore(path.join(dossier, 'eleves'));
  const l = await store.creerLecon(slugVide, { sujet: 'Révision', mode: 'revision', interro: { categorie: 'Sciences', mots: 'les volcans' } });
  await fs.writeFile(path.join(dossier, 'eleves', slugVide, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre: 'Les volcans', categorie: 'Sciences', objectifs: ['Nommer les couches'] }));
  await ouvrir(slugVide);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.recommandation-date')`), 'recommandation affichée');
  assert.match(await cdp.evaluer(`document.querySelector('.encadre-prof .recommandation strong').textContent`), /Ton interro sur Les volcans : tu connais la date \?/);
  assert.equal(await cdp.evaluer(`document.querySelector('.recommandation-photo').textContent`), '📷 Ajoute la photo de ta leçon');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true);
  assert.equal(await cdp.evaluer(`document.querySelector('.encadre-prof li.avec-photo .recommandation-photo') !== null`), true, 'la photo est dans la carte de sa recommandation');
  assert.equal(await cdp.evaluer(`document.querySelector('.encadre-prof .recommandation .encart-action').getAttribute('href')`), `#/lecon/${l.id}`, 'Continuer mène à la Leçon');
  // Une date refusée par le serveur se dit à l'Élève, sous la liste.
  await cdp.evaluer(`(() => { const s = document.querySelector('.recommandation-date'); s.append(new Option('x', 'pas-un-jour')); s.value = 'pas-un-jour'; s.dispatchEvent(new Event('change')); return true; })()`);
  await jusqua(() => cdp.evaluer(`document.querySelector('.encadre-prof .erreur').textContent !== ''`), 'échec dit');
  const jour = jourDans(3);
  await cdp.evaluer(`(() => { const s = document.querySelector('.recommandation-date'); s.value = ${JSON.stringify(jour)}; s.dispatchEvent(new Event('change')); return true; })()`);
  await jusqua(async () => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slugVide, 'lecons', l.id, 'etat.json'), 'utf8')).dateControle === jour, 'date posée');
  await jusqua(() => cdp.evaluer(`!document.querySelector('.recommandation-date')`), 'plus de question sur la date');
  assert.deepEqual(cdp.erreursPage, []);
});
