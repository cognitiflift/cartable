import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  semaineDe, validerReperage, reponsesProposees, rattacher, confirmerPoint, pointAProposer, pointsDe,
  consignesReperage, absencesDesPoints, trancherDoute, lignesDuPoint, doutesOuverts, attenduDeLaNotion, marquerPreparation, diagnosticsDuPoint, diagnosticDeNotion,
} from '../lib/point-semaine.js';

test('Point avec veille (#250) : matière non soutenue marquée veille, rétention notée, plus de questions ni de reportées', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: 'd', soutenir: ['Mathématiques'],
    retention: { Sciences: 'Les mélanges' },
    matieres: [
      { categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'm' },
      { categorie: 'Sciences', notion: 'États de la matière', etat: 'vu', lecon: 's' },
      { categorie: 'FHGES', notion: 'Cartes', etat: 'vu' },
    ],
  });
  const [m, s, h] = f.points[0].matieres;
  assert.equal(m.veille, undefined);
  assert.deepEqual(s, { categorie: 'Sciences', notion: 'États de la matière', veille: true, lecon: 's', preparation: 'en-cours', retention: 'Les mélanges' });
  assert.equal(h.veille, true);
  assert.equal(f.points[0].reportees, undefined);
});

test('questions du Point (#292) : toute matière vue a sa Leçon et une préparation ; prête ou non testée une fois le tour fini', () => {
  const f = confirmerPoint(null, { semaine: '2026-W48', date: 'd', soutenir: [], matieres: [{ categorie: 'Français', notion: 'Le COD', etat: 'vu', lecon: 'cod' }] });
  assert.deepEqual(pointsDe(f)[0].matieres[0], { categorie: 'Français', notion: 'Le COD', veille: true, lecon: 'cod', preparation: 'en-cours' });
  assert.equal(pointsDe(marquerPreparation(f, '2026-W48', 'Français', 'non-testee'))[0].matieres[0].preparation, 'non-testee');
  assert.deepEqual(diagnosticsDuPoint(pointsDe(marquerPreparation(f, '2026-W48', 'Français', 'prete'))), [{ semaine: '2026-W48', categorie: 'Français', notion: 'Le COD', lecon: 'cod', etat: 'en-attente', justes: 0, repondues: 0 }]);
  assert.deepEqual(diagnosticsDuPoint(pointsDe(marquerPreparation(f, '2026-W48', 'Français', 'non-testee'))).map((d) => d.etat), ['non-testee']);
});

