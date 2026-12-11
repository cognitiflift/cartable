// Journal du jour des recommandations (#341, ADR 0008 volet 2) : liste figée, « Nouveau », ✓, lassitude, expiration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommandations, ciblesEnBesoin, ecarteurDuJournal, majJournal, journalVide, vueJournal } from '../lib/recommandations.js';

const heure = (jour, h = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, h).getTime(); };
const objectifs = (...atteints) => atteints.map((atteint, i) => ({ texte: `O${i}`, atteint }));
const lecon = (id, categorie, extra = {}) => ({ id, titre: `Titre ${id}`, categorie, mode: 'cours', objectifs: objectifs(false), questions: [], scores: [], versAcquis: { etape: 'quiz', restantes: 1, pretes: 0 }, planificateur: 'fsrs6', archivee: null, point: { categorie }, ...extra });
const controle = (id, categorie, date) => lecon(id, categorie, { mode: 'revision', dateControle: date, objectifs: objectifs(false, false, false), point: undefined });
const ids = (j) => j.liste.map((e) => e.cible);

// Un affichage de l'accueil à `quand` : calcul, puis mise à jour du journal.
function affichage(journal, quand, entree, extra = {}) {
  const maintenant = typeof quand === 'string' ? heure(quand) : quand;
  const candidates = recommandations({ ...entree, maintenant, ecarter: ecarteurDuJournal(journal, maintenant) });
  const [apres, evenements] = majJournal(journal, candidates, { maintenant, lecons: entree.lecons, existent: ciblesEnBesoin({ ...entree, maintenant }), ...extra });
  return { journal: apres, ...evenements };
}
const score = (date, valeur, extra = {}) => ({ date: new Date(date).toISOString(), score: valeur, page: 1, ...extra });

test('premier affichage du jour : la liste est figée, sans « Nouveau », avec un événement « affichée » par cible', () => {
  const lecons = [controle('a', 'Mathématiques', '2026-12-16'), lecon('b', 'Français')];
  const { journal, affichees } = affichage(journalVide(), '2026-12-14', { lecons });
  assert.equal(journal.jour, '2026-12-14');
  assert.deepEqual(ids(journal), ['lecon:a', 'lecon:b']);
  assert.ok(journal.liste.every((e) => !e.nouveau && !e.faiteLe));
  assert.deepEqual(affichees, ['lecon:a', 'lecon:b']);
  // Un second affichage ne change rien et ne note rien.
  const encore = affichage(journal, heure('2026-12-14', 18), { lecons });
  assert.equal(encore.journal, journal);
  assert.deepEqual(encore.affichees, []);
});

test('le libellé se met à jour, la place reste', () => {
  const l = controle('a', 'Mathématiques', '2026-12-16');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l] });
  const { journal: apres } = affichage(journal, heure('2026-12-14', 15), { lecons: [{ ...l, titre: 'Autre', mode: 'revision' }] });
  assert.deepEqual(ids(apres), ['lecon:a']);
});

test('une candidate de rang strictement meilleur remplace la plus faible non faite et porte « Nouveau »', () => {
  const base = [lecon('a', 'Français'), lecon('b', 'Sciences'), lecon('c', 'Histoire')]; // trois rang 3
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: base });
  assert.equal(journal.liste.length, 3);
  const avec = [...base, controle('m', 'Mathématiques', '2026-12-16')];
  const { journal: apres } = affichage(journal, heure('2026-12-14', 16), { lecons: avec });
  assert.equal(apres.liste.length, 3);
  assert.ok(ids(apres).includes('lecon:m'));
  assert.equal(apres.liste.find((e) => e.cible === 'lecon:m').nouveau, true);
  assert.equal(apres.liste.filter((e) => e.nouveau).length, 1);
  // Le lendemain, plus de « Nouveau ».
  const demain = affichage(apres, '2026-12-15', { lecons: avec });
  assert.ok(demain.journal.liste.every((e) => !e.nouveau));
});

