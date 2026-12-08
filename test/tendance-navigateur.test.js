// Tendance des Matières à soutenir dans la Vue parent (#247), dans un vrai Chrome ou Chromium sans interface piloté par CDP.
// Ignoré avec un message si le navigateur est absent (échec en CI). Élèves dans un dossier temporaire, supprimé en fin de test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, slug;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Cdp-Tendance', age: 12, niveau: 'Secondaire 1' })).slug;
  // Mathématiques : Point raté deux semaines de suite ; Sciences : à soutenir, sans Point ni bulletin.
  const a = (await store.creerLecon(slug, { sujet: 'Les fractions', mode: 'libre', point: { categorie: 'Mathématiques', notion: 'Les fractions' } })).id;
  const b = (await store.creerLecon(slug, { sujet: 'Les décimaux', mode: 'libre', point: { categorie: 'Mathématiques', notion: 'Les décimaux' } })).id;
  // Questions du Point rangées dans la Banque de chaque Leçon (#296) : S47 à 2 justes sur 4, S48 à 1 juste sur 4.
  const banque = (semaine, bonnes) => Object.fromEntries([...Array(4)].map((_, i) => [`${semaine}#p${i}`, {
    id: `p${i}`, page: semaine, contenu: { enonce: `Question ${i}`, reponses: ['A', 'B'], bonne: 0, objectifs: [] }, lienFigure: true,
    point: { semaine, categorie: 'Mathématiques', role: 'soutenir' }, journal: [{ date: '2026-11-25T10:00:00Z', juste: i < bonnes, origine: 'revision' }] }]));
  await fs.writeFile(path.join(eleves, slug, 'lecons', a, 'questions.json'), JSON.stringify(banque('2026-W47', 2)));
  await fs.writeFile(path.join(eleves, slug, 'lecons', b, 'questions.json'), JSON.stringify(banque('2026-W48', 1)));
  await store.modifierBulletins(slug, () => [{ bulletins: [{ id: 'b1', date: '2026-10-01T10:00:00Z', releve: { echelle: '', matieres: [
    { intitule: 'Mathématiques', categorie: 'Mathématiques', resultat: { forme: 'points', valeur: 8, sur: 20 }, competences: [{ intitule: 'Calculer', appreciation: 'Non acquis' }], remarques: '' }] } }],
  matieresASoutenir: ['Mathématiques', 'Sciences'] }, null]);
  const entree = (lecon, notion) => ({ categorie: 'Mathématiques', notion, questions: true, lecon, preparation: 'prete' });
  await store.modifierPoint(slug, () => [{ points: [
    { semaine: '2026-W47', date: '2026-11-17T09:00:00Z', matieres: [entree(a, 'Les fractions')] },
    { semaine: '2026-W48', date: '2026-11-24T09:00:00Z', matieres: [entree(b, 'Les décimaux')], absences: [{ jour: 'vendredi', periodes: [1, 2] }, { jour: 'lundi', periodes: [] }] }] }, null]);
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

test('Vue parent : tendance des Matières à soutenir, repère des deux semaines ratées', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.tendance-matiere').length === 2`), 'tendance affichée');
  const [maths, sciences] = await cdp.evaluer(`[...document.querySelectorAll('.tendance-matiere')].map((m) => m.textContent)`);
  assert.match(maths, /Point raté deux semaines de suite/);
  assert.match(maths, /Dernier bulletin .*8 \/ 20/);
  assert.match(maths, /Compétences en échec : Calculer : Non acquis/);
  assert.ok(maths.indexOf('Semaine 48') < maths.indexOf('Semaine 47'), 'la semaine la plus récente d’abord');
  assert.match(maths, /Semaine 48Les décimaux1 juste sur 4/);
  assert.match(maths, /Semaine 47Les fractions2 justes sur 4/);
  assert.match(maths, /Ses Leçons par chapitre \(2\)/);
  assert.doesNotMatch(sciences, /deux semaines/);
  assert.match(sciences, /Pas encore de bulletin ni de Point de la semaine/);
  // Absences relevées au Point (#268) : semaine par semaine, sans reproche.
  const absences = await cdp.evaluer(`document.querySelector('.absences-point')?.textContent`);
  assert.match(absences, /Semaine 48\s*Lundi \(sans période notée\), Vendredi 1-2/, 'dans l’ordre de la semaine, même enregistrées dans le désordre');
  assert.equal(await cdp.evaluer(`document.querySelector('.absences-point dd .lecteur-seul').textContent`), 'lundi (sans période notée) ; vendredi, périodes 1 et 2');
  assert.doesNotMatch(absences, /Semaine 47/);
});
