// Bilan (#245) : choix des attendus par Niveau de scolarité, attendus ratés devenus Objectifs, Bilans à proposer.
// Listes fictives, sauf le dernier test qui lit les vraies listes du dépôt (attendus/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { GRILLE_TRONC_COMMUN } from '../lib/store.js';
import { niveauxDuBilan, attendusDuBilan, attendusRates, objectifsDuBilan, bilansAProposer, perimetreDuBilan, estBilanDeMatiere, bilansDeLaMatiere, lireAttendus, consignesBilan, consigneSuiteBilan } from '../lib/bilan.js';

const src = { id: 'ref', titre: 'Référentiel', url: 'https://example.org/ref.pdf' };
const listes = {
  'Primaire 6': { Mathématiques: { sources: [src], attendus: [{ texte: 'Diviser un décimal par un naturel', source: { id: 'ref', page: 95 } }] } },
  'Secondaire 1': { Mathématiques: { sources: [src], attendus: [{ texte: 'Calculer avec des nombres relatifs', source: { id: 'ref', page: 110 } }, { texte: 'Résoudre une équation du premier degré', source: { id: 'ref', page: 112 } }] } },
};

test('niveaux du Bilan : le niveau d’avant (prérequis) puis le sien ; la S1 commence par la fin du primaire', () => {
  assert.deepEqual(niveauxDuBilan('Secondaire 1'), ['Primaire 6', 'Secondaire 1']);
  assert.deepEqual(niveauxDuBilan('Primaire 4'), ['Primaire 3', 'Primaire 4']);
  assert.deepEqual(niveauxDuBilan('Primaire 1'), ['Primaire 1']);
  assert.deepEqual(niveauxDuBilan('Autre'), []);
});

test('Prérequis acquis : seul le niveau de l’Élève, le niveau d’avant sort du Bilan', () => {
  assert.deepEqual(niveauxDuBilan('Secondaire 1', { prerequisAcquis: true }), ['Secondaire 1']);
  assert.deepEqual(niveauxDuBilan('Primaire 1', { prerequisAcquis: true }), ['Primaire 1']);
  assert.deepEqual(niveauxDuBilan('Autre', { prerequisAcquis: true }), []);
  assert.deepEqual(niveauxDuBilan('Secondaire 1', { prerequisAcquis: false }), ['Primaire 6', 'Secondaire 1']);
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques', null, { prerequisAcquis: true });
  assert.deepEqual(attendus.map((a) => [a.niveau, a.prerequis, a.texte]), [
    ['Secondaire 1', false, 'Calculer avec des nombres relatifs'],
    ['Secondaire 1', false, 'Résoudre une équation du premier degré'],
  ]);
});

test('attendus d’un Élève de S1 : prérequis de 6e primaire d’abord, puis ceux de S1, chacun avec sa source', () => {
  const { attendus, repli } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  assert.equal(repli, false);
  assert.deepEqual(attendus.map((a) => [a.niveau, a.prerequis, a.texte]), [
    ['Primaire 6', true, 'Diviser un décimal par un naturel'],
    ['Secondaire 1', false, 'Calculer avec des nombres relatifs'],
    ['Secondaire 1', false, 'Résoudre une équation du premier degré'],
  ]);
  assert.deepEqual(attendus[0].source, { id: 'ref', page: 95, titre: 'Référentiel', url: 'https://example.org/ref.pdf' });
});

test('niveau sans liste : repli sur le relevé du bulletin seul', () => {
  assert.equal(attendusDuBilan(listes, 'Secondaire 2', 'Mathématiques').repli, true);
  assert.equal(attendusDuBilan(listes, 'Secondaire 1', 'FHGES').repli, true);
  assert.deepEqual(attendusDuBilan(listes, 'Secondaire 2', 'Mathématiques').attendus.map((a) => a.texte), ['Calculer avec des nombres relatifs', 'Résoudre une équation du premier degré']);
});

test('attendus ratés : ceux dont la question (id a<n>) est fausse ; un attendu non interrogé n’est pas raté', () => {
  const questions = [
    { id: 'a1', juste: true }, { id: 'a2', juste: false }, { id: 'a2-b', juste: true }, { id: 'x', juste: false }, { id: 'a3', juste: false, bonus: true },
  ];
  assert.deepEqual(attendusRates(3, questions), [2]);
});

