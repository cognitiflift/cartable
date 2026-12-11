// Vue parent des recommandations (#342, spec #338 §5 et §6) : cibles écartées, historique, matières sans donnée de classe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ecarterCible, retablirCible, ecarteurDesCibles, vueParent, matieresSansDonnee } from '../lib/recommandations-parent.js';
import { journalVide, majJournal, recommandations, ciblesEnBesoin, ecarteurDuJournal } from '../lib/recommandations.js';

const heure = (jour, h = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, h).getTime(); };
const lecon = (id, categorie) => ({ id, titre: `Titre ${id}`, categorie, mode: 'cours', objectifs: [{ texte: 'O', atteint: false }], questions: [], scores: [], versAcquis: { etape: 'quiz', restantes: 1, pretes: 0 }, planificateur: 'fsrs6', archivee: null, point: { categorie } });

test('Ne plus recommander : la cible est notée une fois, Rétablir la retire', () => {
  const a = ecarterCible(null, { cible: 'lecon:a', libelle: 'Titre a', maintenant: heure('2026-12-14') });
  assert.deepEqual(a.ecartees.map((e) => [e.cible, e.libelle]), [['lecon:a', 'Titre a']]);
  assert.equal(ecarterCible(a, { cible: 'lecon:a', libelle: 'x', maintenant: heure('2026-12-14') }), a);
  assert.deepEqual(retablirCible(a, 'lecon:a').ecartees, []);
  assert.equal(retablirCible(null, 'lecon:a'), null);
});

test('une cible écartée n’est jamais recommandée et part sans bruit de la liste figée', () => {
  const lecons = [lecon('a', 'Mathématiques'), lecon('b', 'Français')];
  const maintenant = heure('2026-12-14');
  const calcul = (journal, m) => {
    const ecartee = ecarteurDesCibles(journal);
    const entree = { lecons, maintenant: m };
    const candidates = recommandations({ ...entree, ecarter: (c) => ecartee(c) || ecarteurDuJournal(journal, m)(c) });
    const existent = new Set([...ciblesEnBesoin(entree)].filter((c) => !ecartee({ cible: c })));
    return majJournal(journal, candidates, { maintenant: m, lecons, existent })[0];
  };
  const j1 = calcul(journalVide(), maintenant);
  assert.deepEqual(j1.liste.map((e) => e.cible), ['lecon:a', 'lecon:b']);
  const j2 = calcul(ecarterCible(j1, { cible: 'lecon:a', libelle: 'Titre a', maintenant }), heure('2026-12-14', 15));
  assert.deepEqual(j2.liste.map((e) => e.cible), ['lecon:b']);
  assert.equal(j2.ecartees.length, 1, 'la liste des cibles écartées survit au calcul');
  assert.equal(j2.suivi.find((f) => f.cible === 'lecon:a').issue, 'disparue');
  // Même sans journal du jour, les cibles écartées sont gardées.
  const j3 = calcul(ecarterCible(null, { cible: 'lecon:a', libelle: 'a', maintenant }), maintenant);
  assert.deepEqual(j3.liste.map((e) => e.cible), ['lecon:b']);
  // Rétablie : elle revient (le lendemain).
  const j4 = calcul(retablirCible(j3, 'lecon:a'), heure('2026-12-15'));
  assert.deepEqual(j4.liste.map((e) => e.cible), ['lecon:a', 'lecon:b']);
});

