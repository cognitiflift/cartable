// Bilan (#245) : choix des attendus par Niveau de scolarité, attendus ratés devenus Objectifs, Bilans à proposer.
// Listes fictives, sauf le dernier test qui lit les vraies listes du dépôt (attendus/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { GRILLE_TRONC_COMMUN } from '../lib/store.js';
import { niveauxDuBilan, attendusDuBilan, attendusRates, objectifsDuBilan, bilansAProposer, perimetreDuBilan, estBilanDeMatiere, historiqueBilans, bilansDeMatiere, bilanEnCours, etatBilans, etatBoutonBilan, bilansDeTheme, attendusDuTheme, peutCreerBilan, lireAttendus, consignesBilan, consigneSuiteBilan, proposerBilan, retirerProposition, propositionCorrespondante, consommerProposition, cibleDeProposition } from '../lib/bilan.js';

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
  const liste = historiqueBilans(lecons, 'Sciences');
  assert.deepEqual(liste.map((b) => b.lecon), ['b', 'c', 'a']);
  assert.deepEqual(liste[0], { lecon: 'b', date: '2026-11-20', perimetre: 'theme', theme: 'Le vivant', fait: false, aTravailler: 0, sur: 3 });
  assert.deepEqual([liste[1].perimetre, liste[1].fait, liste[1].aTravailler], ['epreuve', true, 0]);
  assert.deepEqual([liste[2].perimetre, liste[2].fait, liste[2].aTravailler, liste[2].sur], ['matiere', true, 2, 3]);
  assert.deepEqual(historiqueBilans(lecons, 'Histoire'), []);
});

// « Faire le point » (#352) : état du bouton d'une matière, d'après ses Bilans de matière non archivés.
const bilanDe = (id, { creee = '2026-11-20T10:00:00.000Z', rates, objectifs = [], scores = [], archivee = null, bilan = {} } = {}) =>
  ({ id, creee, archivee, objectifs, scores, bilan: { categorie: 'Sciences', ...(rates && { rates }), ...bilan } });
const MAINTENANT = new Date(2026, 10, 29, 10, 0).getTime();
const quizLe = (jour, heure = 22) => ({ date: new Date(2026, 10, jour, heure, 30).toISOString(), score: 50 });

test('Faire le point : les Bilans de matière non archivés d’une Catégorie, du plus récent au plus ancien', () => {
  const lecons = [
    bilanDe('vieux', { creee: '2026-11-01T10:00:00.000Z' }),
    bilanDe('recent', { creee: '2026-11-25T10:00:00.000Z' }),
    bilanDe('archive', { archivee: '2026-11-26T10:00:00.000Z' }),
    bilanDe('theme', { bilan: { perimetre: 'theme' } }),
    bilanDe('epreuve', { bilan: { epreuve: 'e1' } }),
    bilanDe('autre', { bilan: { categorie: 'Français' } }),
    { id: 'libre', creee: '2026-11-26T10:00:00.000Z', objectifs: [] },
  ];
  assert.deepEqual(bilansDeMatiere(lecons, 'Sciences').map((l) => l.id), ['recent', 'vieux']);
});

test('Bilan en cours : quiz pas fait, ou un Objectif pas atteint', () => {
  assert.equal(bilanEnCours(bilanDe('a')), true, 'quiz pas fait');
  assert.equal(bilanEnCours(bilanDe('b', { rates: [1], objectifs: [{ texte: 'x', atteint: false }] })), true);
  assert.equal(bilanEnCours(bilanDe('c', { rates: [1], objectifs: [{ texte: 'x', atteint: true }, { texte: 'y', atteint: false }] })), true);
  assert.equal(bilanEnCours(bilanDe('d', { rates: [1], objectifs: [{ texte: 'x', atteint: true }] })), false);
  assert.equal(bilanEnCours(bilanDe('e', { rates: [] })), true, 'quiz fait mais Objectifs pas encore écrits : la suite n’est pas passée');
  assert.equal(bilanEnCours(bilanDe('f', { rates: [], objectifs: [{ texte: 'x', atteint: true }] })), false, 'aucun raté, Objectifs écrits et atteints');
});

