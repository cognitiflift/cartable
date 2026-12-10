import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recompensesDeLEleve, totauxRecompenses, etoileObjectifARecevoir, totalBonnesARecevoir, etoilesDeRevisionDuJour, ajustementsEtoiles, validerAjustementEtoiles } from '../lib/recompenses.js';

// Dates en heure locale : les jours de l'Élève sont ceux de sa machine (voir lib/jour.js).
const a = (jour, heure = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, heure).getTime(); };
const iso = (jour, heure) => new Date(a(jour, heure)).toISOString();
const lecon = (champs = {}) => ({ id: 'l', mode: 'libre', categorie: 'Sciences', terminee: null, objectifs: [], scores: [], questions: [], ...champs });
const reussi = (jour, page, champs = {}) => ({ score: 90, date: iso(jour), page, ...champs });
const fusee = { reussies: 2, total: 3 };

test('Totaux de l\'Élève : Étoiles des Leçons (pages en Leçon libre, 3 nommées en révision) et des Révisions du jour, Fusées de toutes les Leçons', () => {
  const libre = lecon({ scores: [
    reussi('2026-10-01', 'p1', { bonus: fusee }),
    reussi('2026-10-02', 'p1', { bonus: fusee }), // page déjà récompensée
    reussi('2026-10-02', 'p2'),
    { score: 40, date: iso('2026-10-03'), page: 'p3' },
    reussi('2026-10-04', 'p4', { pretest: true, bonus: fusee }), // Pré-test : rien
  ] });
  const revision = lecon({ id: 'r', mode: 'revision', terminee: iso('2026-10-08'), scores: [
    reussi('2026-10-05', 'q1'),
    reussi('2026-10-06', 'q2', { bonus: fusee }),
    reussi('2026-10-08', 'q3', { defi: true }),
  ] });
  const revisions = { questions: [{ journal: [{ date: iso('2026-10-07'), juste: false, origine: 'revision' }] }], scores: [], mode: 'libre' };
  const contexte = { lecons: [libre, revision, revisions], evenements: [], maintenant: a('2026-10-20') };
  assert.deepEqual(totauxRecompenses(contexte), { etoiles: 6, fusees: 2, solde: 6 });
  assert.deepEqual(recompensesDeLEleve(contexte), {
    etoiles: ['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08'],
    fusees: ['2026-10-01', '2026-10-06'],
  });
});

test('Étoile de l\'Objectif du jour (#243) : une au plus par jour, en plus de celle de la Révision du jour menée jusqu\'au bout', () => {
  const evenements = [
    { type: 'revision-terminee', date: iso('2026-11-02', 16) },
    { type: 'objectif-atteint', date: iso('2026-11-02', 16) },
    { type: 'objectif-atteint', date: iso('2026-11-02', 18) }, // le même jour : pas de deuxième Étoile
    { type: 'objectif-atteint', date: iso('2026-11-03', 17) },
  ];
  const contexte = { lecons: [], evenements, maintenant: a('2026-11-03') };
  assert.deepEqual(recompensesDeLEleve(contexte).etoiles, ['2026-11-02', '2026-11-02', '2026-11-03']);
  assert.equal(etoileObjectifARecevoir(evenements, a('2026-11-03', 20)), false);
  assert.equal(etoileObjectifARecevoir(evenements, a('2026-11-04', 9)), true);
});

test('Étoile des bonnes réponses en révision : une toutes les 10 bonnes réponses du jour, due au multiple de 10 pas encore noté', () => {
  const justes = (n, jour = '2026-11-03', juste = true) => Array.from({ length: n }, () => ({ date: iso(jour, 10), juste, origine: 'revision' }));
  const maintenant = a('2026-11-03', 18);
  const neuf = [{ questions: [{ journal: [...justes(5), ...justes(3, '2026-11-03', false)] }] }, { questions: [{ journal: justes(4) }] }];
  assert.equal(totalBonnesARecevoir(neuf, [], maintenant), null, '9 bonnes réponses : pas encore');
  const dix = [{ questions: [{ journal: [...justes(10), ...justes(6, '2026-11-02')] }] }];
  assert.equal(totalBonnesARecevoir(dix, [], maintenant), 10, 'seules celles du jour comptent');
  assert.equal(totalBonnesARecevoir(dix, [{ type: 'bonnes-reponses', date: iso('2026-11-03', 10), total: 10 }], maintenant), null, 'déjà notée');
  assert.equal(totalBonnesARecevoir(dix, [{ type: 'bonnes-reponses', date: iso('2026-11-02', 10), total: 10 }], maintenant), 10, 'notée un autre jour');
  const evenements = [
    { type: 'cinq-bonnes', date: iso('2026-11-02', 10), total: 5 }, { type: 'cinq-bonnes', date: iso('2026-11-02', 10), total: 5 },
    { type: 'bonnes-reponses', date: iso('2026-11-03', 10), total: 10 }, { type: 'bonnes-reponses', date: iso('2026-11-03', 11), total: 10 },
    { type: 'bonnes-reponses', date: iso('2026-11-04', 9), total: 10 },
  ];
  assert.deepEqual(recompensesDeLEleve({ lecons: [], evenements, maintenant: a('2026-11-04') }).etoiles, ['2026-11-02', '2026-11-03', '2026-11-04'], 'anciennes `cinq-bonnes` gardées, un total une fois par jour');
});

