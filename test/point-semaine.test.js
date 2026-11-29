import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  semaineDe, validerReperage, reponsesProposees, rattacher, confirmerPoint, pointAProposer, scoreDuPoint, pointsDe, consignePoint, consigneSondage,
  consignesReperage, absencesDesPoints, trancherDoute, lignesDuPoint,
} from '../lib/point-semaine.js';

test('Point avec veille (#250) : matière non soutenue sondée, questions de veille, rétention et reports notés', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: 'd', soutenir: ['Mathématiques'], sondees: ['Sciences'], reportees: ['FHGES'],
    retention: { Sciences: 'Les mélanges' },
    matieres: [
      { categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'm' },
      { categorie: 'Sciences', notion: 'États de la matière', etat: 'vu', lecon: 's' },
      { categorie: 'FHGES', notion: 'Cartes', etat: 'vu' },
    ],
  });
  const [m, s, h] = f.points[0].matieres;
  assert.equal(m.veille, undefined);
  assert.deepEqual(s, { categorie: 'Sciences', notion: 'États de la matière', questions: true, veille: true, lecon: 's', retention: 'Les mélanges' });
  assert.equal(h.questions, false);
  assert.deepEqual(f.points[0].reportees, ['FHGES']);
});

test('consigne du sondage : une question, deux de plus après une erreur, rétention, questions de veille sans le dire', () => {
  const c = consigneSondage({ categorie: 'Sciences', notion: 'États', nouvelle: false, retention: 'Les mélanges' });
  assert.match(c, /1 question/);
  assert.doesNotMatch(c, /2 questions de plus/);
  assert.match(c, /Les mélanges/);
  assert.match(c, /Banque de Questions/);
  assert.match(c, /Ne dis jamais/);
});

const CATS = ['Français', 'Mathématiques', 'Langue moderne', 'Sciences', 'Autre'];

test('semaine du lundi au dimanche (ISO), en heure locale', () => {
  assert.equal(semaineDe(new Date(2026, 10, 23, 8).getTime()), '2026-W48'); // lundi
  assert.equal(semaineDe(new Date(2026, 10, 29, 23).getTime()), '2026-W48'); // dimanche soir
  assert.equal(semaineDe(new Date(2026, 10, 30, 0, 1).getTime()), '2026-W49'); // lundi suivant
  assert.equal(semaineDe(new Date(2027, 0, 1, 12).getTime()), '2026-W53'); // vendredi 1er janvier 2027
});

test('repérage du journal : matière → notion, doute gardé, Catégorie hors liste en Autre, doublons écartés', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Mathématiques', notion: ' Les fractions ' },
    { categorie: 'Mathématiques', notion: 'les fractions' },
    { categorie: 'Langue moderne', notion: '', doute: 'Écriture illisible' },
    { categorie: 'Histoire', notion: 'Les Romains' },
    { categorie: 'Sciences' },
    'n’importe quoi',
  ] }, CATS);
  assert.deepEqual(r, { illisible: false, matieres: [
    { categorie: 'Mathématiques', notion: 'Les fractions' },
    { categorie: 'Langue moderne', notion: '', doute: 'Écriture illisible' },
    { categorie: 'Autre', notion: 'Les Romains' },
    { categorie: 'Sciences', notion: '', doute: 'Notion non lue' },
  ] });
});

test('journal illisible : rien n’est deviné', () => {
  assert.deepEqual(validerReperage({ illisible: true, matieres: [{ categorie: 'Sciences', notion: 'x' }] }, CATS), { illisible: true, matieres: [] });
  assert.deepEqual(validerReperage(null, CATS), { illisible: true, matieres: [] });
});

test('sans photo : Réponses proposées tirées des attendus du niveau, matière par matière', () => {
  const listes = { 'Secondaire 1': { Mathématiques: { attendus: [{ texte: 'Fractions' }, { texte: 'Nombres décimaux' }] } } };
  assert.deepEqual(reponsesProposees(listes, 'Secondaire 1', ['Mathématiques', 'Sciences']), [
    { categorie: 'Mathématiques', notions: ['Fractions', 'Nombres décimaux'] },
    { categorie: 'Sciences', notions: [] },
  ]);
});