test('Objectifs du Bilan : les textes des attendus ratés, dans l’ordre', () => {
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  assert.deepEqual(objectifsDuBilan(attendus, [3, 1]), ['Diviser un décimal par un naturel', 'Résoudre une équation du premier degré']);
});

test('Bilans à proposer : une Matière à soutenir sans Leçon Bilan', () => {
  const lecons = [{ bilan: { categorie: 'Français' } }, { mode: 'libre' }];
  assert.deepEqual(bilansAProposer(['Français', 'Mathématiques'], lecons), ['Mathématiques']);
});

test('Bilans à proposer : un Bilan d’épreuve ne compte pas comme Bilan de la matière', () => {
  const lecons = [{ bilan: { categorie: 'Français', epreuve: 'ceb-2027' } }, { bilan: { categorie: 'Mathématiques', perimetre: 'matiere' } }];
  assert.deepEqual(bilansAProposer(['Français', 'Mathématiques'], lecons), ['Français']);
});

test('périmètre d’un Bilan : lu tel quel, ou déduit de l’épreuve pour un ancien Bilan', () => {
  assert.equal(perimetreDuBilan({ categorie: 'Français', perimetre: 'theme', theme: 'Verbes' }), 'theme');
  assert.equal(perimetreDuBilan({ categorie: 'Français', perimetre: 'matiere' }), 'matiere');
  assert.equal(perimetreDuBilan({ categorie: 'Français' }), 'matiere');
  assert.equal(perimetreDuBilan({ categorie: 'Français', epreuve: 'ceb-2027' }), 'epreuve');
  assert.equal(perimetreDuBilan({ categorie: 'Français', perimetre: 'epreuve', epreuve: 'ceb-2027' }), 'epreuve');
  assert.equal(estBilanDeMatiere({ bilan: { categorie: 'Français' } }), true);
  assert.equal(estBilanDeMatiere({ bilan: { categorie: 'Français', epreuve: 'x' } }), false);
  assert.equal(estBilanDeMatiere({ mode: 'libre' }), false);
});

test('consignes du Bilan : liste numérotée, ids a<n>, et repli sur le bulletin dit au prof', () => {
  const matiere = { competences: [{ intitule: 'Fractions', appreciation: 'Non acquis' }] };
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques', matiere);
  const c = consignesBilan({ categorie: 'Mathématiques', niveau: 'Secondaire 1', attendus, repli: false, matiere });
  assert.match(c, /1\. Diviser un décimal par un naturel \(prérequis, Primaire 6\)/);
  assert.match(c, /4\. Fractions \(bulletin : Non acquis\)/);
  assert.match(c, /"a1-1"/, 'peu d’attendus : plusieurs questions chacun');
  const longue = Array.from({ length: 8 }, (_, i) => ({ texte: `Attendu ${i + 1}`, niveau: 'Secondaire 1', prerequis: false }));
  assert.match(consignesBilan({ categorie: 'Mathématiques', niveau: 'Secondaire 1', attendus: longue, repli: false, matiere: null }), /"a1", "a2"/);
  assert.match(consignesBilan({ categorie: 'FHGES', niveau: 'Secondaire 1', attendus: [], repli: true, matiere: null }), /bulletin/);
});

test('suite du Bilan : après le quiz, le prof reçoit les attendus ratés comme Objectifs à écrire', () => {
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  const c = consigneSuiteBilan({ bilan: { attendus, rates: [2] }, objectifs: [] });
  assert.match(c, /"objectifs": \["Calculer avec des nombres relatifs"\]/);
  assert.match(c, /exemple résolu/);
  assert.equal(consigneSuiteBilan({ bilan: { attendus, rates: [2] }, objectifs: [{ texte: 'x' }] }), null);
  assert.equal(consigneSuiteBilan({ bilan: { attendus }, objectifs: [] }), null);
  assert.match(consigneSuiteBilan({ bilan: { attendus, rates: [] }, objectifs: [] }), /aucun attendu raté/i);
});

test('listes du dépôt : 6e primaire et S1 remplies pour chaque matière de la grille du tronc commun, chaque attendu avec une source connue', async () => {
  const vraies = await lireAttendus(path.resolve('attendus'));
  for (const niveau of ['Primaire 6', 'Secondaire 1']) {
    for (const categorie of GRILLE_TRONC_COMMUN.filter((c) => c !== 'Autre')) {
      const liste = vraies[niveau]?.[categorie];
      assert.ok(liste?.attendus.length >= 5, `${niveau} ${categorie}`);
      const ids = new Set(liste.sources.map((s) => s.id));
      for (const a of liste.attendus) assert.ok(ids.has(a.source.id) && a.source.page, a.texte);
    }
  }
});

