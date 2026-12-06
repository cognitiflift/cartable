// Tendance des Matières à soutenir (#247, lib/tendance.js) : semaine par semaine, repère « deux semaines ratées ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tendanceMatieres, SEUIL_POINT_RATE } from '../lib/tendance.js';

// Une Leçon dont la Banque porte les questions du Point d'une semaine : `bonnes` réponses justes sur `n` (journal).
const lecon = (id, categorie, questions = [], extra = {}) => ({ id, titre: id, categorie, mode: 'libre', scores: [], questions, objectifs: [], maitrise: null, dateControle: null, ...extra });
const questions = (semaine, categorie, n, bonnes, role = 'soutenir') => [...Array(n)].map((_, i) => ({ id: `${semaine}-${i}`, point: { semaine, categorie, role }, journal: [{ juste: i < bonnes, origine: 'revision', date: '2026-11-25T10:00:00Z' }] }));
const point = (semaine, date, categorie, lecon, notion = 'Notion', preparation = 'prete') => ({ semaine, date, matieres: [{ categorie, notion, questions: true, lecon, preparation }] });

test('seuil du Point raté : 80 %', () => assert.equal(SEUIL_POINT_RATE, 80));

test('deux semaines consécutives sous 80 % de justes : repère', () => {
  const lecons = [lecon('a', 'Mathématiques', questions('2026-W47', 'Mathématiques', 4, 2)), lecon('b', 'Mathématiques', questions('2026-W48', 'Mathématiques', 4, 1))];
  const points = [point('2026-W47', '2026-11-17T09:00:00Z', 'Mathématiques', 'a', 'Fractions'), point('2026-W48', '2026-11-24T09:00:00Z', 'Mathématiques', 'b', 'Décimaux')];
  const [m] = tendanceMatieres({ matieres: ['Mathématiques'], points, lecons });
  assert.equal(m.deuxSemainesRatees, true);
  assert.deepEqual(m.semaines.map((s) => [s.semaine, s.notion, s.diagnostic]), [
    ['2026-W48', 'Décimaux', { etat: 'resultat', justes: 1, repondues: 4 }], ['2026-W47', 'Fractions', { etat: 'resultat', justes: 2, repondues: 4 }]]);
});

test('une semaine manquante entre deux ratées : pas de repère', () => {
  const lecons = [lecon('a', 'Français', questions('2026-W46', 'Français', 4, 2)), lecon('b', 'Français', questions('2026-W48', 'Français', 4, 2))];
  const points = [point('2026-W46', '2026-11-10T09:00:00Z', 'Français', 'a'), point('2026-W48', '2026-11-24T09:00:00Z', 'Français', 'b')];
  assert.equal(tendanceMatieres({ matieres: ['Français'], points, lecons })[0].deuxSemainesRatees, false);
});

test('une semaine réussie à 80 % : pas de repère', () => {
  const lecons = [lecon('a', 'Français', questions('2026-W47', 'Français', 4, 2)), lecon('b', 'Français', questions('2026-W48', 'Français', 5, 4))];
  const points = [point('2026-W47', '2026-11-17T09:00:00Z', 'Français', 'a'), point('2026-W48', '2026-11-24T09:00:00Z', 'Français', 'b')];
  assert.equal(tendanceMatieres({ matieres: ['Français'], points, lecons })[0].deuxSemainesRatees, false);
});

test('une semaine en attente ou non testée n’est pas ratée', () => {
  const lecons = [lecon('a', 'Français', questions('2026-W47', 'Français', 4, 0)), lecon('b', 'Français', [])];
  const points = [point('2026-W47', '2026-11-17T09:00:00Z', 'Français', 'a'), point('2026-W48', '2026-11-24T09:00:00Z', 'Français', 'b', 'Notion', 'non-testee')];
  const [m] = tendanceMatieres({ matieres: ['Français'], points, lecons });
  assert.deepEqual(m.semaines.map((s) => s.diagnostic.etat), ['non-testee', 'resultat']);
  assert.equal(m.deuxSemainesRatees, false);
});

test('matière sans Point ni bulletin, première semaine sans quiz : vide mais présente, aucun repère', () => {
  const points = [point('2026-W48', '2026-11-24T09:00:00Z', 'Sciences', 'x')];
  const [s, f] = tendanceMatieres({ matieres: ['Sciences', 'FHGES'], points, lecons: [lecon('x', 'Sciences', [])] });
  assert.deepEqual(s.semaines.map((w) => w.diagnostic.etat), ['en-attente']);
  assert.equal(s.deuxSemainesRatees, false);
  assert.deepEqual(f.semaines, []);
  assert.equal(f.bulletin, null);
});

test('dernier bulletin, compétences en échec, Leçons par chapitre, fragiles et interros', () => {
  const bulletins = [{ date: '2026-10-01', releve: { matieres: [{ categorie: 'FHGES', intitule: 'FHGES', resultat: { forme: 'appreciation', valeur: 'Non acquis' }, competences: [{ intitule: 'Lire une carte', appreciation: 'Non acquis' }, { intitule: 'Dater', appreciation: 'Non évalué' }] }] } }];
  const lecons = [
    lecon('ch1', 'FHGES', [], { titre: 'Les cartes', maitrise: { palier: 'à revoir', pourcentage: 40 }, dateControle: '2026-12-05', objectifs: [{ texte: 'Lire une légende', atteint: true, retenu: false }] }),
    lecon('rev', 'FHGES', [], { scores: [{ date: '2026-11-20T10:00:00Z', questions: [{ juste: true }, { juste: true }, { juste: false }, { juste: false }] }], titre: 'Interro du 18', mode: 'revision', creee: '2026-11-20T09:00:00Z' }),
    lecon('arch', 'FHGES', [], { archivee: '2026-11-01' }),
    lecon('autre', 'Français', []),
  ];
  const [m] = tendanceMatieres({ matieres: ['FHGES'], points: [], lecons, bulletins });
  assert.deepEqual(m.bulletin, { date: '2026-10-01', resultat: 'Non acquis', competences: ['Lire une carte : Non acquis'] });
  assert.deepEqual(m.lecons.map((l) => l.id), ['ch1', 'rev']);
  assert.deepEqual(m.lecons[0], { id: 'ch1', titre: 'Les cartes', palier: 'à revoir', dateControle: '2026-12-05' });
  assert.deepEqual(m.fragiles, [{ lecon: 'ch1', titreLecon: 'Les cartes', texte: 'Lire une légende' }]);
  assert.deepEqual(m.interros, [{ lecon: 'rev', titre: 'Interro du 18', semaine: '2026-W47', ratees: 2 }]);
});
