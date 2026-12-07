import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fusionnerSaisons, saisonsDeCarte, prochaineSaisonLe, DELAIS_SAISON } from '../lib/saisons.js';
import { aRetourner, retournerCarte, vueCartes, vueParentCartes } from '../lib/cartes.js';

const jourMs = (jour, heure = '12:00:00') => Date.parse(`${jour}T${heure}`);
// Fichier de cartes avec une carte de ligne prête, acquise le 2026-01-10.
const fichierAvec = (carte = {}) => ({
  version: 1, livraison: '2026-01-01T00:00:00.000Z', son: false, ecartees: [], paliers: {}, regenAuto: true,
  cartes: { a: { lecon: 'a', titre: 'Les volcans', categorie: 'Sciences', objectifs: 3, jourAcquisition: '2026-01-10', etat: 'prete', essais: 1, calques: ['<svg/>', '<svg/>', '<svg/>'], retourne: '2026-01-11T10:00:00.000Z', ...carte } },
});
const reponse = (jour, champs = {}) => ({ date: new Date(jourMs(jour)).toISOString(), juste: true, origine: 'revision', ...champs });
const lecon = (palier = 'acquis', journal = []) => ({ id: 'a', titre: 'Les volcans', categorie: 'Sciences', objectifs: [{}, {}, {}], maitrise: { pourcentage: 95, palier }, questions: [{ id: 'q', journal }] });
const calculer = (fichier, lecons, jour) => fusionnerSaisons(fichier, { lecons, maintenant: jourMs(jour) });
const numeros = (fichier, id = 'a') => saisonsDeCarte(fichier.cartes[id]).map((s) => s.saison);
const deux = { saisons: [{ saison: 2, jour: '2026-02-09', vue: null }] };

test('les délais sont 30, 90 et 365 jours', () => {
  assert.deepEqual(DELAIS_SAISON, { 2: 30, 3: 90, 4: 365 });
});

test('Saison 2 : 30 jours après l\'Acquisition, Leçon Acquise, une réponse juste de Révision depuis le délai', () => {
  const l = lecon('acquis', [reponse('2026-02-09')]);
  const { fichier, nouvelles } = calculer(fichierAvec(), [l], '2026-02-09');
  assert.deepEqual(nouvelles, [{ id: 'a', saison: 2 }]);
  assert.deepEqual(fichier.cartes.a.saisons, [{ saison: 2, jour: '2026-02-09', vue: null }]);
});

test('chaque délai est respecté : la veille, rien', () => {
  assert.deepEqual(calculer(fichierAvec(), [lecon('acquis', [reponse('2026-02-08')])], '2026-02-08').nouvelles, []);
  const l3 = lecon('acquis', [reponse('2026-04-10')]);
  assert.deepEqual(calculer(fichierAvec(deux), [l3], '2026-04-09').nouvelles, []);
  assert.deepEqual(calculer(fichierAvec(deux), [l3], '2026-04-10').nouvelles, [{ id: 'a', saison: 3 }]);
  const l4 = lecon('acquis', [reponse('2027-01-10')]);
  const trois = { saisons: [{ saison: 2, jour: '2026-02-09', vue: null }, { saison: 3, jour: '2026-04-10', vue: null }] };
  assert.deepEqual(calculer(fichierAvec(trois), [l4], '2027-01-09').nouvelles, []);
  assert.deepEqual(calculer(fichierAvec(trois), [l4], '2027-01-10').nouvelles, [{ id: 'a', saison: 4 }]);
});

test('une Leçon qui n\'est plus Acquise ce jour-là bloque la Saison, puis elle vient quand elle remonte', () => {
  const journal = [reponse('2026-02-20')];
  assert.deepEqual(calculer(fichierAvec(), [lecon('à consolider', journal)], '2026-02-20').nouvelles, []);
  assert.deepEqual(calculer(fichierAvec(), [lecon('acquis', journal)], '2026-02-25').nouvelles, [{ id: 'a', saison: 2 }]);
});

test('une réponse juste avant le délai, fausse, ou de quiz, ne compte pas', () => {
  const journal = [reponse('2026-02-08'), reponse('2026-02-20', { juste: false }), reponse('2026-02-21', { origine: 'quiz' })];
  assert.deepEqual(calculer(fichierAvec(), [lecon('acquis', journal)], '2026-03-01').nouvelles, []);
  assert.deepEqual(calculer(fichierAvec(), [lecon('acquis', [...journal, reponse('2026-03-01')])], '2026-03-01').nouvelles, [{ id: 'a', saison: 2 }]);
});

test('une Saison gagnée reste après un oubli ou une Leçon supprimée', () => {
  const avec = fichierAvec(deux);
  const oubli = calculer(avec, [lecon('à consolider')], '2026-06-01');
  assert.deepEqual(oubli.nouvelles, []);
  assert.equal(oubli.fichier, avec);
  assert.equal(calculer(avec, [], '2026-06-01').fichier, avec);
});