test('vueParent : celles du jour avec toutes leurs raisons, l’historique de 14 jours avec l’issue, les cibles écartées', () => {
  const l = lecon('a', 'Mathématiques');
  const journal = {
    jour: '2026-12-14',
    liste: [{ cible: 'lecon:a', lecon: 'a', matiere: 'Mathématiques', source: 'controle', rang: 1, action: 'continuer', libelle: 'Prépare ton contrôle de Mathématiques', raison: 'C’est pour mercredi',
      raisons: [{ source: 'controle', signal: 'c', dicible: true, texte: 'C’est pour mercredi' }, { source: 'lacune', signal: 'l', dicible: false, texte: 'Lacune : les fractions' }], nouveau: false, faiteLe: null }],
    suivi: [
      { cible: 'lecon:a', lecon: 'a', signal: 'c', depuis: new Date(heure('2026-12-13')).toISOString(), jours: ['2026-12-13', '2026-12-14'], issue: null, fin: null },
      { cible: 'lecon:z', lecon: 'z', signal: 's', depuis: new Date(heure('2026-12-01')).toISOString(), jours: ['2026-12-01'], issue: 'faite', fin: '2026-12-02' },
      { cible: 'lecon:y', lecon: 'y', signal: 's', depuis: new Date(heure('2026-11-20')).toISOString(), jours: ['2026-11-20'], issue: 'expiree', fin: '2026-12-04' },
      { cible: 'lecon:x', lecon: 'x', signal: 's', depuis: new Date(heure('2026-11-01')).toISOString(), jours: ['2026-11-01'], issue: 'disparue', fin: '2026-11-02' },
    ],
    ecartees: [{ cible: 'lecon:q', libelle: 'Titre q', date: '2026-12-10' }],
  };
  const v = vueParent(journal, { lecons: [l, { ...lecon('z', 'Français'), titre: 'Les verbes' }], maintenant: heure('2026-12-14', 18) });
  assert.deepEqual(v.aujourdhui.map((e) => [e.cible, e.libelle, e.raisons]), [['lecon:a', 'Prépare ton contrôle de Mathématiques', ['C’est pour mercredi', 'Lacune : les fractions']]]);
  assert.deepEqual(v.historique.map((h) => [h.cible, h.nom, h.issue, h.jours]), [
    ['lecon:a', 'Titre a', null, 2], ['lecon:z', 'Les verbes', 'faite', 1], ['lecon:y', 'lecon:y', 'expiree', 1]]);
  assert.deepEqual(v.ecartees, [{ cible: 'lecon:q', libelle: 'Titre q' }]);
  const ecartee = vueParent({ ...journal, ecartees: [{ cible: 'lecon:a', libelle: 'Titre a' }] }, { lecons: [l], maintenant: heure('2026-12-14', 18) });
  assert.deepEqual(ecartee.aujourdhui, [], 'écartée depuis : déjà partie de la liste du jour');
  // Journal d’un autre jour : rien « du jour ».
  assert.deepEqual(vueParent(journal, { lecons: [], maintenant: heure('2026-12-15') }).aujourdhui, []);
  assert.deepEqual(vueParent(null, { lecons: [], maintenant: heure('2026-12-15') }), { aujourdhui: [], historique: [], ecartees: [] });
});

test('matieresSansDonnee : seule une matière de la grille sans Point, contrôle ni Bulletin depuis 4 semaines est signalée', () => {
  const maintenant = heure('2026-12-14');
  const case_ = (...categories) => ({ type: 'cours', matieres: categories.map((categorie) => ({ categorie })) });
  const grille = { periodes: [{ numero: 1, cases: { lundi: case_('Mathématiques'), mardi: case_('Français'), mercredi: case_('Éveil', 'Mathématiques'), jeudi: { type: 'vide' }, vendredi: { type: 'pasUnCours', intitule: 'gestion' } } },
    { numero: 2, cases: { lundi: case_('Néerlandais'), mardi: case_('Arts'), mercredi: { type: 'vide' }, jeudi: { type: 'vide' }, vendredi: { type: 'vide' } } }] };
  const points = [{ semaine: '2026-W49', date: new Date(heure('2026-12-07')).toISOString(), matieres: [{ categorie: 'Mathématiques', notion: 'x', etat: 'vu' }, { categorie: 'Éveil', notion: '', etat: 'rien' }] },
    { semaine: '2026-W40', date: new Date(heure('2026-10-01')).toISOString(), matieres: [{ categorie: 'Français', notion: 'x', etat: 'vu' }] }];
  const lecons = [{ ...lecon('n', 'Néerlandais'), dateControle: '2026-12-20' }, { ...lecon('o', 'Arts'), dateControle: '2026-10-01' }];
  const bulletins = [{ date: new Date(heure('2026-12-01')).toISOString(), releve: { matieres: [{ categorie: 'Éveil' }] } }];
  assert.deepEqual(matieresSansDonnee({ grille, points, lecons, bulletins, maintenant }), ['Arts', 'Français']);
  assert.deepEqual(matieresSansDonnee({ grille: null, points, lecons, bulletins, maintenant }), []);
});