test('une candidate de même rang attend le lendemain', () => {
  const base = [lecon('a', 'Français'), lecon('b', 'Sciences'), lecon('c', 'Histoire')];
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: base });
  const avec = [...base, lecon('d', 'Géographie')];
  const { journal: apres } = affichage(journal, heure('2026-12-14', 16), { lecons: avec });
  assert.deepEqual(ids(apres), ids(journal));
  assert.equal(apres, journal);
});

test('faite : Continuer, après un quiz de page réussi (80 %) hors Pré-test, depuis l’apparition', () => {
  const l = lecon('a', 'Français');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l] });
  const t = (h) => heure('2026-12-14', h);
  for (const [nom, s] of [['sous 80 %', score(t(13), 70)], ['Pré-test', score(t(13), 100, { pretest: true })], ['avant l’apparition', score(t(8), 100)]]) {
    const r = affichage(journal, t(14), { lecons: [{ ...l, scores: [s] }] });
    assert.equal(r.journal.liste[0].faiteLe, null, nom);
    assert.deepEqual(r.faites, [], nom);
  }
  const r = affichage(journal, t(14), { lecons: [{ ...l, scores: [score(t(13), 80)] }] });
  assert.ok(r.journal.liste[0].faiteLe);
  assert.deepEqual(r.faites, ['lecon:a']);
  assert.deepEqual(vueJournal(r.journal.liste)[0].faite, true);
  // Le ✓ n'est noté qu'une fois.
  assert.deepEqual(affichage(r.journal, t(15), { lecons: [{ ...l, scores: [score(t(13), 80)] }] }).faites, []);
});

test('faite : préparer un contrôle, par un quiz réussi ou par une Révision de la Leçon', () => {
  const l = controle('a', 'Mathématiques', '2026-12-16');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l] });
  const t = (h) => heure('2026-12-14', h);
  assert.ok(affichage(journal, t(14), { lecons: [{ ...l, scores: [score(t(13), 90)] }] }).journal.liste[0].faiteLe, 'quiz');
  const rev = { type: 'revision', lecon: 'a', date: new Date(t(13)).toISOString(), juste: true };
  assert.ok(affichage(journal, t(14), { lecons: [l] }, { evenements: [rev] }).journal.liste[0].faiteLe, 'Révision');
  assert.equal(affichage(journal, t(14), { lecons: [l] }, { evenements: [{ ...rev, lecon: 'autre' }] }).journal.liste[0].faiteLe, null);
});

test('faite : une Révision de la Leçon n’est faite qu’une fois finie (plus aucune Question à rejouer), pas à la première réponse', () => {
  const t = (h) => heure('2026-12-14', h);
  const l = controle('a', 'Mathématiques', '2026-12-16');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l] });
  const rev = { type: 'revision', lecon: 'a', date: new Date(t(13)).toISOString(), juste: true };
  const reste = { ...l, questions: [{ id: 'q1', pourAcquis: true }] };
  assert.equal(affichage(journal, t(14), { lecons: [reste] }, { evenements: [rev] }).journal.liste[0].faiteLe, null, 'une Question reste à rejouer');
  assert.ok(affichage(journal, t(14), { lecons: [{ ...l, questions: [{ id: 'q1', pourAcquis: false }] }] }, { evenements: [rev] }).journal.liste[0].faiteLe, 'finie');
  assert.equal(affichage(journal, t(14), { lecons: [l] }).journal.liste[0].faiteLe, null, 'rien répondu : pas faite');
});