test('diagnostic d’une notion (#296) : x justes sur y toutes réponses comptées, en attente sans réponse, non testée si non préparée', () => {
  const q = (...juste) => ({ journal: juste.map((j) => ({ juste: j, origine: 'revision' })) });
  assert.deepEqual(diagnosticDeNotion({ questions: [q(true), q(false), q(true, true)], preparation: 'prete' }), { etat: 'resultat', justes: 3, repondues: 4 });
  assert.deepEqual(diagnosticDeNotion({ questions: [q(), q()], preparation: 'prete' }), { etat: 'en-attente', justes: 0, repondues: 0 });
  assert.equal(diagnosticDeNotion({ questions: [], preparation: 'non-testee' }).etat, 'non-testee');
  assert.equal(diagnosticDeNotion({ questions: [q(false)], preparation: 'prete' }).justes, 0);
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
    { categorie: 'Mathématiques', notion: 'Fractions', lecon: 'fractions', preparation: 'en-cours' },
    { categorie: 'Français', notion: 'Le COD', veille: true, preparation: 'en-cours' },
    { categorie: 'Sciences', notion: null },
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
    { categorie: 'Français', notion: 'La concordance', veille: true, preparation: 'en-cours', creneaux: [{ jour: 'mardi', periodes: [3, 4] }] },
    { categorie: 'Sciences', notion: null },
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

test('repérage (#268, #270) : toujours une ligne par Catégorie, ses créneaux réunis, le chapitre principal gardé', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Français', notion: '', doute: 'Écriture illisible', creneaux: [{ jour: 'lundi', periodes: [1, 2] }] },
    { categorie: 'Français', notion: 'La concordance', creneaux: [{ jour: 'mardi', periodes: [3, 4] }] },
    { categorie: 'Français', notion: 'La concordance des temps', creneaux: [{ jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }] },
  ] }, CATS);
  // « La concordance des temps » occupe 4 Périodes, « La concordance » 2.
  assert.deepEqual(r.matieres, [{ categorie: 'Français', notion: 'La concordance des temps', creneaux: [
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
  // Ligne créée : jamais le contenu brut pour notion (« Branchement de led » est une activité), l'Élève écrit ce qu'il a vu.
  const nouvelle = trancherDoute(LUES, LED, 'Formation manuelle');
  assert.deepEqual(nouvelle.at(-1), { categorie: 'Formation manuelle', notion: '', creneaux: [{ jour: 'mardi', periodes: [5, 6] }] });
  assert.equal(trancherDoute(LUES, FILM, null), LUES, '« Pas un cours » : rien ne change');
  assert.deepEqual(LUES[0].creneaux, [{ jour: 'lundi', periodes: [3] }], 'les lignes lues ne sont pas modifiées');
});

test('doute tranché (revue #265) : une ligne sans notion lue garde sa notion vide et son doute, seuls ses créneaux changent', () => {
  assert.deepEqual(trancherDoute(LUES, RETOUR, 'Mathématiques')[1],
    { categorie: 'Mathématiques', notion: '', doute: 'Notion non lue', creneaux: [{ jour: 'lundi', periodes: [7, 8] }, { jour: 'mardi', periodes: [7, 8] }] });
  const avecDoute = [{ categorie: 'Sciences', notion: 'Les circ…', doute: 'Écriture illisible', creneaux: [{ jour: 'lundi', periodes: [3] }] }];
  assert.deepEqual(trancherDoute(avecDoute, FILM, 'Sciences')[0],
    { categorie: 'Sciences', notion: 'Les circ…', doute: 'Écriture illisible', creneaux: [{ jour: 'lundi', periodes: [3] }, { jour: 'mardi', periodes: [1, 2] }] });
});

test('doute tranché (revue #265) : une ligne créée prend la notion lue par l’agent pour ce créneau, sinon une notion vide', () => {
  const lue = { ...LED, notion: 'Le circuit électrique' };
  assert.deepEqual(trancherDoute(LUES, lue, 'Formation manuelle').at(-1),
    { categorie: 'Formation manuelle', notion: 'Le circuit électrique', creneaux: [{ jour: 'mardi', periodes: [5, 6] }] });
  assert.equal(trancherDoute(LUES, RETOUR, 'Sciences').find((m) => m.categorie === 'Sciences').notion, 'Les circuits');
  assert.equal(trancherDoute([], RETOUR, 'Sciences')[0].notion, '', '« Retour éval » n’est jamais une notion');
});

test('lignes du Point : doutes tranchés dans l’ordre, les ouverts comptés ; changer d’avis refait les lignes', () => {
  const doutes = [FILM, LED, RETOUR];
  const ouvert = lignesDuPoint(LUES, doutes, [undefined, 'Formation manuelle', null]);
  assert.deepEqual(ouvert.ouverts, [0]);
  assert.deepEqual(ouvert.matieres.map((m) => m.categorie), ['Sciences', 'Mathématiques', 'Formation manuelle']);
  const autreAvis = lignesDuPoint(LUES, doutes, ['Cours philosophiques', 'Sciences', null]);
  assert.deepEqual(autreAvis.ouverts, []);
  assert.deepEqual(autreAvis.matieres.map((m) => [m.categorie, m.notion, m.creneaux.length]),
    [['Sciences', 'Les circuits', 2], ['Mathématiques', '', 1], ['Cours philosophiques', '', 1]]);
  // « Pas un cours » ne laisse aucune trace dans le Point enregistré.
  const f = confirmerPoint(null, { semaine: '2026-W48', date: 'd', matieres: autreAvis.matieres.map((m) => ({ ...m, etat: 'vu', notion: m.notion || 'X' })) });
  assert.equal(JSON.stringify(f).includes('Retour éval'), false);
  assert.deepEqual(f.points[0].matieres[1].creneaux, [{ jour: 'lundi', periodes: [7, 8] }]);
});

test('doutes ouverts à la confirmation (revue #265) : tranché si son créneau est dans une ligne ou s’il est marqué « Pas un cours »', () => {
  const sansCreneau = { contenu: 'Sortie', categories: [] };
  const doutes = [FILM, LED, RETOUR, sansCreneau];
  assert.deepEqual(doutesOuverts(doutes, LUES, []), doutes, 'rien de tranché');
  const lignes = lignesDuPoint(LUES, [FILM, LED], ['Sciences', 'Formation manuelle']).matieres;
  const tranches = [{ creneau: RETOUR.creneau, contenu: 'Retour éval', categorie: null }, { contenu: 'Sortie', categorie: 'Sciences' }];
  assert.deepEqual(doutesOuverts(doutes, lignes, tranches), []);
  // Une Catégorie annoncée sans que le créneau soit dans sa ligne ne suffit pas.
  assert.deepEqual(doutesOuverts([RETOUR], LUES.slice(0, 1), [{ creneau: RETOUR.creneau, contenu: 'Retour éval', categorie: 'Mathématiques' }]), [RETOUR]);
  assert.deepEqual(doutesOuverts(undefined, LUES, undefined), []);
});

// Point lu par l'Emploi du temps (#270) : la grille de l'exemple de référence de #265.
const GRILLE_S1 = JSON.parse(readFileSync(new URL('./emploi-du-temps-s1.json', import.meta.url)));
const CATS_S1 = ['Français', 'Mathématiques', 'Sciences', 'FHGES', 'Langue moderne', 'Éducation physique et à la santé',
  'Éducation culturelle et artistique', 'Formation manuelle, technique et technologique', 'Formation numérique', 'Cours philosophiques', 'Autre'];

test('consigne du repérage avec grille (#270) : la grille, lue par jour et numéro de Période, et ses règles', () => {
  const c = consignesReperage({ niveau: 'Secondaire 1' }, CATS_S1, GRILLE_S1);
  assert.match(c, /Période 1 \(8:30-9:15\) : lundi Français ; mardi Sciences ; mercredi Cours philosophiques \(Morale\)/);
  assert.match(c, /mardi Formation manuelle, technique et technologique \(FMTT\) ou Mathématiques \(Maths G2\) en alternance/);
  assert.match(c, /mercredi pas cours/);
  assert.match(c, /vendredi pas un cours \(gestion de classe\)/);
  assert.match(c, /jour \+ numéro de Période/);
  assert.match(c, /l'emporte/); // le nom écrit l'emporte sur la grille, pour toute l'accolade
  assert.match(c, /n'est pas listée/);
  assert.match(c, /"activite"/); // activité sans notion
  assert.match(c, /illisible/);
  assert.match(c, /le plus de Périodes/); // chapitre principal
  assert.match(c, /le plus récent/);
  assert.match(c, /case vide/);
  assert.match(c, /alternance/);
});

test('consigne du repérage sans grille (#270) : inchangée', () => {
  assert.equal(consignesReperage({ niveau: 'Secondaire 1' }, CATS_S1, null), consignesReperage({ niveau: 'Secondaire 1' }, CATS_S1));
  assert.doesNotMatch(consignesReperage({ niveau: 'Secondaire 1' }, CATS_S1), /Période 1 \(/);
});

// Repérage attendu de l'agent pour la semaine du 23/11/2026 (exemple de référence de #265, sans prénom), écrit à la main.
const JOURNAL_S1 = JSON.parse(readFileSync(new URL('./point-semaine-2026-11-23.json', import.meta.url)));
const cr = (jour, ...periodes) => ({ jour, periodes });

test('semaine du 23/11/2026 lue avec la grille (#270) : chaque créneau dans sa Catégorie, une ligne par Catégorie', () => {
  const r = validerReperage(JOURNAL_S1, CATS_S1, GRILLE_S1);
  assert.deepEqual(r.matieres, [
    // Lun 1-2 illisible : la grille dit Français, qui a une notion lisible ailleurs : il s'ajoute, sans doute.
    // « La concordance » (Mar 3-4) et « La concordance des temps » (Mer 3-4) : 2-2, la plus récente.
    { categorie: 'Français', notion: 'La concordance des temps', creneaux: [cr('lundi', 1, 2), cr('mardi', 3, 4), cr('mercredi', 3, 4)] },
    // « EPS » seul sur Lun 3-4 : le nom écrit couvre l'accolade (Sciences non listée), notion vide, sans doute.
    { categorie: 'Éducation physique et à la santé', notion: '', creneaux: [cr('lundi', 3, 4)] },
    // Égalité 2-2 : la plus récente.
    { categorie: 'FHGES', notion: 'Carte d\'identité des lieux de culte', creneaux: [cr('lundi', 5, 6), cr('vendredi', 3, 4)] },
    // « Éval Maths » rejoint la ligne de Maths, qui a une notion jeudi.
    { categorie: 'Mathématiques', notion: 'Traitement de données', creneaux: [cr('lundi', 7, 8), cr('jeudi', 3, 4)] },
    { categorie: 'Cours philosophiques', notion: 'Madame Doubtfire, suite et fin + discussion', creneaux: [cr('mercredi', 1, 2)] },
    { categorie: 'Formation numérique', notion: 'Gestion des fichiers', creneaux: [cr('jeudi', 1, 2)] },
    { categorie: 'Éducation culturelle et artistique', notion: 'Modelage (terre glaise)', creneaux: [cr('jeudi', 5, 6)] },
    // « Fiches exercice » sans autre créneau : notion vide, l'Élève écrit ce qu'il a vu.
    { categorie: 'Langue moderne', notion: '', creneaux: [cr('vendredi', 5, 6)] },
  ]);
  assert.deepEqual(r.doutesMatiere.map((d) => d.creneau), [cr('mardi', 1, 2), cr('mardi', 5, 6), cr('mardi', 7, 8)]);
  assert.deepEqual(r.absences, [cr('vendredi', 1, 2)]);
  // Ven 7-8 (auto-évaluation + remise du bulletin) et Mer 5-6 (Communications) : ignorés.
  assert.equal(JSON.stringify(r).includes('vendredi","periodes":[7'), false);
  assert.equal(JSON.stringify(r).includes('Communications'), false);
});

// La même semaine, d'un journal qui ne note que les Périodes (revue #265) : les entrées que la grille couvre n'ont pas de
// Catégorie ; seuls « EPS » et « Éval Maths » nomment leur matière.
const JOURNAL_S1_SANS_MATIERES = JSON.parse(readFileSync(new URL('./point-semaine-2026-11-23-sans-matieres.json', import.meta.url)));

test('semaine du 23/11/2026, journal sans noms de matière (revue #265) : la grille donne les mêmes lignes et les mêmes doutes', () => {
  const r = validerReperage(JOURNAL_S1_SANS_MATIERES, CATS_S1, GRILLE_S1);
  assert.deepEqual(r.matieres, validerReperage(JOURNAL_S1, CATS_S1, GRILLE_S1).matieres);
  assert.deepEqual(r.matieres.map((m) => m.categorie), ['Français', 'Éducation physique et à la santé', 'FHGES', 'Mathématiques',
    'Cours philosophiques', 'Formation numérique', 'Éducation culturelle et artistique', 'Langue moderne']);
  assert.deepEqual(r.doutesMatiere, [
    { creneau: cr('mardi', 1, 2), contenu: 'Film', categories: ['Cours philosophiques', 'Sciences'] },
    // Alternance FMTT / Maths G2 : les deux Catégories de la grille.
    { creneau: cr('mardi', 5, 6), contenu: 'Branchement de led', notion: 'Branchement de led', categories: ['Formation manuelle, technique et technologique', 'Mathématiques'] },
    // Case vide : aucune Catégorie de la grille, l'Élève choisit dans la liste entière.
    { creneau: cr('mardi', 7, 8), contenu: 'Retour éval', categories: [] },
  ]);
  assert.deepEqual(r.absences, [cr('vendredi', 1, 2)]);
  assert.equal(r.matieres.some((m) => m.categorie === 'Autre'), false);
});

test('repérage (#270) : chapitre principal, celui qui occupe le plus de Périodes, puis le plus récent', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Sciences', notion: 'Les circuits', creneaux: [cr('lundi', 1, 2), cr('mardi', 1, 2)] },
    { categorie: 'Sciences', notion: 'Les aimants', creneaux: [cr('jeudi', 3)] },
  ] }, CATS_S1, GRILLE_S1);
  assert.equal(r.matieres[0].notion, 'Les circuits');
});

test('repérage (#270) : une Catégorie sans notion lisible garde son doute ; une activité seule, aucun doute', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Sciences', notion: '', doute: 'Écriture illisible', creneaux: [cr('mardi', 1, 2)] },
    { categorie: 'Sciences', notion: '', activite: 'Éval', creneaux: [cr('lundi', 3)] },
    { categorie: 'Mathématiques', notion: '', activite: 'Éval Maths', creneaux: [cr('lundi', 7, 8)] },
  ] }, CATS_S1, GRILLE_S1);
  assert.deepEqual(r.matieres, [
    { categorie: 'Sciences', notion: '', doute: 'Écriture illisible', creneaux: [cr('lundi', 3), cr('mardi', 1, 2)] },
    { categorie: 'Mathématiques', notion: '', creneaux: [cr('lundi', 7, 8)] },
  ]);
});

