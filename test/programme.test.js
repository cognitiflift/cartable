// Programme (#280) : attendus d'un Élève pour une Catégorie, par thème, avec l'état tiré de leur Leçon d'attendu.
// Listes et Leçons fictives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatsDeLecon, etatPartage, leconAOuvrir, meilleurEtat, ORDRE_ETATS, etatAttendu, leconDAttendu, programmeDeMatiere, resumeMatiere, matieresDuProgramme, attenduDeLId, consignesAttendu, attendusDuReperage, epinglesActives, basculerEpingle, epinglesSansRetenus, EPINGLES_MAX, vuEnClasse, JOURS_VU_EN_CLASSE } from '../lib/programme.js';

const objectif = (texte, o = {}) => ({ texte, atteint: false, retenu: false, aConfirmer: false, ...o });
const lecon = (id, attenduId, objectifs, o = {}) => ({
  id, attendu: { id: attenduId, texte: 'Distinguer chaleur et température' }, archivee: null, objectifs, derniereActivite: '2026-11-20T10:00:00.000Z', ...o,
});

test('état d’un attendu : pas de Leçon, Objectif à confirmer, atteint, Retenu', () => {
  assert.deepEqual(etatAttendu(null), { etat: 'pas-commence', objectif: {} });
  const t = 'Distinguer chaleur et température';
  assert.equal(etatAttendu(lecon('l', 'a', [objectif(t)])).etat, 'pas-commence');
  assert.equal(etatAttendu(lecon('l', 'a', [objectif(t, { aConfirmer: true })])).etat, 'a-confirmer');
  assert.equal(etatAttendu(lecon('l', 'a', [objectif(t, { atteint: true })])).etat, 'atteint');
  const retenu = etatAttendu(lecon('l', 'a', [objectif(t, { atteint: true, retenu: true })]));
  assert.deepEqual(retenu, { etat: 'retenu', objectif: { atteint: true, retenu: true, aConfirmer: false } });
});

test('état d’un attendu : seul son Objectif compte, pas ceux ajoutés ensuite ; sans Objectif (lesson.json absent), pas commencé', () => {
  const l = lecon('l', 'a', [objectif('Distinguer chaleur et température'), objectif('Lire un thermomètre', { atteint: true })]);
  assert.equal(etatAttendu(l).etat, 'pas-commence');
  assert.equal(etatAttendu(lecon('l', 'a', [])).etat, 'pas-commence');
  // Aucun Objectif n'a le texte de l'attendu : pas commencé, jamais l'état d'un autre Objectif.
  assert.deepEqual(etatAttendu(lecon('l', 'a', [objectif('Lire un thermomètre', { atteint: true, retenu: true })])), { etat: 'pas-commence', objectif: {} });
});

test('Leçon d’attendu : la plus récente non archivée ; une Leçon archivée est ignorée', () => {
  const vieille = lecon('vieille', 'a', [], { derniereActivite: '2026-11-01T10:00:00.000Z' });
  const recente = lecon('recente', 'a', []);
  const archivee = lecon('archivee', 'a', [], { archivee: '2026-11-25T10:00:00.000Z', derniereActivite: '2026-11-28T10:00:00.000Z' });
  assert.equal(leconDAttendu([vieille, archivee, recente, { id: 'libre' }], 'a').id, 'recente');
  assert.equal(leconDAttendu([archivee], 'a'), null);
  assert.equal(leconDAttendu([recente], 'b'), null);
});