const lecons = [
  { id: 'fractions', titre: 'Les fractions', sujet: 'fractions', categorie: 'Mathématiques' },
  { id: 'fractions-2', titre: 'Fractions égales', sujet: 'fractions équivalentes', categorie: 'Mathématiques' },
  { id: 'present', titre: 'Le présent en néerlandais', sujet: 'présent néerlandais', categorie: 'Langue moderne' },
  { id: 'fhges', titre: 'Lire une carte', sujet: 'Lire une carte', categorie: 'Autre', point: { categorie: 'FHGES' } },
  { id: 'rangee', titre: 'Les volcans', categorie: 'Sciences', archivee: '2026-01-01' },
];

test('rattachement : chapitre en cours → Leçon existante de la même Catégorie', () => {
  assert.deepEqual(rattacher({ categorie: 'Langue moderne', notion: 'Présent (néerlandais)' }, lecons), { statut: 'existante', lecon: 'present' });
});

test('rattachement : une Leçon ouverte par un Point garde la matière de la grille (FHGES), même rangée en « Autre »', () => {
  assert.deepEqual(rattacher({ categorie: 'FHGES', notion: 'Lire une carte (suite)' }, lecons), { statut: 'existante', lecon: 'fhges' });
  assert.deepEqual(rattacher({ categorie: 'Autre', notion: 'Lire une carte' }, lecons), { statut: 'nouvelle' });
});

test('rattachement : notion nouvelle → nouvelle Leçon, jamais une Leçon d’une autre matière ni une Leçon archivée', () => {
  assert.deepEqual(rattacher({ categorie: 'Mathématiques', notion: 'Le présent' }, lecons), { statut: 'nouvelle' });
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Les volcans' }, lecons), { statut: 'nouvelle' });
});

test('rattachement : notion ambiguë entre deux Leçons → on demande à l’Élève', () => {
  assert.deepEqual(rattacher({ categorie: 'Mathématiques', notion: 'Fractions' }, lecons), { statut: 'doute', lecons: ['fractions', 'fractions-2'] });
});

test('Point confirmé : enregistré par semaine et par matière ; questions seulement pour les Matières à soutenir', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: '2026-11-25T16:00:00.000Z', soutenir: ['Mathématiques'],
    matieres: [
      { categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'fractions' },
      { categorie: 'Français', notion: 'Le COD', etat: 'vu' },
      { categorie: 'Sciences', etat: 'rien' },
    ],
  });
  assert.deepEqual(pointsDe(f), [{ semaine: '2026-W48', date: '2026-11-25T16:00:00.000Z', matieres: [
    { categorie: 'Mathématiques', notion: 'Fractions', questions: true, lecon: 'fractions' },
    { categorie: 'Français', notion: 'Le COD', questions: false },
    { categorie: 'Sciences', notion: null, questions: false },
  ] }]);
  assert.equal(pointAProposer(f, '2026-W48'), false);
  assert.equal(pointAProposer(f, '2026-W49'), true, 'un Point manqué reste proposé la semaine suivante, sans retard');
  assert.equal(pointAProposer(null, '2026-W48'), true);
});

test('Point refait la même semaine : il remplace le précédent', () => {
  const avant = confirmerPoint(null, { semaine: '2026-W48', date: 'a', soutenir: [], matieres: [{ categorie: 'Français', notion: 'x', etat: 'vu' }] });
  const apres = confirmerPoint(avant, { semaine: '2026-W48', date: 'b', soutenir: [], matieres: [{ categorie: 'Français', notion: 'y', etat: 'vu' }] });
  assert.deepEqual(pointsDe(apres).map((p) => p.matieres[0].notion), ['y']);
});

test('score du Point : le premier quiz de la Leçon liée fait après le Point, hors Pré-test, et ses questions ratées', () => {
  const entree = { categorie: 'Mathématiques', notion: 'Fractions', questions: true, lecon: 'fractions' };
  const lecon = { scores: [
    { date: '2026-11-20T10:00:00.000Z', score: 100 },
    { date: '2026-11-25T16:05:00.000Z', score: 50, pretest: true },
    { date: '2026-11-25T16:10:00.000Z', score: 50, questions: [{ id: 'q1', juste: true }, { id: 'q2', juste: false }, { id: 'q3', juste: false }, { id: 'b', juste: false, bonus: true }] },
  ] };
  assert.deepEqual(scoreDuPoint(entree, '2026-11-25T16:00:00.000Z', lecon), { score: 50, ratees: 2 });
  assert.equal(scoreDuPoint(entree, '2026-11-26T00:00:00.000Z', lecon), null);
  assert.equal(scoreDuPoint({ ...entree, questions: false }, '2026-11-25T16:00:00.000Z', lecon), null);
});