test('repérage (#270) : sans Catégorie écrite, celle de la grille ; alternance ou case vide : doute sur la matière ; sans grille : Autre', () => {
  const brut = { matieres: [
    { notion: 'Les fractions', creneaux: [cr('jeudi', 3, 4)] },
    { notion: 'Branchement de led', creneaux: [cr('mardi', 5, 6)] },
    { notion: '', activite: 'Retour éval', creneaux: [cr('mardi', 7, 8)] },
  ] };
  const r = validerReperage(brut, CATS_S1, GRILLE_S1);
  assert.deepEqual(r.matieres, [{ categorie: 'Mathématiques', notion: 'Les fractions', creneaux: [cr('jeudi', 3, 4)] }]);
  assert.deepEqual(r.doutesMatiere, [
    { creneau: cr('mardi', 5, 6), contenu: 'Branchement de led', notion: 'Branchement de led', categories: ['Formation manuelle, technique et technologique', 'Mathématiques'] },
    { creneau: cr('mardi', 7, 8), contenu: 'Retour éval', categories: [] },
  ]);
  assert.deepEqual(validerReperage(brut, CATS_S1).matieres.map((m) => m.categorie), ['Autre']);
});

test('repérage (revue #265) : un doute sur la matière garde la notion lue par l’agent pour ce créneau, s’il en donne une', () => {
  const r = validerReperage({ matieres: [], doutesMatiere: [
    { creneau: cr('mardi', 5, 6), contenu: 'Branchement de led', notion: 'Le circuit électrique', categories: ['Sciences'] },
    { creneau: cr('mardi', 1, 2), contenu: 'Film', notion: '  ', categories: ['Sciences'] },
  ] }, CATS_S1);
  assert.deepEqual(r.doutesMatiere, [
    { creneau: cr('mardi', 5, 6), contenu: 'Branchement de led', notion: 'Le circuit électrique', categories: ['Sciences'] },
    { creneau: cr('mardi', 1, 2), contenu: 'Film', categories: ['Sciences'] },
  ]);
  assert.match(consignesReperage({ niveau: 'Secondaire 1' }, CATS_S1), /"doutesMatiere".*"notion"/s);
});