test('Étoiles de révision : 2 au plus par jour, la série terminée et les bonnes réponses ensemble', () => {
  const maintenant = a('2026-11-03', 18);
  const vingt = [{ questions: [{ journal: Array.from({ length: 20 }, () => ({ date: iso('2026-11-03', 10), juste: true, origine: 'revision' })) }] }];
  const serie = { type: 'revision-terminee', date: iso('2026-11-03', 9) };
  const dix = { type: 'bonnes-reponses', date: iso('2026-11-03', 10), total: 10 };
  assert.equal(etoilesDeRevisionDuJour([serie, dix], maintenant), 2);
  assert.equal(totalBonnesARecevoir(vingt, [serie, dix], maintenant), null, 'série + 10 bonnes : plafond atteint');
  assert.equal(totalBonnesARecevoir(vingt, [dix], maintenant), 20, 'sans série : la 2e Étoile vient des 20 bonnes');
  assert.equal(etoilesDeRevisionDuJour([{ ...serie, etoile: false }, dix], maintenant), 1, 'une série sans Étoile ne compte pas');
  assert.equal(etoilesDeRevisionDuJour([serie, dix], a('2026-11-04', 9)), 0, 'un autre jour');
  // Une série terminée sans Étoile (plafond) ne rapporte rien, mais compte toujours comme Révision du jour menée au bout.
  const contexte = { lecons: [], evenements: [{ ...serie, etoile: false }, dix, { type: 'bonnes-reponses', date: iso('2026-11-03', 11), total: 20 }], maintenant };
  assert.deepEqual(recompensesDeLEleve(contexte).etoiles, ['2026-11-03', '2026-11-03']);
});

test('Ajustements du parent : le solde d\'Étoiles les compte, mais les Étoiles gagnées (et les Badges qui en dépendent) ne bougent pas', () => {
  const libre = lecon({ scores: [reussi('2026-10-01', 'p1'), reussi('2026-10-02', 'p2')] });
  const evenements = [
    { type: 'etoiles-ajustees', date: iso('2026-10-05'), delta: 10, commentaire: 'A aidé sa sœur' },
    { type: 'etoiles-ajustees', date: iso('2026-10-06'), delta: -4, commentaire: 'Cinéma' },
    { type: 'etoiles-ajustees', date: 'pas une date', delta: 100, commentaire: 'illisible' },
    { type: 'etoiles-ajustees', date: iso('2026-10-07'), delta: 0, commentaire: 'nul' },
    { type: 'etoiles-ajustees', date: iso('2026-10-07'), delta: 1.5, commentaire: 'pas entier' },
  ];
  const contexte = { lecons: [libre], evenements, maintenant: a('2026-10-20') };
  assert.deepEqual(totauxRecompenses(contexte), { etoiles: 2, fusees: 0, solde: 8 });
  assert.deepEqual(recompensesDeLEleve(contexte).etoiles, ['2026-10-01', '2026-10-02']);
  assert.deepEqual(ajustementsEtoiles(evenements), [
    { date: iso('2026-10-06'), delta: -4, commentaire: 'Cinéma' },
    { date: iso('2026-10-05'), delta: 10, commentaire: 'A aidé sa sœur' },
  ]);
});

test('Ajustement d\'Étoiles du parent : entier non nul, commentaire obligatoire, jamais sous zéro', () => {
  assert.deepEqual(validerAjustementEtoiles({ delta: 5, commentaire: '  Bravo  ' }, 0), { delta: 5, commentaire: 'Bravo' });
  assert.deepEqual(validerAjustementEtoiles({ delta: -5, commentaire: 'Cinéma' }, 5), { delta: -5, commentaire: 'Cinéma' });
  const refus = (corps, solde) => assert.throws(() => validerAjustementEtoiles(corps, solde), (e) => e.status === 400, JSON.stringify(corps));
  refus({ delta: 0, commentaire: 'x' }, 5);
  refus({ delta: 1.5, commentaire: 'x' }, 5);
  refus({ delta: '3', commentaire: 'x' }, 5);
  refus({ delta: 1001, commentaire: 'x' }, 5);
  refus({ delta: 3, commentaire: '   ' }, 5);
  refus({ delta: 3 }, 5);
  refus({ delta: 3, commentaire: 'x'.repeat(201) }, 5);
  refus({ delta: -6, commentaire: 'Cinéma' }, 5); // plus que le solde
});