test('Bouton : faire sans Bilan, continuer tant que le dernier est en cours, rien le jour du quiz, refaire dès le lendemain', () => {
  assert.deepEqual(etatBoutonBilan([], 'Sciences', MAINTENANT), { etat: 'faire', lecon: null });
  const enCours = bilanDe('b1');
  assert.deepEqual(etatBoutonBilan([enCours], 'Sciences', MAINTENANT), { etat: 'continuer', lecon: 'b1' });
  const fini = (jour, heure) => bilanDe('b1', { rates: [1], scores: [quizLe(jour, heure)], objectifs: [{ texte: 'x', atteint: true }] });
  const lecons = (jour, heure) => [fini(jour, heure)];
  assert.equal(etatBoutonBilan(lecons(29, 8), 'Sciences', MAINTENANT).etat, 'rien', 'le jour même');
  assert.equal(etatBoutonBilan(lecons(28, 23), 'Sciences', new Date(2026, 10, 29, 0, 5).getTime()).etat, 'refaire', 'lendemain local, juste après minuit');
  assert.equal(etatBoutonBilan(lecons(28, 22), 'Sciences', new Date(2026, 10, 28, 23, 59).getTime()).etat, 'rien', 'avant minuit');
  assert.equal(etatBoutonBilan(lecons(20, 10), 'Sciences', MAINTENANT).etat, 'refaire');
  // Le Bilan précédent compte pour le lendemain, un ancien Bilan fini ne cache pas le nouveau en cours.
  const nouveau = bilanDe('b2', { creee: '2026-11-29T09:00:00.000Z' });
  assert.deepEqual(etatBoutonBilan([fini(20, 10), nouveau], 'Sciences', MAINTENANT), { etat: 'continuer', lecon: 'b2' });
  // Un Bilan archivé n'est plus compté.
  assert.equal(etatBoutonBilan([{ ...enCours, archivee: '2026-11-27T10:00:00.000Z' }], 'Sciences', MAINTENANT).etat, 'faire');
  // Les Bilans d'un autre périmètre (thème, épreuve) ne comptent pas, mais etatBilans sert à qui les filtre.
  assert.deepEqual(etatBilans([enCours], MAINTENANT), { etat: 'continuer', lecon: 'b1' });
});

test('Bilan : le premier score hors Pré-test date le quiz', () => {
  const l = bilanDe('b1', { rates: [1], scores: [{ date: new Date(2026, 10, 20, 9).toISOString(), pretest: true, score: 0 }, quizLe(28, 10), quizLe(29, 9)], objectifs: [{ texte: 'x', atteint: true }] });
  assert.equal(etatBoutonBilan([l], 'Sciences', MAINTENANT).etat, 'refaire');
});

test('Créer un Bilan : refusé en cours (409) ou avant le lendemain du quiz', () => {
  const fini = (jour) => bilanDe('b1', { rates: [], scores: [quizLe(jour, 10)], objectifs: [{ texte: 'x', atteint: true }] });
  assert.deepEqual(peutCreerBilan([], MAINTENANT), { ok: true });
  assert.deepEqual(peutCreerBilan([bilanDe('b1')], MAINTENANT), { refus: 'en-cours' });
  assert.deepEqual(peutCreerBilan([fini(29)], MAINTENANT), { refus: 'trop-tot' });
  assert.deepEqual(peutCreerBilan([fini(28)], MAINTENANT), { ok: true });
});

// Bilan de thème (#353)
const listeTheme = { 'Secondaire 1': { Sciences: { sources: [src], attendus: [
  { id: 's1-sc-01', theme: 'Biologie', texte: 'Décrire la cellule', source: { id: 'ref', page: 1 } },
  { id: 's1-sc-02', theme: 'Chimie', texte: 'Distinguer mélange et corps pur', source: { id: 'ref', page: 2 } },
  { id: 's1-sc-03', theme: 'Biologie', texte: 'Classer les êtres vivants', source: { id: 'ref', page: 3 } },
] } }, 'Primaire 6': { Sciences: { sources: [src], attendus: [{ id: 'p6-sc-01', theme: 'Biologie', texte: 'Nommer les organes', source: { id: 'ref', page: 4 } }] } } };