test('repérage (revue #265) : une entrée illisible ou une activité sur une alternance ou une case vide : doute avec les Catégories de la grille, jamais « Autre »', () => {
  const r = validerReperage({ matieres: [
    { notion: '', doute: 'Écriture illisible', creneaux: [cr('mardi', 5, 6)] },
    { notion: '', activite: 'Retour éval', creneaux: [cr('mardi', 7, 8)] },
  ] }, CATS_S1, GRILLE_S1);
  assert.deepEqual(r.matieres, []);
  assert.deepEqual(r.doutesMatiere, [
    { creneau: cr('mardi', 5, 6), contenu: 'Écriture illisible', categories: ['Formation manuelle, technique et technologique', 'Mathématiques'] },
    { creneau: cr('mardi', 7, 8), contenu: 'Retour éval', categories: [] },
  ]);
});

test('doute tranché (#270) : une ligne créée se range dans l’ordre de la semaine, par son premier créneau', () => {
  const r = validerReperage(JOURNAL_S1, CATS_S1, GRILLE_S1);
  const film = r.doutesMatiere[0]; // Mardi 1-2
  const lignes = trancherDoute(r.matieres, film, 'Sciences').map((m) => m.categorie);
  assert.deepEqual(lignes.slice(0, 5), ['Français', 'Éducation physique et à la santé', 'FHGES', 'Mathématiques', 'Sciences']);
  const sansCreneau = trancherDoute(r.matieres, { contenu: 'Film', categories: [] }, 'Sciences');
  assert.equal(sansCreneau.at(-1).categorie, 'Sciences', 'sans créneau, en dernier');
});