test('consigne du Point : 3 ou 4 questions sur la notion, et une Leçon nouvelle rangée dans la Catégorie de la matière', () => {
  const nouvelle = consignePoint({ categorie: 'Mathématiques', notion: 'Fractions', nouvelle: true });
  assert.match(nouvelle, /3 ou 4 questions/);
  assert.match(nouvelle, /« Mathématiques »/);
  assert.match(nouvelle, /Fractions/);
  assert.doesNotMatch(consignePoint({ categorie: 'Mathématiques', notion: 'Fractions', nouvelle: false }), /lesson\.json/);
});

test('repérage (#268) : créneaux d’origine nettoyés (lundi à vendredi, Périodes 1 à 12, triées, sans doublon)', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Français', notion: 'La concordance des temps', creneaux: [
      { jour: 'Mardi', periodes: [4, 3] }, { jour: 'mercredi', periodes: [3, 4, 3] }, { jour: 'samedi', periodes: [1] },
      { jour: 'jeudi', periodes: [0, 13, 'x'] }, { jour: 'Vendredi', periodes: [2.5, 7] }, 'n’importe quoi'] },
    { categorie: 'Sciences', notion: 'Les mélanges', creneaux: 'mardi 1-2' },
  ] }, CATS);
  assert.deepEqual(r.matieres, [
    { categorie: 'Français', notion: 'La concordance des temps', creneaux: [
      { jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }, { jour: 'vendredi', periodes: [7] }] },
    { categorie: 'Sciences', notion: 'Les mélanges' },
  ]);
});

test('repérage (#268) : les créneaux se rangent dans l’ordre de la semaine', () => {
  const r = validerReperage({ matieres: [{ categorie: 'Mathématiques', notion: 'Données', creneaux: [
    { jour: 'jeudi', periodes: [3, 4] }, { jour: 'lundi', periodes: [7, 8] }, { jour: 'lundi', periodes: [1] }] }] }, CATS);
  assert.deepEqual(r.matieres[0].creneaux, [{ jour: 'lundi', periodes: [1] }, { jour: 'lundi', periodes: [7, 8] }, { jour: 'jeudi', periodes: [3, 4] }]);
});

test('repérage (#268) : « pas un cours » ne crée aucune matière ; une absence est relevée, avec ou sans Périodes', () => {
  const r = validerReperage({
    matieres: [
      { categorie: 'Autre', notion: 'Absent', creneaux: [{ jour: 'vendredi', periodes: [1, 2] }] },
      { categorie: 'Autre', notion: 'Gestion de classe' },
      { categorie: 'Autre', notion: 'Auto-évaluation + remise du bulletin', creneaux: [{ jour: 'vendredi', periodes: [7, 8] }] },
      { categorie: 'Autre', notion: 'Communications' },
      { categorie: 'Français', notion: 'Évaluation de la concordance' },
    ],
    absences: [{ jour: 'Jeudi', periodes: [] }, { jour: 'vendredi', periodes: [2, 1] }, { jour: 'dimanche' }, null],
  }, CATS);
  assert.deepEqual(r, { illisible: false,
    matieres: [{ categorie: 'Français', notion: 'Évaluation de la concordance' }],
    absences: [{ jour: 'jeudi', periodes: [] }, { jour: 'vendredi', periodes: [1, 2] }] });
});

test('repérage (#268) : une seule absence, rien d’autre de lisible : le journal n’est pas illisible', () => {
  assert.deepEqual(validerReperage({ matieres: [], absences: [{ jour: 'lundi', periodes: [3] }] }, CATS),
    { illisible: false, matieres: [], absences: [{ jour: 'lundi', periodes: [3] }] });
});

test('consigne du repérage (#268) : créneaux d’origine par matière, accolade sur plusieurs Périodes, absences, cases qui ne sont pas un cours', () => {
  const c = consignesReperage({ niveau: 'Secondaire 1' }, CATS);
  assert.match(c, /"creneaux"/);
  assert.match(c, /"absences"/);
  assert.match(c, /accolade/);
  assert.match(c, /gestion de classe/);
  assert.match(c, /remise du bulletin/);
  assert.match(c, /une seule ligne par Catégorie/i);
  // Doute sur la matière (#269) : l'agent ne tranche pas, il liste le créneau, le contenu et 2 Catégories au plus.
  assert.match(c, /"doutesMatiere"/);
  assert.match(c, /ne tranche pas/i);
  assert.match(c, /2 au plus/);
});