const src = { id: 'ref', titre: 'Référentiel', url: 'https://example.org/ref.pdf', consulte: '2026-11-29' };
const a = (id, theme, texte) => ({ id, theme, texte, source: { id: 'ref', page: 7 } });
const listes = {
  'Secondaire 1': {
    Sciences: { sources: [src], attendus: [a('s-01', 'Démarche', 'Formuler une hypothèse'), a('s-02', 'Biologie', 'Décrire un écosystème'), a('s-03', 'Biologie', 'Classer des vivants'), a('s-04', 'Chimie', 'Distinguer un mélange d’un corps pur')] },
    Français: { sources: [src], attendus: [a('f-01', 'Lire', 'Lire un texte')] },
    Mathématiques: { sources: [src], attendus: [a('m-01', 'Nombres', 'Calculer avec des relatifs'), a('m-02', 'Nombres', 'Comparer des fractions')] },
  },
};
const leconSur = (id, attendu, o) => ({ id, attendu: { id: attendu.id, texte: attendu.texte }, archivee: null, derniereActivite: '2026-11-20T10:00:00.000Z', objectifs: [objectif(attendu.texte, o)] });

test('programme d’une matière : thèmes et attendus dans l’ordre du référentiel, chacun avec son état, sa source et sa Leçon', () => {
  const lecons = [
    leconSur('l2', { id: 's-02', texte: 'Décrire un écosystème' }, { atteint: true, retenu: true }),
    leconSur('l4', { id: 's-04', texte: 'Distinguer un mélange d’un corps pur' }, { atteint: true }),
  ];
  const p = programmeDeMatiere({ listes, niveau: 'Secondaire 1', categorie: 'Sciences', lecons });
  assert.deepEqual(p.themes.map((t) => [t.theme, t.attendus.map((x) => x.id)]), [['Démarche', ['s-01']], ['Biologie', ['s-02', 's-03']], ['Chimie', ['s-04']]]);
  assert.deepEqual(p.themes.flatMap((t) => t.attendus.map((x) => [x.etat, x.lecon])), [['pas-commence', null], ['retenu', 'l2'], ['pas-commence', null], ['atteint', 'l4']]);
  assert.deepEqual(p.themes[0].attendus[0].source, { id: 'ref', page: 7, titre: 'Référentiel', url: 'https://example.org/ref.pdf' });
  assert.deepEqual(p.resume, { total: 4, atteints: 2, retenus: 1 });
  assert.deepEqual([p.categorie, p.niveau, p.vuEnClasse, p.choisis], ['Sciences', 'Secondaire 1', [], []]);
  assert.equal(programmeDeMatiere({ listes, niveau: 'Secondaire 1', categorie: 'FHGES' }), null);
});

test('résumé : Retenus comptés aussi parmi les atteints', () => {
  assert.deepEqual(resumeMatiere([{ etat: 'retenu' }, { etat: 'atteint' }, { etat: 'a-confirmer' }, { etat: 'pas-commence' }]), { total: 4, atteints: 2, retenus: 1 });
});

test('matières du Programme : Matières à soutenir d’abord, puis l’ordre de la grille ; niveau sans liste, aucune', () => {
  const lecons = [leconSur('l', { id: 'm-01', texte: 'Calculer avec des relatifs' }, { atteint: true })];
  const m = matieresDuProgramme({ listes, niveau: 'Secondaire 1', soutenir: ['Sciences', 'FHGES'], lecons });
  assert.deepEqual(m.map((x) => [x.categorie, x.soutenir]), [['Sciences', true], ['Français', false], ['Mathématiques', false]]);
  assert.deepEqual(m[2].resume, { total: 2, atteints: 1, retenus: 0 });
  assert.deepEqual(matieresDuProgramme({ listes, niveau: 'Primaire 4' }), []);
  assert.deepEqual(matieresDuProgramme({ listes, niveau: 'Autre' }), []);
});

test('index des attendus : chaque id renvoie son attendu, son niveau, sa Catégorie et sa source complète', () => {
  assert.deepEqual(attenduDeLId(listes, 'f-01'), { id: 'f-01', theme: 'Lire', texte: 'Lire un texte', niveau: 'Secondaire 1', categorie: 'Français', source: { id: 'ref', page: 7, titre: 'Référentiel', url: 'https://example.org/ref.pdf' } });
  assert.equal(attenduDeLId(listes, 'inconnu'), null);
});

