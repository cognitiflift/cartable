import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reperesCarte, noteCarte, titreVersions, libelleChoisir, libelleCarteParent, notesRegeneration, regenerationAbandonnee, libelleRegenererCarte, noteStyleVersion, OPTIONS_STYLE, notesSaisons } from '../public/carte-parent-texte.js';

const carte = (champs = {}) => ({ lecon: 'a', titre: 'Les volcans', categorie: 'Sciences', statut: 'retournee', generique: false, leconSupprimee: false, versions: [{ numero: 1 }], ...champs });

test('repères : l’état d’abord, puis scène générique et Leçon supprimée', () => {
  assert.deepEqual(reperesCarte(carte()), ['Retournée']);
  assert.deepEqual(reperesCarte(carte({ statut: 'face-cachee', generique: true, leconSupprimee: true })), ['Face cachée', 'Scène générique', 'Leçon supprimée']);
  assert.deepEqual(reperesCarte(carte({ statut: 'en-composition', versions: [] })), ['En composition']);
});

test('notes : seulement quand l’état explique ce qu’on voit', () => {
  assert.match(noteCarte(carte({ statut: 'en-composition' })), /dessine/);
  assert.match(noteCarte(carte({ statut: 'face-cachee' })), /pas encore retournée/);
  assert.equal(noteCarte(carte()), null);
});

test('libellés : le bouton dit la version et la carte, la galerie compte ses versions', () => {
  assert.equal(titreVersions(carte({ versions: [{ numero: 1 }, { numero: 2 }] })), 'Versions (2)');
  assert.equal(libelleChoisir(carte(), { numero: 2 }), 'Utiliser la version 2 de la carte « Les volcans »');
  assert.match(libelleCarteParent(carte()), /1 version$/);
});

test('régénération : notes de l’état en cours, de l’abandon et de la Leçon supprimée', () => {
  assert.deepEqual(notesRegeneration(carte()), []);
  assert.match(notesRegeneration(carte({ regeneration: true }))[0], /nouvelle version est en cours/);
  assert.deepEqual(notesRegeneration(carte({ regeneration: true, versions: [] })), []); // la première composition a déjà sa note
  assert.match(notesRegeneration(carte({ echecRegeneration: true }))[0], /abandonnée.*version active n’a pas changé/);
  assert.equal(regenerationAbandonnee(carte({ echecRegeneration: true })), true);
  assert.equal(regenerationAbandonnee(carte({ echecRegeneration: true, regeneration: true })), false);
  assert.match(notesRegeneration(carte({ leconSupprimee: true }))[0], /n’existe plus.*versions restent à choisir/);
  assert.match(libelleRegenererCarte(carte()), /Régénérer la carte « Les volcans »/);
});

test('le style de chaque version se lit sous elle, avec l’idée pour un style libre ; une version ancienne n’en a pas', () => {
  assert.equal(noteStyleVersion({ numero: 1, style: 'papier' }), 'Papier découpé');
  assert.equal(noteStyleVersion({ numero: 2, style: 'libre', idee: 'Un phare dans la tempête' }), 'Style libre : « Un phare dans la tempête »');
  assert.equal(noteStyleVersion({ numero: 1, style: null }), null);
});

test('la régénération propose les quatre styles, « Au choix de l’agent » (aucun style) d’abord', () => {
  assert.deepEqual(OPTIONS_STYLE.map((o) => o.valeur), ['', 'moment', 'papier', 'musee', 'libre']);
  assert.equal(OPTIONS_STYLE[0].libelle, 'Au choix de l’agent');
});

test('Saisons (#306) : le parent lit les Saisons gagnées et la date de la prochaine ; rien sans données de Saison', () => {
  const dire = (jour) => `le ${jour}`;
  assert.equal(notesSaisons(carte(), dire), null);
  assert.match(notesSaisons(carte({ saison: 2, prochaineSaisonLe: '2026-04-10' }), dire), /^Saisons gagnées : 2 sur 4\. La prochaine est possible dès le 2026-04-10/);
  assert.equal(notesSaisons(carte({ saison: 4, prochaineSaisonLe: null }), dire), 'Saisons gagnées : 4 sur 4. Toutes les Saisons sont gagnées.');
});