test('Point confirmé (#268) : garde les créneaux de chaque matière et les absences de la semaine ; sans eux, rien de plus', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: 'd', soutenir: [],
    absences: [{ jour: 'vendredi', periodes: [1, 2] }, { jour: 'samedi', periodes: [1] }],
    matieres: [
      { categorie: 'Français', notion: 'La concordance', etat: 'vu', creneaux: [{ jour: 'mardi', periodes: [3, 4] }, { jour: 'dimanche', periodes: [1] }] },
      { categorie: 'Sciences', etat: 'rien', creneaux: [] },
    ],
  });
  assert.deepEqual(pointsDe(f)[0], { semaine: '2026-W48', date: 'd', absences: [{ jour: 'vendredi', periodes: [1, 2] }], matieres: [
    { categorie: 'Français', notion: 'La concordance', questions: false, creneaux: [{ jour: 'mardi', periodes: [3, 4] }] },
    { categorie: 'Sciences', notion: null, questions: false },
  ] });
});

test('absences des Points (#268) : semaine par semaine, la plus récente d’abord ; un Point ancien ou sans absence n’en donne pas', () => {
  const points = [
    { semaine: '2026-W47', date: 'a', matieres: [], absences: [{ jour: 'lundi', periodes: [] }] },
    { semaine: '2026-W46', date: 'b', matieres: [] },
    { semaine: '2026-W48', date: 'c', matieres: [], absences: [{ jour: 'vendredi', periodes: [1, 2] }] },
  ];
  assert.deepEqual(absencesDesPoints(points), [
    { semaine: '2026-W48', absences: [{ jour: 'vendredi', periodes: [1, 2] }] },
    { semaine: '2026-W47', absences: [{ jour: 'lundi', periodes: [] }] },
  ]);
});

test('repérage (#268) : toujours une ligne par Catégorie, ses créneaux réunis, la première notion lue gardée', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Français', notion: '', doute: 'Écriture illisible', creneaux: [{ jour: 'lundi', periodes: [1, 2] }] },
    { categorie: 'Français', notion: 'La concordance', creneaux: [{ jour: 'mardi', periodes: [3, 4] }] },
    { categorie: 'Français', notion: 'La concordance des temps', creneaux: [{ jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }] },
  ] }, CATS);
  assert.deepEqual(r.matieres, [{ categorie: 'Français', notion: 'La concordance', creneaux: [
    { jour: 'lundi', periodes: [1, 2] }, { jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }] }]);
});