// Bulletin de Milo (S1, 2026) : FHGES sans liste d'attendus, une compétence NA et une non évaluée.
const fhges = { categorie: 'FHGES', competences: [
  { intitule: 'Restituer des savoirs (les éléments de la carte)', appreciation: 'NA' },
  { intitule: 'Manipuler l’atlas géographique', appreciation: 'ECA' },
  { intitule: 'Distinguer le hardware du software', appreciation: 'NE' },
], remarques: 'Limiter les bavardages.' };

test('compétences en échec du bulletin : des attendus du Bilan comme les autres, après ceux de la liste ; jamais une « Non évalué »', () => {
  const { attendus, repli } = attendusDuBilan(listes, 'Secondaire 1', 'FHGES', fhges);
  assert.equal(repli, true);
  assert.deepEqual(attendus.map((a) => [a.texte, a.niveau, a.prerequis, a.bulletin]), [
    ['Restituer des savoirs (les éléments de la carte)', 'Secondaire 1', false, 'NA'],
    ['Manipuler l’atlas géographique', 'Secondaire 1', false, 'ECA'],
  ]);
  const maths = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques', { competences: [{ intitule: 'Fractions', appreciation: 'NA' }] }).attendus;
  assert.deepEqual(maths.map((a) => a.texte), ['Diviser un décimal par un naturel', 'Calculer avec des nombres relatifs', 'Résoudre une équation du premier degré', 'Fractions']);
});

test('Bilan en repli : les compétences du bulletin sont numérotées a<n>, plusieurs questions chacune, et leurs ratés deviennent les Objectifs', () => {
  const { attendus, repli } = attendusDuBilan(listes, 'Secondaire 1', 'FHGES', fhges);
  const c = consignesBilan({ categorie: 'FHGES', niveau: 'Secondaire 1', attendus, repli, matiere: fhges });
  assert.match(c, /1\. Restituer des savoirs \(les éléments de la carte\) \(bulletin : NA\)/);
  assert.match(c, /"a1-1"/);
  assert.match(c, /niveau Secondaire 1/);
  assert.match(c, /Limiter les bavardages/);
  const rates = attendusRates(attendus.length, [{ id: 'a1-1', juste: true }, { id: 'a1-2', juste: false }, { id: 'a2-1', juste: true }]);
  assert.deepEqual(rates, [1]);
  assert.match(consigneSuiteBilan({ bilan: { attendus, rates }, objectifs: [] }), /"objectifs": \["Restituer des savoirs \(les éléments de la carte\)"\]/);
});

test('Bilans d’une matière : tous les périmètres, du plus récent au plus ancien, avec « à travailler sur » ou « en cours »', () => {
  const bilan = (extra) => ({ categorie: 'Sciences', attendus: [{}, {}, {}], ...extra });
  const lecons = [
    { id: 'a', creee: '2026-11-02T10:00:00.000Z', bilan: bilan({ rates: [1, 3] }) },
    { id: 'b', creee: '2026-11-20T10:00:00.000Z', bilan: bilan({ perimetre: 'theme', theme: 'Le vivant' }) },
    { id: 'c', creee: '2026-11-10T10:00:00.000Z', bilan: bilan({ perimetre: 'epreuve', epreuve: 'ceb-2027', rates: [] }) },
    { id: 'd', creee: '2026-11-15T10:00:00.000Z', bilan: bilan({ categorie: 'Français', rates: [1] }) },
    { id: 'e', creee: '2026-11-25T10:00:00.000Z', sujet: 'Pas un Bilan' },
  ];
  const liste = bilansDeLaMatiere(lecons, 'Sciences');
  assert.deepEqual(liste.map((b) => b.lecon), ['b', 'c', 'a']);
  assert.deepEqual(liste[0], { lecon: 'b', date: '2026-11-20', perimetre: 'theme', theme: 'Le vivant', fait: false, aTravailler: 0, sur: 3 });
  assert.deepEqual([liste[1].perimetre, liste[1].fait, liste[1].aTravailler], ['epreuve', true, 0]);
  assert.deepEqual([liste[2].perimetre, liste[2].fait, liste[2].aTravailler, liste[2].sur], ['matiere', true, 2, 3]);
  assert.deepEqual(bilansDeLaMatiere(lecons, 'Histoire'), []);
});
