import test from 'node:test';
import assert from 'node:assert/strict';
import { rattachementInterro } from '../lib/interro.js';

const JOUR = 86_400_000;
const maintenant = Date.parse('2026-12-11T10:00:00');
const il = (jours) => new Date(maintenant - jours * JOUR).toISOString();
const lecon = (id, titre, categorie, extra = {}) => ({ id, titre, sujet: titre, mode: 'revision', categorie, derniereActivite: il(1), ...extra });

test('les quatre groupes : meilleure correspondance, Leçons scolaires récentes de la matière, notions du Point, puis rien d’autre', () => {
  const lecons = [
    lecon('a', 'Les fractions', 'Mathématiques', { derniereActivite: il(5) }),
    lecon('b', 'Les décimaux', 'Mathématiques', { derniereActivite: il(2) }),
    lecon('c', 'Les volcans', 'Sciences', { mode: 'libre' }), // autre matière
    lecon('d', 'Un sujet libre', 'Mathématiques', { mode: 'libre' }), // pas une Leçon scolaire
    lecon('e', 'Anciennes mesures', 'Mathématiques', { archivee: il(1) }), // rangée
  ];
  const points = [
    { semaine: '2026-W49', date: il(8), matieres: [{ categorie: 'Mathématiques', notion: 'Les angles', etat: 'vu' }, { categorie: 'Mathématiques', notion: 'Rien vu', etat: 'rien' }, { categorie: 'Sciences', notion: 'Le vent', etat: 'vu' }] },
    { semaine: '2026-W40', date: il(70), matieres: [{ categorie: 'Mathématiques', notion: 'Trop vieux', etat: 'vu' }] },
  ];
  const r = rattachementInterro({ categorie: 'Mathématiques', titre: 'fractions', lecons, fichierPoint: { points }, maintenant });
  assert.deepEqual(r.meilleure, { id: 'a', titre: 'Les fractions' });
  assert.deepEqual(r.recentes, [{ id: 'b', titre: 'Les décimaux' }]); // la meilleure n'est pas répétée
  assert.deepEqual(r.notions, ['Les angles']);
});

test('sans titre : pas de meilleure correspondance, les Leçons récentes les plus actives d’abord', () => {
  const lecons = [lecon('a', 'Vieille', 'Français', { derniereActivite: il(9) }), lecon('b', 'Récente', 'Français')];
  const r = rattachementInterro({ categorie: 'Français', lecons, fichierPoint: null, maintenant });
  assert.equal(r.meilleure, null);
  assert.deepEqual(r.recentes.map((l) => l.id), ['b', 'a']);
  assert.deepEqual(r.notions, []);
});

test('sans titre (parcours photo) : une notion vue au Point qui ressemble à une Leçon donne la meilleure correspondance', () => {
  const lecons = [lecon('a', 'Les fractions', 'Mathématiques'), lecon('b', 'Les décimaux', 'Mathématiques')];
  const points = [{ semaine: '2026-W49', date: il(3), matieres: [{ categorie: 'Mathématiques', notion: 'Les fractions égales', etat: 'vu' }] }];
  const r = rattachementInterro({ categorie: 'Mathématiques', lecons, fichierPoint: { points }, maintenant });
  assert.equal(r.meilleure.id, 'a');
  assert.deepEqual(r.recentes.map((l) => l.id), ['b']);
});

test('en cas de doute entre deux Leçons, la meilleure est la première des candidates', () => {
  const lecons = [lecon('a', 'Les fractions simples', 'Mathématiques'), lecon('b', 'Les fractions égales', 'Mathématiques')];
  const r = rattachementInterro({ categorie: 'Mathématiques', titre: 'fractions', lecons, fichierPoint: null, maintenant });
  assert.equal(r.meilleure.id, 'a');
  assert.deepEqual(r.recentes.map((l) => l.id), ['b']);
});