test('attendus d’un thème : ceux du thème au niveau de l’Élève, dans l’ordre, sans prérequis ; thème inconnu : vide', () => {
  const attendus = attendusDuTheme(listeTheme, 'Secondaire 1', 'Sciences', 'Biologie');
  assert.deepEqual(attendus.map((a) => [a.id, a.texte, a.niveau, a.prerequis]), [
    ['s1-sc-01', 'Décrire la cellule', 'Secondaire 1', false],
    ['s1-sc-03', 'Classer les êtres vivants', 'Secondaire 1', false],
  ]);
  assert.equal(attendus[0].source.titre, 'Référentiel');
  assert.deepEqual(attendusDuTheme(listeTheme, 'Secondaire 1', 'Sciences', 'Géologie'), []);
  assert.deepEqual(attendusDuTheme(listeTheme, 'Secondaire 1', 'Français', 'Biologie'), []);
});

test('consigne du Bilan de thème : seulement le thème, sans prérequis ni bulletin, 3 questions par attendu sous 6 attendus', () => {
  const attendus = attendusDuTheme(listeTheme, 'Secondaire 1', 'Sciences', 'Biologie');
  const c = consignesBilan({ categorie: 'Sciences', niveau: 'Secondaire 1', attendus, repli: false, matiere: null, perimetre: 'theme', theme: 'Biologie' });
  assert.match(c, /^\[Bilan de Sciences : Biologie \(Secondaire 1\)/);
  assert.match(c, /1\. Décrire la cellule\n2\. Classer les êtres vivants/);
  assert.doesNotMatch(c, /prérequis|bulletin|Nommer les organes|mélange/);
  assert.match(c, /"a1-1", "a1-2", "a1-3"/);
  const longue = Array.from({ length: 6 }, (_, i) => ({ texte: `Attendu ${i + 1}`, niveau: 'Secondaire 1', prerequis: false }));
  assert.match(consignesBilan({ categorie: 'Sciences', niveau: 'Secondaire 1', attendus: longue, repli: false, matiere: null, perimetre: 'theme', theme: 'Biologie' }), /"a1", "a2"/);
});

test('suite du Bilan de thème sans raté : les attendus du thème deviennent les Objectifs, à confirmer, puis une consolidation', () => {
  const attendus = attendusDuTheme(listeTheme, 'Secondaire 1', 'Sciences', 'Biologie');
  const c = consigneSuiteBilan({ bilan: { perimetre: 'theme', theme: 'Biologie', attendus, rates: [] }, objectifs: [] });
  assert.ok(c.includes(JSON.stringify(['Décrire la cellule', 'Classer les êtres vivants'])));
  assert.match(c, /à confirmer/);
  assert.match(c, /consolidation/);
  assert.doesNotMatch(c, /va un cran plus loin/);
  assert.match(consigneSuiteBilan({ bilan: { perimetre: 'theme', attendus, rates: [2] }, objectifs: [] }), /"objectifs": \["Classer les êtres vivants"\]/);
});

test('Bilans de thème : par thème, indépendants du Bilan de matière, et ils ne retirent pas « Ton point de départ »', () => {
  const t = (id, theme, extra = {}) => ({ id, creee: '2026-11-23T10:00:00.000Z', derniereActivite: '2026-11-23T10:00:00.000Z', bilan: { categorie: 'Sciences', perimetre: 'theme', theme, rates: [] }, objectifs: [{ atteint: true }], ...extra });
  const lecons = [t('a', 'Biologie'), t('b', 'Chimie', { archivee: '2026-11-30' }), { id: 'm', creee: '2026-11-23T10:00:00.000Z', bilan: { categorie: 'Sciences', perimetre: 'matiere' }, objectifs: [{ atteint: false }] }];
  assert.deepEqual(bilansDeTheme(lecons, 'Sciences', 'Biologie').map((l) => l.id), ['a']);
  assert.deepEqual(bilansDeTheme(lecons, 'Sciences', 'Chimie'), []);
  const jour = Date.parse('2026-11-23T12:00:00.000Z');
  assert.equal(etatBoutonBilan(lecons, 'Sciences', jour, { theme: 'Biologie' }).etat, 'rien');
  assert.equal(etatBoutonBilan(lecons, 'Sciences', jour, { theme: 'Chimie' }).etat, 'faire');
  assert.equal(etatBoutonBilan(lecons, 'Sciences', jour).etat, 'continuer', 'le Bilan de matière garde son état');
  assert.deepEqual(bilansAProposer(['Sciences'], lecons.filter((l) => l.id !== 'm')), ['Sciences']);
});

// Proposition de Bilan du parent (#354) : une par matière, dans le Profil.
test('proposition de Bilan : une par matière, la nouvelle remplace la précédente, le retrait et la consommation', () => {
  const t = Date.parse('2026-12-14T10:00:00Z');
  const a = proposerBilan({}, { categorie: 'Sciences', perimetre: 'matiere', maintenant: t });
  assert.deepEqual(a, { Sciences: { perimetre: 'matiere', date: '2026-12-14T10:00:00.000Z' } });
  const b = proposerBilan(a, { categorie: 'Sciences', perimetre: 'theme', theme: 'Les mélanges', maintenant: t });
  assert.deepEqual(b.Sciences, { perimetre: 'theme', theme: 'Les mélanges', date: '2026-12-14T10:00:00.000Z' });
  assert.deepEqual(Object.keys(proposerBilan(b, { categorie: 'Français', perimetre: 'matiere', maintenant: t })), ['Sciences', 'Français']);
  assert.deepEqual(retirerProposition(b, 'Sciences'), {});
  assert.deepEqual(a, { Sciences: { perimetre: 'matiere', date: '2026-12-14T10:00:00.000Z' } }, 'sans toucher à l’entrée');
  assert.ok(propositionCorrespondante(b, { categorie: 'Sciences', perimetre: 'theme', theme: 'Les mélanges' }));
  assert.equal(propositionCorrespondante(b, { categorie: 'Sciences', perimetre: 'matiere' }), null);
  assert.equal(propositionCorrespondante(b, { categorie: 'Sciences', perimetre: 'theme', theme: 'Autre' }), null);
  assert.deepEqual(consommerProposition(b, { categorie: 'Sciences', perimetre: 'matiere' }), b, 'un autre périmètre ne la consomme pas');
  assert.deepEqual(consommerProposition(b, { categorie: 'Sciences', perimetre: 'theme', theme: 'Les mélanges' }), {});
});

test('cible d’une proposition : distincte de la cible d’accueil « bilan:<matière> », qui porte le périmètre', () => {
  assert.equal(cibleDeProposition({ categorie: 'Sciences', perimetre: 'matiere' }), 'bilan:Sciences|matiere');
  assert.equal(cibleDeProposition({ categorie: 'Sciences', perimetre: 'theme', theme: 'Les mélanges' }), 'bilan:Sciences|theme|Les mélanges');
});

test('Le plus récent Bilan : une seule définition, la date de création, quel que soit le décalage horaire écrit', () => {
  const tot = bilanDe('tot', { creee: '2026-11-26T01:00:00.000Z' });
  const tard = bilanDe('tard', { creee: '2026-11-25T23:00:00.000-05:00' }); // 26 novembre 04:00 UTC : plus tard, même si le texte est « avant »
  assert.deepEqual(bilansDeMatiere([tot, tard], 'Sciences').map((l) => l.id), ['tard', 'tot']);
  const theme = (id, creee) => ({ ...bilanDe(id, { creee, bilan: { perimetre: 'theme', theme: 'Vivant' } }) });
  assert.deepEqual(bilansDeTheme([theme('tot', tot.creee), theme('tard', tard.creee)], 'Sciences', 'Vivant').map((l) => l.id), ['tard', 'tot']);
  assert.deepEqual(historiqueBilans([tot, tard], 'Sciences').map((b) => b.lecon), ['tard', 'tot']);
});