// Doute sur la matière (#269) : l'agent ne tranche pas, l'Élève choisit.
test('doute sur la matière : créneau, contenu et 1 ou 2 Catégories de la liste ; une Catégorie hors liste écartée', () => {
  const r = validerReperage({
    matieres: [{ categorie: 'Français', notion: 'La concordance', creneaux: [{ jour: 'mardi', periodes: [3, 4] }] }],
    doutesMatiere: [
      { creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: '  Film ', categories: ['Sciences', 'Astrologie', 'Français', 'Mathématiques'] },
      { creneau: { jour: 'mardi', periodes: [7, 8] }, contenu: 'Retour éval', categories: ['Mathématiques'] },
      { creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Doublon', categories: ['Sciences'] },
      { creneau: { jour: 'jeudi', periodes: [5] }, contenu: 'Plongée', categories: ['Astrologie'] },
      { contenu: 'Madame Doubtfire', categories: ['Français', 'Autre'] },
      { creneau: { jour: 'vendredi', periodes: [7] }, contenu: 'Remise du bulletin', categories: ['Français'] },
      { creneau: { jour: 'vendredi', periodes: [1, 2] }, contenu: 'Absent', categories: ['Français'] },
      { creneau: { jour: 'lundi', periodes: [1] }, contenu: '', categories: ['Français'] },
    ],
  }, CATS);
  assert.deepEqual(r.doutesMatiere, [
    { creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Film', categories: ['Sciences', 'Français'] },
    { creneau: { jour: 'mardi', periodes: [7, 8] }, contenu: 'Retour éval', categories: ['Mathématiques'] },
    { creneau: { jour: 'jeudi', periodes: [5] }, contenu: 'Plongée', categories: [] },
    { contenu: 'Madame Doubtfire', categories: ['Français', 'Autre'] },
  ]);
  assert.deepEqual(r.absences, [{ jour: 'vendredi', periodes: [1, 2] }], '« Absent » reste une absence, pas un doute');
  assert.equal(r.matieres.length, 1);
});

test('doute sur la matière seul lisible : le repérage n’est pas illisible ; sans doute, aucun champ', () => {
  const seul = validerReperage({ doutesMatiere: [{ creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Film', categories: ['Sciences'] }] }, CATS);
  assert.equal(seul.illisible, false);
  assert.deepEqual(seul.matieres, []);
  assert.equal(seul.doutesMatiere.length, 1);
  const sans = validerReperage({ matieres: [{ categorie: 'Français', notion: 'Le COD' }] }, CATS);
  assert.deepEqual(sans, { illisible: false, matieres: [{ categorie: 'Français', notion: 'Le COD' }] });
});

const LUES = [
  { categorie: 'Sciences', notion: 'Les circuits', creneaux: [{ jour: 'lundi', periodes: [3] }] },
  { categorie: 'Mathématiques', notion: '', doute: 'Notion non lue', creneaux: [{ jour: 'lundi', periodes: [7, 8] }] },
];
const FILM = { creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Film', categories: ['Sciences', 'Cours philosophiques'] };
const LED = { creneau: { jour: 'mardi', periodes: [5, 6] }, contenu: 'Branchement de led', categories: ['Formation manuelle'] };
const RETOUR = { creneau: { jour: 'mardi', periodes: [7, 8] }, contenu: 'Retour éval', categories: ['Mathématiques'] };

test('doute tranché : le créneau rejoint la ligne de sa Catégorie, qui garde sa notion, ou crée la ligne', () => {
  const dejaLa = trancherDoute(LUES, FILM, 'Sciences');
  assert.deepEqual(dejaLa[0], { categorie: 'Sciences', notion: 'Les circuits', creneaux: [{ jour: 'lundi', periodes: [3] }, { jour: 'mardi', periodes: [1, 2] }] });
  assert.equal(dejaLa.length, 2, 'toujours une ligne par Catégorie');
  const nouvelle = trancherDoute(LUES, LED, 'Formation manuelle');
  assert.deepEqual(nouvelle.at(-1), { categorie: 'Formation manuelle', notion: 'Branchement de led', creneaux: [{ jour: 'mardi', periodes: [5, 6] }] });
  // Ligne sans notion lue : le contenu tranché lui en donne une, que l'Élève confirme.
  assert.deepEqual(trancherDoute(LUES, RETOUR, 'Mathématiques')[1],
    { categorie: 'Mathématiques', notion: 'Retour éval', creneaux: [{ jour: 'lundi', periodes: [7, 8] }, { jour: 'mardi', periodes: [7, 8] }] });
  assert.equal(trancherDoute(LUES, FILM, null), LUES, '« Pas un cours » : rien ne change');
  assert.deepEqual(LUES[0].creneaux, [{ jour: 'lundi', periodes: [3] }], 'les lignes lues ne sont pas modifiées');
});

test('lignes du Point : doutes tranchés dans l’ordre, les ouverts comptés ; changer d’avis refait les lignes', () => {
  const doutes = [FILM, LED, RETOUR];
  const ouvert = lignesDuPoint(LUES, doutes, [undefined, 'Formation manuelle', null]);
  assert.deepEqual(ouvert.ouverts, [0]);
  assert.deepEqual(ouvert.matieres.map((m) => m.categorie), ['Sciences', 'Mathématiques', 'Formation manuelle']);
  const autreAvis = lignesDuPoint(LUES, doutes, ['Cours philosophiques', 'Sciences', null]);
  assert.deepEqual(autreAvis.ouverts, []);
  assert.deepEqual(autreAvis.matieres.map((m) => [m.categorie, m.notion, m.creneaux.length]),
    [['Sciences', 'Les circuits', 2], ['Mathématiques', '', 1], ['Cours philosophiques', 'Film', 1]]);
  // « Pas un cours » ne laisse aucune trace dans le Point enregistré.
  const f = confirmerPoint(null, { semaine: '2026-W48', date: 'd', matieres: autreAvis.matieres.map((m) => ({ ...m, etat: 'vu', notion: m.notion || 'X' })) });
  assert.equal(JSON.stringify(f).includes('Retour éval'), false);
  assert.deepEqual(f.points[0].matieres[1].creneaux, [{ jour: 'lundi', periodes: [7, 8] }]);
});