test('Points déjà enregistrés (#270) : recharger la grille ne les change pas (aucune référence à la grille)', async () => {
  const { enregistrerGrille } = await import('../lib/emploi-du-temps.js');
  const r = validerReperage(JOURNAL_S1, CATS_S1, GRILLE_S1);
  const point = confirmerPoint(null, { semaine: '2026-W48', date: 'd', absences: r.absences,
    matieres: r.matieres.map((m) => ({ ...m, etat: 'vu', notion: m.notion || 'Vu en classe' })) });
  const avant = JSON.stringify(point);
  enregistrerGrille(enregistrerGrille(null, { grille: GRILLE_S1, date: 'a' }), { grille: { periodes: [] }, date: 'b' });
  assert.equal(JSON.stringify(point), avant);
  assert.equal(/grille|g1/.test(avant), false);
});

// Rapprochement notion → attendu (#282). Listes fictives, forme de attendusDuReperage (lib/programme.js).
const ATTENDUS = {
  Sciences: [{ id: 's1-sciences-10', texte: 'Distinguer un mélange d’un corps pur' }, { id: 's1-sciences-14', texte: 'Distinguer chaleur et température' }],
  Mathématiques: [{ id: 's1-mathematiques-01', texte: 'Les fractions' }],
};

test('repérage (#282) : au plus un attendu par matière, gardé seulement s’il est connu dans la même Catégorie', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Sciences', notion: 'Les mélanges et corps purs', attendu: 's1-sciences-10' },
    { categorie: 'Mathématiques', notion: 'Les fractions', attendu: 's1-sciences-14' },
    { categorie: 'Français', notion: 'Le récit', attendu: 's1-francais-99' },
    { categorie: 'Langue moderne', notion: 'Le présent', attendu: ['s1-sciences-10'] },
  ] }, CATS, null, ATTENDUS);
  assert.deepEqual(r.matieres, [
    { categorie: 'Sciences', notion: 'Les mélanges et corps purs', attendu: 's1-sciences-10' },
    { categorie: 'Mathématiques', notion: 'Les fractions' },
    { categorie: 'Français', notion: 'Le récit' },
    { categorie: 'Langue moderne', notion: 'Le présent' },
  ]);
});