test('3 au plus, une par matière hors rang 1, même en cours de journée', () => {
  const t = (h) => heure('2026-12-14', h);
  // Les 3 sont faites : un rang 1 prend la place d’un ✓ au lieu d’en ajouter une 4e.
  const lecons = [lecon('a', 'Français'), lecon('b', 'Sciences'), lecon('c', 'Histoire')];
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons });
  const faits = lecons.map((l) => ({ ...l, scores: [score(t(13), 90)] }));
  const fini = affichage(journal, t(14), { lecons: faits }).journal;
  const urgent = affichage(fini, t(15), { lecons: [...faits, controle('m', 'Mathématiques', '2026-12-15')] }).journal;
  assert.equal(urgent.liste.length, 3);
  assert.ok(ids(urgent).includes('lecon:m'));
  // Une place libre ne se remplit pas d’une 2e recommandation de la matière d’une entrée non faite.
  const deux = [lecon('b', 'Sciences'), lecon('a', 'Français')]; // Français est la plus faible non faite
  const matin = affichage(journalVide(), '2026-12-14', { lecons: deux }).journal;
  const apres = affichage(matin, t(15), { lecons: [...deux, controle('f', 'Français', '2026-12-22')] }).journal; // rang 2 : meilleur que le rang 3
  assert.equal(apres.liste.filter((e) => e.matiere === 'Français').length, 1, 'une seule Français');
});

test('faite : une Lacune se coche dès une Page de leçon terminée, même sous 80 %', () => {
  const l = lecon('a', 'Sciences');
  const s = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'les mélanges', lecon: 'a', date: new Date(heure('2026-12-13')).toISOString() };
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l], suggestions: [s] });
  assert.equal(journal.liste[0].source, 'lacune');
  const r = affichage(journal, heure('2026-12-14', 15), { lecons: [{ ...l, scores: [score(heure('2026-12-14', 13), 50)] }], suggestions: [s] });
  assert.ok(r.journal.liste[0].faiteLe);
});

test('✓ jusqu’au lendemain, puis la liste repart du calcul du jour', () => {
  const l = lecon('a', 'Français');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l] });
  const lf = { ...l, scores: [score(heure('2026-12-14', 13), 90)] };
  const faite = affichage(journal, heure('2026-12-14', 14), { lecons: [lf] }).journal;
  // Le besoin a pu disparaître (Objectifs atteints) : le ✓ reste.
  const sansBesoin = affichage(faite, heure('2026-12-14', 20), { lecons: [{ ...lf, objectifs: objectifs(true) }] }).journal;
  assert.equal(sansBesoin.liste[0].faiteLe !== null && sansBesoin.liste.length, 1);
  const demain = affichage(sansBesoin, '2026-12-15', { lecons: [{ ...lf, objectifs: objectifs(true) }] }).journal;
  assert.deepEqual(demain.liste, []);
  assert.equal(demain.suivi.find((f) => f.cible === 'lecon:a').issue, 'faite');
});

test('tout fait : pas de remplissage, sauf un besoin de rang 1', () => {
  const lecons = [lecon('a', 'Français'), lecon('b', 'Sciences'), lecon('c', 'Histoire')];
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons });
  const t = (h) => heure('2026-12-14', h);
  const faits = lecons.map((l) => ({ ...l, scores: [score(t(13), 90)] }));
  const fini = affichage(journal, t(14), { lecons: faits }).journal;
  assert.ok(fini.liste.every((e) => e.faiteLe));
  const avecD = [...faits, lecon('d', 'Géographie')];
  assert.equal(affichage(fini, t(15), { lecons: avecD }).journal.liste.length, 3, 'rang 3 : rien ne s’ajoute');
  const avecM = [...faits, controle('m', 'Mathématiques', '2026-12-15')];
  const rang1 = affichage(fini, t(15), { lecons: avecM }).journal;
  assert.ok(ids(rang1).includes('lecon:m'));
  assert.equal(rang1.liste.find((e) => e.cible === 'lecon:m').nouveau, true);
});

test('besoin disparu autrement (archivée, supprimée, date retirée) : la recommandation part sans bruit', () => {
  const l = controle('a', 'Mathématiques', '2026-12-16');
  const { journal } = affichage(journalVide(), '2026-12-14', { lecons: [l, lecon('b', 'Français')] });
  for (const [nom, restantes] of [['archivée', [{ ...l, archivee: '2026-12-14' }]], ['supprimée', []], ['date retirée', [{ ...l, dateControle: null, objectifs: objectifs(true), mode: 'revision' }]]]) {
    const r = affichage(journal, heure('2026-12-14', 15), { lecons: [...restantes, lecon('b', 'Français')] });
    assert.deepEqual(ids(r.journal), ['lecon:b'], nom);
    assert.deepEqual(r.faites, [], nom);
    assert.equal(r.journal.suivi.find((f) => f.cible === 'lecon:a').issue, 'disparue', nom);
  }
});