// Épingles du parent (#284) : « Choisi pour toi ».
const attendusEtat = (etats) => Object.entries(etats).map(([id, etat]) => ({ id, etat }));

test('épingles actives : dans l’ordre d’épinglage, sans attendu inconnu ni Retenu', () => {
  const attendus = attendusEtat({ 's-01': 'pas-commence', 's-02': 'retenu', 's-03': 'atteint', 's-04': 'a-confirmer' });
  assert.deepEqual(epinglesActives(['s-04', 'inconnu', 's-02', 's-01'], attendus), ['s-04', 's-01']);
  assert.deepEqual(epinglesActives(undefined, attendus), []);
});

test('basculer une épingle : trois au plus par matière, un Retenu libère sa place, Catégorie vide supprimée', () => {
  assert.equal(EPINGLES_MAX, 3);
  const attendus = attendusEtat({ 's-01': 'pas-commence', 's-02': 'pas-commence', 's-03': 'atteint', 's-04': 'pas-commence' });
  let epingles = { Français: ['f-01'] };
  for (const id of ['s-01', 's-02', 's-03']) ({ epingles } = basculerEpingle({ epingles, categorie: 'Sciences', id, epingle: true, attendus }));
  assert.deepEqual(epingles, { Français: ['f-01'], Sciences: ['s-01', 's-02', 's-03'] });
  assert.deepEqual(basculerEpingle({ epingles, categorie: 'Sciences', id: 's-04', epingle: true, attendus }), { refus: 'max' });
  assert.deepEqual(basculerEpingle({ epingles, categorie: 'Sciences', id: 's-02', epingle: true, attendus }).epingles, epingles);
  const unRetenu = attendusEtat({ 's-01': 'pas-commence', 's-02': 'retenu', 's-03': 'atteint', 's-04': 'pas-commence' });
  assert.deepEqual(basculerEpingle({ epingles, categorie: 'Sciences', id: 's-04', epingle: true, attendus: unRetenu }).epingles.Sciences, ['s-01', 's-03', 's-04']);
  assert.deepEqual(basculerEpingle({ epingles, categorie: 'Sciences', id: 's-02', epingle: false, attendus }).epingles.Sciences, ['s-01', 's-03']);
  assert.deepEqual(basculerEpingle({ epingles: { Sciences: ['s-01'] }, categorie: 'Sciences', id: 's-01', epingle: false, attendus }).epingles, {});
});

test('épingler un attendu Retenu : refusé ; le retirer reste possible', () => {
  const unRetenu = attendusEtat({ 's-01': 'pas-commence', 's-02': 'retenu' });
  assert.deepEqual(basculerEpingle({ epingles: {}, categorie: 'Sciences', id: 's-02', epingle: true, attendus: unRetenu }), { refus: 'retenu' });
  assert.deepEqual(basculerEpingle({ epingles: { Sciences: ['s-02', 's-01'] }, categorie: 'Sciences', id: 's-02', epingle: false, attendus: unRetenu }).epingles, { Sciences: ['s-01'] });
});

test('épingles sans Retenus : un attendu Retenu perd vraiment son épingle ; rien ne change sinon (même objet)', () => {
  const lecons = [leconSur('l2', { id: 's-02', texte: 'Décrire un écosystème' }, { atteint: true, retenu: true })];
  const epingles = { Sciences: ['s-04', 's-02', 's-01'], Français: ['f-01'] };
  assert.deepEqual(epinglesSansRetenus({ epingles, listes, niveau: 'Secondaire 1', lecons }), { Sciences: ['s-04', 's-01'], Français: ['f-01'] });
  assert.deepEqual(epinglesSansRetenus({ epingles: { Sciences: ['s-02'] }, listes, niveau: 'Secondaire 1', lecons }), {});
  const sans = { Sciences: ['s-04', 's-01'] };
  assert.equal(epinglesSansRetenus({ epingles: sans, listes, niveau: 'Secondaire 1', lecons }), sans);
  assert.deepEqual(epinglesSansRetenus({ epingles: undefined, listes, niveau: 'Secondaire 1', lecons }), {});
});