test('repérage (#282) : sans liste d’attendus, aucun champ attendu (comportement d’avant)', () => {
  const r = validerReperage({ matieres: [{ categorie: 'Sciences', notion: 'Les mélanges', attendu: 's1-sciences-10' }] }, CATS);
  assert.deepEqual(r.matieres, [{ categorie: 'Sciences', notion: 'Les mélanges' }]);
});

test('consigne du repérage (#282) : attendus numérotés par Catégorie, au plus un, jamais forcé ; sans liste, inchangée', () => {
  const profil = { niveau: 'Secondaire 1' };
  const c = consignesReperage(profil, CATS, null, ATTENDUS);
  assert.match(c, /Attendus du programme de Secondaire 1/);
  assert.match(c, /s1-sciences-10 : Distinguer un mélange/);
  assert.match(c, /Mathématiques[^\n]*s1-mathematiques-01 : Les fractions/);
  assert.match(c, /jamais plus d'un/);
  assert.match(c, /"attendu"/);
  assert.equal(consignesReperage(profil, CATS, null, {}), consignesReperage(profil, CATS));
  assert.doesNotMatch(consignesReperage(profil, CATS), /Attendus du programme|"attendu"/);
});

const leconsAvecAttendu = [
  ...lecons,
  { id: 'melanges', titre: 'Les mélanges', sujet: 'mélanges corps purs', categorie: 'Sciences' },
  { id: 'attendu-10', titre: 'Corps purs', sujet: 'corps purs', categorie: 'Sciences', attendu: { id: 's1-sciences-10', categorie: 'Sciences' } },
  { id: 'attendu-14', titre: 'Les mélanges et corps purs', categorie: 'Sciences', attendu: { id: 's1-sciences-14', categorie: 'Sciences' }, archivee: '2026-11-01' },
];

test('rattachement (#282) : la Leçon d’attendu du même id d’abord, même si une autre Leçon partage plus de mots', () => {
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Les mélanges et corps purs', attendu: 's1-sciences-10' }, leconsAvecAttendu),
    { statut: 'existante', lecon: 'attendu-10' });
});