// Interro décrite (#345) : la consigne du premier tour, calculée par l'appli, sans Document source.
import { consigneInterroDecrite } from '../lib/interro.js';
import { OBJECTIFS_INTERRO_MAX } from '../lib/veille.js';
import { PHRASE_INTERRO_DECRITE } from '../public/interro-texte.js';

const contexte = {
  mots: 'les fractions et les angles', niveau: '5e primaire', categorie: 'Mathématiques', dateControle: '2026-12-18',
  notions: [{ notion: 'Les angles', attendu: 'mesurer un angle au rapporteur' }, { notion: 'Les fractions', attendu: null }],
  competences: ['Résoudre un problème'], lacunes: ['Les angles'],
  ideesFausses: [{ enonce: 'Combien font 1/2 + 1/3 ?', choisie: '2/5', fois: 2, page: '0001-page.html' }],
};

test('la consigne donne la mission, le contexte de la matière, la limite d’Objectifs et un Pré-test tiré du contexte', () => {
  const t = consigneInterroDecrite(contexte);
  assert.match(t, /Mission à écrire dans MISSION\.md : « préparer ton interro sur les fractions et les angles, comme on le voit en classe de 5e primaire, pour ton contrôle du 2026-12-18 »/);
  assert.match(t, /Les angles[^\n]*mesurer un angle au rapporteur/);
  assert.match(t, /Résoudre un problème/);
  assert.match(t, /Lacunes[^\n]*Les angles/);
  assert.match(t, /1\/2 \+ 1\/3[^\n]*2\/5/);
  assert.match(t, new RegExp(`3 ou ${OBJECTIFS_INTERRO_MAX} Objectifs au plus`));
  assert.match(t, /provisoires/);
  assert.doesNotMatch(t, /sources\//);
});

test('sans contexte connu, la consigne reste valable et ne nomme pas de blocs vides', () => {
  const t = consigneInterroDecrite({ mots: 'les volcans', niveau: '4e primaire', categorie: 'Sciences' });
  assert.match(t, /préparer ton interro sur les volcans, comme on le voit en classe de 4e primaire »/);
  assert.doesNotMatch(t, /Lacunes|Idées fausses|Bulletin|Point de la semaine/);
  assert.doesNotMatch(t, /contrôle du/);
});

test('la phrase fixe de l’appli', () => {
  assert.equal(PHRASE_INTERRO_DECRITE, "Je prépare ta leçon d'après ce que tu m'as dit. Ajoute la photo quand tu l'as, pour coller à ta classe.");
});

import { contexteInterro } from '../lib/interro.js';

test('le contexte de la matière : notions du Point avec leur attendu, compétences du dernier Bulletin, Lacunes, Idées fausses', () => {
  const listes = { 'Primaire 5': { Mathématiques: { attendus: [{ id: 'm1', texte: 'mesurer un angle' }] } } };
  const fichierPoint = { points: [{ semaine: '2026-W49', date: il(8), matieres: [
    { categorie: 'Mathématiques', notion: 'Les angles', etat: 'vu', attendu: 'm1' },
    { categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' },
    { categorie: 'Sciences', notion: 'Le vent', etat: 'vu' }] }] };
  const bulletins = { bulletins: [{ releve: { matieres: [{ categorie: 'Mathématiques', competences: [{ intitule: 'Résoudre un problème', appreciation: 'Acquis' }] }] } }] };
  const c = contexteInterro({ categorie: 'Mathématiques', fichierPoint, bulletins, listes, lecons: [], maintenant });
  assert.deepEqual(c.notions, [{ notion: 'Les angles', attendu: 'mesurer un angle' }, { notion: 'Les fractions', attendu: null }]);
  assert.deepEqual(c.competences, ['Résoudre un problème']);
  assert.deepEqual([c.lacunes, c.ideesFausses], [[], []]);
  assert.deepEqual(contexteInterro({ categorie: 'Histoire', maintenant }), { notions: [], competences: [], lacunes: [], ideesFausses: [] });
});