test('aucune Saison n\'est sautée : une réponse tardive donne les suivantes dans l\'ordre', () => {
  const { fichier, nouvelles } = calculer(fichierAvec(), [lecon('acquis', [reponse('2026-05-01')])], '2026-05-01');
  assert.deepEqual(nouvelles, [{ id: 'a', saison: 2 }, { id: 'a', saison: 3 }]);
  assert.deepEqual(numeros(fichier), [2, 3]);
  // la 3 ne vient pas sans la 2 : une réponse juste avant le délai de la 2 ne suffit à rien
  assert.deepEqual(calculer(fichierAvec(), [lecon('acquis', [reponse('2026-02-01')])], '2026-05-01').nouvelles, []);
});

test('une carte d\'avant la livraison gagne ses Saisons, comptées depuis son jour d\'Acquisition', () => {
  const { fichier } = calculer(fichierAvec(), [lecon('acquis', [reponse('2026-12-01')])], '2026-12-01');
  assert.deepEqual(numeros(fichier), [2, 3]);
  assert.deepEqual(fichier.cartes.a.saisons.map((s) => s.jour), ['2026-12-01', '2026-12-01']);
});

test('rien de nouveau : le même fichier, et pas de Saison après la 4', () => {
  const pleine = { saisons: [2, 3, 4].map((saison) => ({ saison, jour: '2027-01-10', vue: '2027-01-11T10:00:00.000Z' })) };
  const avec = fichierAvec(pleine);
  assert.equal(calculer(avec, [lecon('acquis', [reponse('2028-01-01')])], '2028-01-01').fichier, avec);
  assert.equal(prochaineSaisonLe(avec.cartes.a), null);
});

test('la date de la prochaine Saison part du jour d\'Acquisition', () => {
  assert.equal(prochaineSaisonLe(fichierAvec().cartes.a), '2026-02-09');
  assert.equal(prochaineSaisonLe(fichierAvec(deux).cartes.a), '2026-04-10');
  assert.equal(prochaineSaisonLe(fichierAvec({ saisons: [{ saison: 2 }, { saison: 3 }] }).cartes.a), '2027-01-10');
});

test('une Saison à découvrir est une carte à retourner ; la cérémonie la voit une seule fois', () => {
  const avec = fichierAvec({ saisons: [{ saison: 2, jour: '2026-02-09', vue: null }, { saison: 3, jour: '2026-04-10', vue: null }] });
  assert.deepEqual(aRetourner(avec), [{ type: 'saison', id: 'a', saison: 2 }, { type: 'saison', id: 'a', saison: 3 }]);
  const premiere = retournerCarte(avec, { type: 'saison', id: 'a', saison: 2 }, jourMs('2026-04-11'));
  assert.equal(premiere.statut, 'retournee');
  assert.equal(premiere.fichier.cartes.a.saisons[0].vue, new Date(jourMs('2026-04-11')).toISOString());
  assert.equal(premiere.fichier.cartes.a.saisons[1].vue, null);
  const encore = retournerCarte(premiere.fichier, { type: 'saison', id: 'a', saison: 2 }, jourMs('2026-04-12'));
  assert.equal(encore.statut, 'deja');
  assert.equal(encore.fichier, premiere.fichier);
  assert.equal(retournerCarte(avec, { type: 'saison', id: 'a', saison: 4 }, jourMs('2026-04-12')).statut, 'introuvable');
  assert.equal(retournerCarte(avec, { type: 'saison', id: 'zz', saison: 2 }, jourMs('2026-04-12')).statut, 'introuvable');
});

test('l\'Élève voit le nombre de Saisons et celle à découvrir, jamais de date', () => {
  const avec = fichierAvec({ saisons: [{ saison: 2, jour: '2026-02-09', vue: '2026-02-10T10:00:00.000Z' }, { saison: 3, jour: '2026-04-10', vue: null }] });
  const carte = vueCartes(avec).cartesLigne[0];
  assert.equal(carte.saison, 3);
  assert.equal(carte.saisonVue, 2);
  assert.equal(carte.saisonADecouvrir, 3);
  assert.equal(carte.saisons, undefined);
  assert.equal(JSON.stringify(carte).includes('2026-04-10'), false);
  const neuve = vueCartes(fichierAvec()).cartesLigne[0];
  assert.deepEqual([neuve.saison, neuve.saisonVue, neuve.saisonADecouvrir], [1, 1, null]);
});

test('la Vue parent donne les Saisons gagnées et la date de la prochaine', () => {
  const ligne = vueParentCartes(fichierAvec(deux), ['a']).lignes[0];
  assert.equal(ligne.saison, 2);
  assert.equal(ligne.prochaineSaisonLe, '2026-04-10');
});