test('programme d’une matière : « Choisi pour toi » dans l’ordre des épingles, sans Retenu ; chaque attendu dit s’il est épinglé', () => {
  const lecons = [leconSur('l2', { id: 's-02', texte: 'Décrire un écosystème' }, { atteint: true, retenu: true })];
  const p = programmeDeMatiere({ listes, niveau: 'Secondaire 1', categorie: 'Sciences', lecons, epingles: { Sciences: ['s-04', 's-02', 's-01'], Français: ['f-01'] } });
  assert.deepEqual(p.choisis.map((x) => [x.id, x.etat]), [['s-04', 'pas-commence'], ['s-01', 'pas-commence']]);
  assert.deepEqual(p.themes.flatMap((t) => t.attendus.map((x) => [x.id, x.epingle])), [['s-01', true], ['s-02', false], ['s-03', false], ['s-04', true]]);
});

const chaleur = {
  id: 's1-sciences-14', theme: 'Énergie', texte: 'Distinguer chaleur et température', niveau: 'Secondaire 1', categorie: 'Sciences',
  source: { id: 'ref', titre: 'Référentiel de sciences', url: 'https://example.org/ref.pdf', page: 42, section: 'Énergie thermique' },
};

test('consignes d’une Leçon d’attendu : l’attendu tel qu’écrit, le niveau, la source, l’Objectif, puis le Pré-test et la première page', () => {
  const c = consignesAttendu({ attendu: chaleur });
  assert.match(c, /« Distinguer chaleur et température »/);
  assert.match(c, /Secondaire 1/);
  assert.match(c, /Référentiel de sciences/);
  assert.match(c, /page 42/);
  assert.match(c, /Énergie thermique/);
  assert.match(c, /https:\/\/example\.org\/ref\.pdf/);
  assert.match(c, /Pas de Cadrage du prof : ne pose pas de question de cadrage/);
  assert.match(c, /"titre" = l'attendu/);
  assert.match(c, /« Sciences »/);
  assert.match(c, /premier est l'attendu, tel quel/);
  assert.match(c, /Pré-test : une courte page « Devine ! » de trois questions, au niveau de son âge/);
  assert.match(c, /"pretest": true/);
  assert.match(c, /exemple résolu/);
  assert.match(c, /exercices gradués/);
  assert.doesNotMatch(c, /Où as-tu croisé/);
  assert.doesNotMatch(c, /compétences en échec/);
});

test('consignes d’une Leçon d’attendu : Pré-test au niveau annoncé ; compétences en échec seulement pour une Matière à soutenir', () => {
  assert.match(consignesAttendu({ attendu: chaleur, cadrage: { deja: 'un-peu' } }), /trois questions, au niveau annoncé \(Tu en sais déjà… Un peu\)/);
  const c = consignesAttendu({ attendu: chaleur, competences: ['Expérimenter', 'Communiquer'] });
  assert.match(c, /Contexte \(pas des Objectifs\) : au dernier bulletin, en Sciences, compétences en échec : Expérimenter ; Communiquer/);
});

test('attendus du repérage (#282) : id et texte par Catégorie du niveau qui a une liste, les autres omises', () => {
  const listes = { 'Secondaire 1': {
    Sciences: { attendus: [{ id: 's1-sciences-01', theme: 'T', texte: 'Un' }, { id: 's1-sciences-02', theme: 'T', texte: 'Deux' }] },
    FHGES: { attendus: [{ id: 's1-fhges-01', theme: 'T', texte: 'Trois' }] },
  } };
  assert.deepEqual(attendusDuReperage(listes, 'Secondaire 1', ['Sciences', 'Mathématiques', 'Autre']), {
    Sciences: [{ id: 's1-sciences-01', texte: 'Un' }, { id: 's1-sciences-02', texte: 'Deux' }],
  });
  assert.deepEqual(attendusDuReperage(listes, 'Primaire 6', ['Sciences']), {});
});

// « Vu en classe » (#283) : dates locales, comme test/rythme.test.js. Maintenant : dimanche 29/11/2026 à 10 h.
const maintenant = new Date(2026, 10, 29, 10, 0);
const il_y_a = (jours, heure = 18, minute = 0) => new Date(2026, 10, 29 - jours, heure, minute).toISOString();
const pointDu = (date, matieres) => ({ semaine: '2026-W48', date, matieres });
const vu = (categorie, attendu, o = {}) => ({ categorie, notion: 'Une notion', questions: false, attendu, ...o });

test('vu en classe : un attendu relié à une notion d’un Point d’il y a 3 jours, avec le jour du Point', () => {
  assert.equal(JOURS_VU_EN_CLASSE, 14);
  assert.deepEqual(vuEnClasse([pointDu(il_y_a(3), [vu('Sciences', 's-04')])], 'Sciences', maintenant), [{ id: 's-04', jour: '2026-11-26' }]);
});

test('vu en classe : les 14 derniers jours, aujourd’hui compris (il y a 13 jours oui, 14 et 20 non)', () => {
  const points = [pointDu(il_y_a(13, 8), [vu('Sciences', 's-01')]), pointDu(il_y_a(14, 20), [vu('Sciences', 's-02')]), pointDu(il_y_a(20), [vu('Sciences', 's-03')]), pointDu(il_y_a(0, 9), [vu('Sciences', 's-04')])];
  assert.deepEqual(vuEnClasse(points, 'Sciences', maintenant), [{ id: 's-04', jour: '2026-11-29' }, { id: 's-01', jour: '2026-11-16' }]);
});

test('vu en classe : un attendu de deux Points ne compte qu’une fois, au jour le plus récent ; du plus récent au plus ancien', () => {
  const points = [pointDu(il_y_a(2), [vu('Sciences', 's-01')]), pointDu(il_y_a(9), [vu('Sciences', 's-01'), vu('Sciences', 's-02')])];
  assert.deepEqual(vuEnClasse(points, 'Sciences', maintenant), [{ id: 's-01', jour: '2026-11-27' }, { id: 's-02', jour: '2026-11-20' }]);
});

test('vu en classe : sans attendu, d’une autre Catégorie ou sans notion (« rien vu »), ignoré ; aucun Point, rien', () => {
  const points = [pointDu(il_y_a(1), [vu('Sciences', undefined), vu('Français', 'f-01'), vu('Sciences', 's-02', { notion: null })])];
  assert.deepEqual(vuEnClasse(points, 'Sciences', maintenant), []);
  assert.deepEqual(vuEnClasse(undefined, 'Sciences', maintenant), []);
});

test('vu en classe : le jour est local, un Point confirmé à 23 h 30 reste ce jour-là', () => {
  assert.deepEqual(vuEnClasse([pointDu(il_y_a(6, 23, 30), [vu('Sciences', 's-01')])], 'Sciences', maintenant), [{ id: 's-01', jour: '2026-11-23' }]);
});

test('programme d’une matière : « Vu en classe » avec état, Leçon et jour, seulement les attendus de la liste ; ils restent sous leur thème', () => {
  const lecons = [leconSur('l4', { id: 's-04', texte: 'Distinguer un mélange d’un corps pur' }, { atteint: true })];
  const points = [pointDu(il_y_a(6), [vu('Sciences', 's-04'), vu('Sciences', 's-99')])];
  const p = programmeDeMatiere({ listes, niveau: 'Secondaire 1', categorie: 'Sciences', lecons, points, maintenant });
  assert.deepEqual(p.vuEnClasse.map((x) => [x.id, x.etat, x.lecon, x.jour, x.texte]), [['s-04', 'atteint', 'l4', '2026-11-23', 'Distinguer un mélange d’un corps pur']]);
  assert.ok(p.themes.find((t) => t.theme === 'Chimie').attendus.some((x) => x.id === 's-04'));
});

// ── État partagé d'un attendu (#351) ───────────────────────────────────────────────────────
const T1 = 'Formuler une hypothèse';
const T2 = 'Décrire un écosystème';
const bilan = (id, o = {}) => ({
  id, archivee: null, derniereActivite: '2026-11-20T10:00:00.000Z', objectifs: [], scores: [],
  bilan: { categorie: 'Sciences', attendus: [{ id: 's-01', texte: T1 }, { id: 's-02', texte: T2 }, { texte: 'Compétence du bulletin' }], rates: [1] }, ...o,
});
const quiz = (...qs) => [{ questions: qs.map(([id, juste]) => ({ id, juste })) }];

test('ordre des états : retenu > atteint > à confirmer > pas commencé', () => {
  assert.deepEqual(ORDRE_ETATS, ['retenu', 'atteint', 'a-confirmer', 'pas-commence']);
  assert.equal(meilleurEtat('pas-commence', 'a-confirmer'), 'a-confirmer');
  assert.equal(meilleurEtat('a-confirmer', 'retenu', 'atteint'), 'retenu');
  assert.equal(meilleurEtat(), 'pas-commence');
});

test('Bilan : un attendu raté devient atteint avec son Objectif ; les compétences sans id sont ignorées', () => {
  const l = bilan('b', { objectifs: [objectif(T1, { atteint: true })] });
  assert.deepEqual(etatsDeLecon(l).map((e) => [e.id, e.etat]), [['s-01', 'atteint'], ['s-02', 'pas-commence']]);
});

test('Bilan : un attendu interrogé au quiz et non raté vaut à confirmer, pas un attendu non interrogé', () => {
  const l = bilan('b', { objectifs: [objectif(T1)], scores: quiz(['a1', false], ['a2-1', true]) });
  assert.deepEqual(etatsDeLecon(l).map((e) => [e.id, e.etat]), [['s-01', 'pas-commence'], ['s-02', 'a-confirmer']]);
  const sansQuiz = bilan('b2', { objectifs: [objectif(T1)] });
  assert.equal(etatsDeLecon(sansQuiz)[1].etat, 'pas-commence');
});

test('état partagé : le meilleur des Leçons non archivées, Leçon d’attendu et Bilan, Bilan d’épreuve compris', () => {
  const attendue = lecon('l', 's-01', [objectif(T1, { aConfirmer: true })], { attendu: { id: 's-01', texte: T1 } });
  const b = bilan('b', { objectifs: [objectif(T1, { atteint: true })] });
  assert.equal(etatPartage([attendue, b], 's-01').etat, 'atteint');
  assert.equal(etatPartage([attendue], 's-01').etat, 'a-confirmer');
  const archive = { ...b, archivee: '2026-11-25T10:00:00.000Z' };
  assert.equal(etatPartage([attendue, archive], 's-01').etat, 'a-confirmer');
  const epreuve = bilan('e', { bilan: { categorie: 'Sciences', epreuve: 'ceb', attendus: [{ id: 's-01', texte: T1 }], rates: [1] }, objectifs: [objectif(T1, { atteint: true, retenu: true })] });
  assert.equal(etatPartage([attendue, epreuve], 's-01').etat, 'retenu');
  assert.deepEqual(etatPartage([], 's-01'), { etat: 'pas-commence', objectif: {} });
});

test('Bilan sans rates (quiz pas encore revenu) : les ratés se lisent dans le score', () => {
  const l = bilan('b', { bilan: { categorie: 'Sciences', attendus: [{ id: 's-01', texte: T1 }, { id: 's-02', texte: T2 }] }, scores: quiz(['a1', false], ['a2', true]) });
  assert.deepEqual(etatsDeLecon(l).map((e) => e.etat), ['pas-commence', 'a-confirmer']);
});

test('ouvrir un attendu : le Bilan non atteint le plus récent ; sinon la Leçon d’attendu ; sinon rien', () => {
  const ancien = bilan('ancien', { creee: '2026-11-01T10:00:00.000Z', derniereActivite: '2026-11-01T10:00:00.000Z', objectifs: [objectif(T1)] });
  const recent = bilan('recent', { creee: '2026-11-20T10:00:00.000Z', objectifs: [objectif(T1)] });
  const atteint = bilan('atteint', { derniereActivite: '2026-11-28T10:00:00.000Z', objectifs: [objectif(T1, { atteint: true })] });
  const archive = bilan('archive', { derniereActivite: '2026-11-29T10:00:00.000Z', archivee: '2026-11-30T10:00:00.000Z', objectifs: [objectif(T1)] });
  const dAttendu = lecon('att', 's-01', [objectif(T1)], { attendu: { id: 's-01', texte: T1 } });
  assert.equal(leconAOuvrir([ancien, recent, atteint, archive, dAttendu], 's-01').id, 'recent');
  assert.equal(leconAOuvrir([atteint, dAttendu], 's-01').id, 'att');
  const reussiAuQuiz = bilan('q', { objectifs: [objectif(T1)], scores: quiz(['a1', false], ['a2', true]) });
    assert.equal(leconAOuvrir([reussiAuQuiz], 's-02'), null);
});

test('programme d’une matière : l’état partagé nourrit le résumé, et la rangée ouvre le Bilan', () => {
  const b = bilan('b', { objectifs: [objectif('Formuler une hypothèse', { atteint: true })], bilan: { categorie: 'Sciences', attendus: [{ id: 's-01', texte: 'Formuler une hypothèse' }], rates: [1] } });
  const p = programmeDeMatiere({ listes, niveau: 'Secondaire 1', categorie: 'Sciences', lecons: [b] });
  assert.deepEqual(p.resume, { total: 4, atteints: 1, retenus: 0 });
  assert.equal(p.themes[0].attendus[0].lecon, null, 'atteint dans le Bilan : plus d’Objectif à poursuivre, pas de Leçon d’attendu');
});

test('Bilan de matière sans raté : un attendu réussi au quiz reste à confirmer même quand la suite l’écrit en Objectif pas commencé', () => {
  const l = bilan('b', { objectifs: [objectif(T1), objectif(T2)], scores: quiz(['a1', true], ['a2', true]), bilan: { categorie: 'Sciences', attendus: [{ id: 's-01', texte: T1 }, { id: 's-02', texte: T2 }], rates: [] } });
  assert.deepEqual(etatsDeLecon(l).map((e) => [e.id, e.etat, e.objectifDeLecon]), [['s-01', 'a-confirmer', true], ['s-02', 'a-confirmer', true]]);
  const raté = bilan('r', { objectifs: [objectif(T1), objectif(T2)], scores: quiz(['a1', false], ['a2', true]) });
  assert.deepEqual(etatsDeLecon(raté).map((e) => e.etat), ['pas-commence', 'a-confirmer'], 'un raté reste pas commencé');
  const atteint = bilan('a', { objectifs: [objectif(T1, { atteint: true })], scores: quiz(['a1', true]) });
  assert.equal(etatsDeLecon(atteint)[0].etat, 'atteint', 'le meilleur état gagne');
  assert.equal(leconAOuvrir([l], 's-01').id, 'b', 'la règle d’ouverture ne change pas');
});

test('ouvrir un attendu : « le plus récent » se lit à la création de la Leçon, pas à sa dernière activité', () => {
  const vieux = bilan('vieux', { creee: '2026-11-01T10:00:00.000Z', derniereActivite: '2026-11-30T10:00:00.000Z', objectifs: [objectif(T1)] });
  const neuf = bilan('neuf', { creee: '2026-11-20T10:00:00.000Z', derniereActivite: '2026-11-21T10:00:00.000Z', objectifs: [objectif(T1)] });
  assert.equal(leconAOuvrir([vieux, neuf], 's-01').id, 'neuf');
});