test('lassitude : 3 jours sans être faite, puis un jour sur deux ; jamais au rang 1', () => {
  const lecons = [lecon('a', 'Français')];
  let j = journalVide();
  const vus = [];
  for (const jour of ['14', '15', '16', '17', '18', '19']) {
    j = affichage(j, `2026-12-${jour}`, { lecons }).journal;
    vus.push(ids(j).length);
  }
  assert.deepEqual(vus, [1, 1, 1, 0, 1, 0]);
  // Rang 1 : toujours là.
  let k = journalVide();
  const urgent = [controle('c', 'Mathématiques', '2026-12-25')];
  for (const jour of ['14', '15', '16', '17', '18']) k = affichage(k, `2026-12-${jour}`, { lecons: urgent.map((l) => ({ ...l, dateControle: `2026-12-${Number(jour) + 1}` })) }).journal;
  assert.deepEqual(ids(k), ['lecon:c']);
});

test('expiration : 14 jours après la première apparition, sauf nouveau signal', () => {
  const lecons = [lecon('a', 'Français')];
  let j = journalVide();
  const jours = Array.from({ length: 20 }, (_, i) => `2026-12-${String(14 + i).padStart(2, '0')}`).filter((d) => d <= '2026-12-31');
  const presents = [];
  for (const jour of jours) { j = affichage(j, jour, { lecons }).journal; presents.push(ids(j).length); }
  // Apparu le 14 ; dernier affichage possible le 27 ; expirée dès le 28.
  assert.equal(presents.at(jours.indexOf('2026-12-27')) , presents[13]);
  assert.deepEqual(presents.slice(jours.indexOf('2026-12-28')), [0, 0, 0, 0]);
  assert.equal(j.suivi.find((f) => f.cible === 'lecon:a').issue, 'expiree');
  // Un nouveau signal (ici une date de contrôle) la fait revenir.
  const retour = affichage(j, '2026-12-31', { lecons: [controle('a', 'Mathématiques', '2027-01-04')] }).journal;
  assert.deepEqual(ids(retour), ['lecon:a']);
});

test('historique de 14 jours : les fiches closes plus anciennes sont retirées', () => {
  const l = lecon('a', 'Français');
  let j = affichage(journalVide(), '2026-12-01', { lecons: [l] }).journal;
  j = affichage(j, '2026-12-01', { lecons: [{ ...l, scores: [score(heure('2026-12-01', 13), 90)] }] }).journal;
  assert.equal(j.suivi[0].issue, 'faite');
  j = affichage(j, '2026-12-15', { lecons: [] }).journal;
  assert.equal(j.suivi.length, 1);
  j = affichage(j, '2026-12-16', { lecons: [] }).journal;
  assert.deepEqual(j.suivi, []);
});

test('Interro décrite (#345) : « tu connais la date ? » est faite quand la date est posée, et garde son ✓ le jour même', () => {
  const interro = (extra = {}) => lecon('v', 'Sciences', { mode: 'revision', titre: 'Les volcans', sujet: 'Révision', creee: new Date(heure('2026-12-12')).toISOString(), interro: { categorie: 'Sciences', mots: 'les volcans' }, sansDocument: true, ...extra });
  const matin = affichage(journalVide(), heure('2026-12-14', 9), { lecons: [interro()] });
  assert.deepEqual(vueJournal(matin.journal.liste).map((e) => [e.action, e.faite, e.photo]), [['date', false, true]]);
  const soir = affichage(matin.journal, heure('2026-12-14', 18), { lecons: [interro({ dateControle: '2026-12-18' })] });
  const premiere = vueJournal(soir.journal.liste).find((e) => e.action === 'date');
  assert.equal(premiere.faite, true);
  assert.deepEqual(soir.faites, ['lecon:v']);
});