test('rattachement (#282) : de deux Leçons d’attendu du même id, la plus récente (celle du Programme)', () => {
  const deux = [
    { id: 'ancienne', titre: 'Corps purs', categorie: 'Sciences', attendu: { id: 's1-sciences-10' }, derniereActivite: '2026-11-01T10:00:00.000Z' },
    { id: 'recente', titre: 'Corps purs', categorie: 'Sciences', attendu: { id: 's1-sciences-10' }, derniereActivite: '2026-11-20T10:00:00.000Z' },
  ];
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Corps purs', attendu: 's1-sciences-10' }, deux), { statut: 'existante', lecon: 'recente' });
});

test('rattachement (#282) : Leçon d’attendu archivée ou notion sans attendu → règle des mots du titre', () => {
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Les mélanges', attendu: 's1-sciences-14' }, leconsAvecAttendu),
    { statut: 'existante', lecon: 'melanges' });
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Les mélanges' }, leconsAvecAttendu), { statut: 'existante', lecon: 'melanges' });
});

test('Point confirmé (#282) : l’attendu reste sur chaque matière vue, avec ou sans questions ; pas sur « rien vu »', () => {
  const f = confirmerPoint(null, { semaine: '2026-W48', date: 'd', soutenir: ['Sciences'], matieres: [
    { categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu', lecon: 'attendu-10', attendu: 's1-sciences-10' },
    { categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu', attendu: 's1-mathematiques-01' },
    { categorie: 'Français', notion: '', etat: 'rien', attendu: 's1-francais-01' },
  ] });
  assert.deepEqual(f.points[0].matieres, [
    { categorie: 'Sciences', notion: 'Les mélanges', lecon: 'attendu-10', preparation: 'en-cours', attendu: 's1-sciences-10' },
    { categorie: 'Mathématiques', notion: 'Les fractions', veille: true, preparation: 'en-cours', attendu: 's1-mathematiques-01' },
    { categorie: 'Français', notion: null },
  ]);
});

test('Point ancien sans attendu (#282) : relu et refait à l’identique', () => {
  const ancien = { points: [{ semaine: '2026-W47', date: 'd', matieres: [{ categorie: 'Sciences', notion: 'Les volcans', lecon: 'v' }] }] };
  const f = confirmerPoint(ancien, { semaine: '2026-W48', date: 'e', matieres: [{ categorie: 'Sciences', notion: 'Les séismes', etat: 'vu' }] });
  assert.deepEqual(pointsDe(f)[0], ancien.points[0]);
  assert.deepEqual(pointsDe(f)[1].matieres, [{ categorie: 'Sciences', notion: 'Les séismes', veille: true, preparation: 'en-cours' }]);
});

test('attendu de la notion confirmée (#282) : celui du repérage si l’Élève garde la notion ; Réponse proposée → son attendu ; notion corrigée → aucun', () => {
  const reperage = { matieres: [{ categorie: 'Sciences', notion: 'Les mélanges et corps purs', attendu: 's1-sciences-10' }, { categorie: 'FHGES', notion: 'Chapitre 2 intro' }] };
  assert.equal(attenduDeLaNotion({ categorie: 'Sciences', notion: ' les mélanges et corps purs ' }, reperage, ATTENDUS), 's1-sciences-10');
  assert.equal(attenduDeLaNotion({ categorie: 'Sciences', notion: 'Les volcans' }, reperage, ATTENDUS), null);
  assert.equal(attenduDeLaNotion({ categorie: 'FHGES', notion: 'Chapitre 2 intro' }, reperage, ATTENDUS), null);
  assert.equal(attenduDeLaNotion({ categorie: 'Sciences', notion: 'Distinguer chaleur et température' }, null, ATTENDUS), 's1-sciences-14');
  assert.equal(attenduDeLaNotion({ categorie: 'Mathématiques', notion: 'Distinguer chaleur et température' }, null, ATTENDUS), null);
});

test("Consigne des questions du Point : le format du QCM est écrit, et son exemple est accepté par l'appli", async () => {
  const { consigneQuestionsPoint, EXEMPLE_QUESTION_POINT } = await import('../lib/point-semaine.js');
  const { quizDuPoint } = await import('../lib/banque.js');
  const consigne = consigneQuestionsPoint({ categorie: 'FHGES', notion: 'Les calendriers', role: 'veille' });
  for (const champ of ['"enonce"', '"reponses"', '"bonne"', '"raisons"', '"explication"']) assert.match(consigne, new RegExp(champ));
  const quiz = quizDuPoint({ objectifs: [], questions: [1, 2, 3, 4].map((i) => ({ ...EXEMPLE_QUESTION_POINT, id: `q${i}` })) });
  assert.equal(quiz?.questions.length, 4);
  // Le format deviné par l'agent sans le Kit (Point de Milo, 2026-W49) est refusé : c'est ce que la consigne évite.
  assert.equal(quizDuPoint({ objectifs: [], questions: [{ id: 'q1', type: 'qcm', enonce: 'E ?', choix: ['a', 'b'], reponse: 0, explication: 'x' }] }), null);
});

test('Questions du Point : le contexte de l\'Élève et le Kit sont dans la consigne ; « schema » et « devoile » sont écartés', async () => {
  const { consigneQuestionsPoint } = await import('../lib/point-semaine.js');
  const { quizDuPoint } = await import('../lib/banque.js');
  const consigne = consigneQuestionsPoint({ categorie: 'FHGES', notion: 'Les calendriers', role: 'veille', profil: { age: 12, niveau: 'Secondaire 1' }, lisezmoi: '/app/public/kit/v1/LISEZMOI.md' });
  assert.match(consigne, /12 ans, en Secondaire 1/);
  assert.match(consigne, /\/app\/public\/kit\/v1\/LISEZMOI\.md/);
  assert.match(consigne, /"schema" ni "devoile"/);
  const qcm = { type: 'qcm', enonce: 'E ?', reponses: ['a', 'b'], bonne: 0, explication: 'x' };
  const devoile = { type: 'devoile', enonce: 'Définis une ère.', reponse: 'Une façon de compter les années', explication: 'x' };
  // Un « devoile » valide pour le Kit (moins nombreux que les autres questions) est quand même écarté au Point.
  const { lireQuiz } = await import('../public/kit/v1/quiz-logique.js');
  const quiz = { objectifs: [], questions: [{ ...qcm, id: 'q1' }, { ...qcm, id: 'q2' }, { ...qcm, id: 'q3' }, { ...devoile, id: 'q4' }] };
  assert.equal(lireQuiz(quiz).questions.length, 4);
  assert.deepEqual(quizDuPoint(quiz)?.questions.map((q) => q.id), ['q1', 'q2', 'q3']);
});

test('Questions du Point : les Objectifs sont numérotés par `numero` (un Objectif retiré laisse un trou)', async () => {
  const { consigneQuestionsPoint } = await import('../lib/point-semaine.js');
  const consigne = consigneQuestionsPoint({ categorie: 'FHGES', notion: 'Les calendriers', role: 'veille', objectifs: [{ texte: 'Lire un calendrier', numero: 1 }, { texte: 'Comparer deux ères', numero: 3 }] });
  assert.match(consigne, /Objectif 1 : Lire un calendrier ; Objectif 3 : Comparer deux ères/);
  // Des titres seuls (sans numero) restent numérotés par rang.
  assert.match(consigneQuestionsPoint({ categorie: 'FHGES', notion: 'Les calendriers', role: 'veille', objectifs: ['Les calendriers'] }), /Objectif 1 : Les calendriers/);
});
