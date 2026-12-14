// « Ton prof te recommande » (#339, ADR 0008) : le calcul des recommandations, pur, sur des Leçons déjà lues.
// Exemple de référence de la spec #338 : lundi 14/12.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommandations, vueEleve } from '../lib/recommandations.js';
import { RECO_CONTROLE_JOURS, RECO_MARGE_URGENTE, OBJECTIFS_PAR_SEANCE, RAPPEL_VISE_AU_CONTROLE, RECOMMANDATIONS_MAX, INTERRO_SANS_DATE_JOURS } from '../lib/veille.js';

const heure = (jour, h = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, h).getTime(); };
const MAINTENANT = heure('2026-12-14'); // lundi
const objectifs = (...atteints) => atteints.map((atteint, i) => ({ texte: `O${i}`, atteint }));
const lecon = (id, categorie, extra = {}) => ({ id, titre: `Titre ${id}`, categorie, mode: 'revision', objectifs: objectifs(false), questions: [], versAcquis: { etape: 'quiz', restantes: 1, pretes: 0 }, planificateur: 'fsrs6', archivee: null, ...extra });
const quiz = (id, categorie, extra = {}) => lecon(id, categorie, { mode: 'cours', ...extra });
const ids = (liste) => liste.map((r) => r.cible);

test('seuils : contrôle sous 10 jours, marge 1, 2 Objectifs par séance, rappel 80 %, 3 au plus', () => {
  assert.deepEqual([RECO_CONTROLE_JOURS, RECO_MARGE_URGENTE, OBJECTIFS_PAR_SEANCE, RAPPEL_VISE_AU_CONTROLE, RECOMMANDATIONS_MAX], [10, 1, 2, 0.8, 3]);
});

test('contrôle mercredi, 3 Objectifs non atteints : 2 séances, marge 0, rang 1, Continuer', () => {
  const [r] = recommandations({ lecons: [lecon('nb', 'Mathématiques', { dateControle: '2026-12-16', objectifs: objectifs(false, false, false) })], maintenant: MAINTENANT });
  assert.equal(r.cible, 'lecon:nb');
  assert.equal(r.rang, 1);
  assert.equal(r.action, 'continuer');
  assert.equal(r.libelle, 'Prépare ton contrôle de Mathématiques');
  assert.equal(r.raison, 'C’est pour mercredi');
});

test('marge : à 1 jour rang 1, à 2 jours rang 2', () => {
  // contrôle vendredi 18 (4 jours), 4 Objectifs = 2 séances → marge 2 : rang 2 ; 6 Objectifs = 3 séances → marge 1 : rang 1.
  const rang = (n) => recommandations({ lecons: [lecon('a', 'Mathématiques', { dateControle: '2026-12-18', objectifs: objectifs(...Array(n).fill(false)) })], maintenant: MAINTENANT })[0].rang;
  assert.equal(rang(4), 2);
  assert.equal(rang(6), 1);
});

test('contrôle au-delà de 10 jours ou passé : plus une recommandation de contrôle', () => {
  const l = (d) => quiz('a', 'Mathématiques', { dateControle: d, point: { categorie: 'Mathématiques' } });
  assert.equal(recommandations({ lecons: [l('2026-12-24')], maintenant: MAINTENANT })[0].libelle, 'Prépare ton contrôle de Mathématiques');
  for (const d of ['2026-12-25', '2026-12-13']) assert.equal(recommandations({ lecons: [l(d)], maintenant: MAINTENANT })[0].libelle, 'Mathématiques : Titre a', d);
});

test('rappel prévu sous 80 % au contrôle : une séance de plus', () => {
  // 2 Objectifs → 1 séance ; contrôle dans 3 jours : marge 2. Une Question répondue il y a 20 jours est oubliée au contrôle : 2 séances, marge 1.
  const oubliee = { journal: [{ date: new Date(heure('2026-11-24')).toISOString(), juste: true }] };
  const fraiche = { journal: [{ date: new Date(MAINTENANT).toISOString(), juste: true }] };
  const base = { dateControle: '2026-12-17', objectifs: objectifs(false, false) };
  const rang = (questions) => recommandations({ lecons: [lecon('a', 'Mathématiques', { ...base, questions })], maintenant: MAINTENANT })[0].rang;
  assert.equal(rang([]), 2);
  assert.equal(rang([oubliee]), 1);
  assert.equal(rang([fraiche]), 2, 'répondue aujourd’hui, le rappel au contrôle reste au-dessus de 80 %');
});

test('Leçon sans Objectifs encore fixés : 2 séances', () => {
  const sans = lecon('a', 'Mathématiques', { dateControle: '2026-12-16', objectifs: [] });
  const [r] = recommandations({ lecons: [sans], maintenant: MAINTENANT });
  assert.equal(r.rang, 1); // 2 jours − 2 séances = 0
  const [loin] = recommandations({ lecons: [{ ...sans, dateControle: '2026-12-18' }], maintenant: MAINTENANT });
  assert.equal(loin.rang, 2); // 4 jours − 2 = 2
});

test('contrôle sans Objectif à atteindre : Révision de la Leçon si des Questions sont prêtes, sinon rien', () => {
  const finie = { objectifs: objectifs(true), dateControle: '2026-12-17' };
  const [r] = recommandations({ lecons: [lecon('a', 'Mathématiques', { ...finie, versAcquis: { etape: 'rejouer', restantes: 1, pretes: 4 } })], maintenant: MAINTENANT });
  assert.equal(r.action, 'reviser');
  for (const etape of ['demain', 'bientot']) assert.deepEqual(recommandations({ lecons: [lecon('a', 'Mathématiques', { ...finie, versAcquis: { etape, restantes: 0, pretes: 0 } })], maintenant: MAINTENANT }), [], etape);
  assert.deepEqual(recommandations({ lecons: [lecon('a', 'Mathématiques', { ...finie, versAcquis: null })], maintenant: MAINTENANT }), [], 'déjà Acquise');
});

test('Lacune : suggestion active, la Leçon du chapitre, rang 2, raison jamais dite à l’Élève', () => {
  const s = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'mélanges et corps purs', lecon: 'sci', date: new Date(MAINTENANT - 86_400_000).toISOString() };
  const liste = recommandations({ lecons: [quiz('sci', 'Sciences')], suggestions: [s], maintenant: MAINTENANT });
  assert.equal(liste.length, 1);
  assert.equal(liste[0].rang, 2);
  assert.equal(liste[0].libelle, 'Mélanges et corps purs : on le revoit ensemble ?');
  assert.equal(liste[0].raison, null);
  assert.ok(liste[0].raisons.some((x) => x.source === 'lacune' && !x.dicible));
  assert.deepEqual(Object.keys(vueEleve(liste)[0]).sort(), ['action', 'cible', 'lecon', 'libelle', 'raison']);
});

test('Lacune suivie ou expirée, ou Leçon disparue : pas de recommandation', () => {
  const s = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'n', lecon: 'sci', date: new Date(MAINTENANT - 15 * 86_400_000).toISOString() };
  assert.deepEqual(recommandations({ lecons: [quiz('sci', 'Sciences', { objectifs: objectifs(true), versAcquis: null })], suggestions: [s], maintenant: MAINTENANT }), []);
  const recente = { ...s, date: new Date(MAINTENANT - 86_400_000).toISOString() };
  assert.deepEqual(recommandations({ lecons: [], suggestions: [recente], maintenant: MAINTENANT }), []);
  const suivie = quiz('sci', 'Sciences', { scores: [{ page: 'p.html', date: new Date(MAINTENANT).toISOString(), score: 1 }] });
  assert.deepEqual(recommandations({ lecons: [suivie], suggestions: [recente], maintenant: MAINTENANT }).filter((r) => r.libelle.includes('revoit')), []);
});

test('Leçon scolaire avec un Objectif non atteint : Continuer, rang 3 ; mémoire seule et Leçons libres jamais', () => {
  const liste = recommandations({ lecons: [
    quiz('texte', 'Français', { point: { categorie: 'Français' } }),
    quiz('attendue', 'Mathématiques', { attendu: { id: 'a', categorie: 'Mathématiques' } }),
    quiz('libre', 'Sciences'),
    quiz('finie', 'Histoire', { point: { categorie: 'Histoire' }, objectifs: objectifs(true), versAcquis: null }),
    quiz('archivee', 'Anglais', { point: { categorie: 'Anglais' }, archivee: '2026-12-01T00:00:00Z' }),
    quiz('sansObjectifs', 'Musique', { point: { categorie: 'Musique' }, objectifs: [] }),
  ], maintenant: MAINTENANT });
  assert.deepEqual(ids(liste), ['lecon:attendue', 'lecon:texte']);
  assert.deepEqual(liste.map((r) => [r.rang, r.action, r.libelle]), [[3, 'continuer', 'Mathématiques : Titre attendue'], [3, 'continuer', 'Français : Titre texte']]);
});

test('Bilan ouvert dont le quiz n’est pas fait : pas encore d’Objectifs, mais Continuer, rang 3', () => {
  const bilan = (id, categorie, extra = {}) => quiz(id, categorie, { titre: `Bilan ${categorie}`, objectifs: [], versAcquis: null, bilan: { categorie, attendus: [{ id: 'a1', texte: 'A1' }], ...extra } });
  const liste = recommandations({ lecons: [
    bilan('sci', 'Sciences'),
    bilan('fait', 'Histoire', { rates: [1] }), // quiz fait, Objectifs pas encore écrits : rien à continuer pour l'instant
  ], maintenant: MAINTENANT });
  assert.deepEqual(liste.map((r) => [r.cible, r.rang, r.action, r.libelle]), [['lecon:sci', 3, 'continuer', 'Sciences : Bilan Sciences']]);
});

test('convergence : contrôle et Lacune sur la même Leçon font une seule recommandation, avec toutes ses raisons', () => {
  const s = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'n', lecon: 'sci', date: new Date(MAINTENANT).toISOString() };
  const liste = recommandations({ lecons: [lecon('sci', 'Sciences', { dateControle: '2026-12-20', objectifs: objectifs(false, false, false, false, false, false, false, false) })], suggestions: [s], maintenant: MAINTENANT });
  assert.equal(liste.length, 1);
  assert.equal(liste[0].libelle, 'Prépare ton contrôle de Sciences');
  assert.deepEqual(liste[0].raisons.map((x) => x.source).sort(), ['controle', 'lacune']);
  assert.equal(liste[0].raison, 'C’est pour dimanche');
});

test('sélection : 3 au plus, et une seule par matière sauf au rang 1', () => {
  const lecons = [
    quiz('f1', 'Français', { point: { categorie: 'Français' } }), quiz('f2', 'Français', { point: { categorie: 'Français' } }),
    quiz('m', 'Mathématiques', { point: { categorie: 'Mathématiques' } }), quiz('h', 'Histoire', { point: { categorie: 'Histoire' } }), quiz('g', 'Géographie', { point: { categorie: 'Géographie' } }),
  ];
  const liste = recommandations({ lecons, maintenant: MAINTENANT });
  assert.equal(liste.length, 3);
  assert.equal(new Set(liste.map((r) => r.matiere)).size, 3);
  assert.deepEqual(ids(liste), ['lecon:f1', 'lecon:g', 'lecon:h'], 'départage alphabétique de la cible');
  const o = objectifs(false, false, false, false);
  const urgents = [lecon('u1', 'Français', { dateControle: '2026-12-15', objectifs: o }), lecon('u2', 'Français', { dateControle: '2026-12-16', objectifs: o }), lecon('u3', 'Français', { dateControle: '2026-12-17', objectifs: o }), lecon('u4', 'Histoire', { dateControle: '2026-12-18', objectifs: objectifs(...Array(6).fill(false)) })];
  assert.deepEqual(ids(recommandations({ lecons: urgents, maintenant: MAINTENANT })), ['lecon:u1', 'lecon:u2', 'lecon:u3'], 'rang 1 : plusieurs d’une matière, le plus proche d’abord, 3 au plus malgré un 4e urgent');
});

test('une place au moins pour une Matière à soutenir qui a un besoin faisable', () => {
  const lecons = [
    lecon('a', 'Mathématiques', { dateControle: '2026-12-22' }), lecon('b', 'Français', { dateControle: '2026-12-22' }), lecon('c', 'Histoire', { dateControle: '2026-12-22' }),
    quiz('s', 'Sciences', { bilan: { categorie: 'Sciences' } }), // son Bilan est ouvert : pas de « point de départ » à proposer
  ];
  assert.deepEqual(ids(recommandations({ lecons, maintenant: MAINTENANT })), ['lecon:a', 'lecon:b', 'lecon:c'], 'sans soutien : les trois contrôles');
  const avec = recommandations({ lecons, soutenir: ['Sciences'], maintenant: MAINTENANT });
  assert.equal(avec.length, 3);
  assert.ok(avec.some((r) => r.cible === 'lecon:s'), 'la place du soutien');
  // Un besoin non faisable ne prend pas la place : la Matière à soutenir n'a rien à proposer.
  const sansRien = recommandations({ lecons: [...lecons.slice(0, 3), quiz('s', 'Sciences', { bilan: { categorie: 'Sciences' }, objectifs: objectifs(true), versAcquis: null })], soutenir: ['Sciences'], maintenant: MAINTENANT });
  assert.deepEqual(ids(sansRien), ['lecon:a', 'lecon:b', 'lecon:c']);
});

test('exemple de référence de la spec : Mathématiques (rang 1), Sciences (Lacune, soutien), Français', () => {
  const s = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'mélanges et corps purs', lecon: 'sci', date: new Date(heure('2026-12-07')).toISOString() };
  const lecons = [
    lecon('nombres', 'Mathématiques', { titre: 'Les nombres rationnels', dateControle: '2026-12-16', objectifs: objectifs(false, false, false) }),
    quiz('sci', 'Sciences', { point: { categorie: 'Sciences' } }),
    quiz('texte', 'Français', { titre: 'Le texte narratif', point: { categorie: 'Français' } }),
  ];
  const liste = recommandations({ lecons, suggestions: [s], soutenir: ['Sciences'], maintenant: MAINTENANT });
  assert.deepEqual(liste.map((r) => [r.cible, r.rang]), [['lecon:nombres', 1], ['lecon:sci', 2], ['lecon:texte', 3]]);
  assert.equal(vueEleve(liste)[1].libelle, 'Mélanges et corps purs : on le revoit ensemble ?');
});

// Interro décrite (#345)
const interro = (id, extra = {}) => lecon(id, 'Sciences', { titre: 'Les volcans', sujet: 'Révision', objectifs: objectifs(false, false), creee: new Date(heure('2026-12-12')).toISOString(), interro: { categorie: 'Sciences', mots: 'les volcans' }, sansDocument: true, ...extra });

test('Interro décrite sans date : « tu connais la date ? », rang 2, geste « date »', () => {
  const [r] = recommandations({ lecons: [interro('v')], maintenant: MAINTENANT });
  assert.deepEqual([r.cible, r.rang, r.action, r.libelle], ['lecon:v', 2, 'date', 'Ton interro sur Les volcans : tu connais la date ?']);
});

test('Interro décrite sans date : ni titre utile ni mots (photo seule), la matière la nomme', () => {
  const l = interro('v', { titre: 'Révision' });
  const [r] = recommandations({ lecons: [{ ...l, interro: { ...l.interro, mots: '  ' } }], maintenant: MAINTENANT });
  assert.equal(r.libelle, `Ton interro sur ${l.interro.categorie} : tu connais la date ?`);
});

test('Interro décrite sans date : sans titre écrit par le prof, ce sont les mots de l’Élève qui la nomment', () => {
  const [r] = recommandations({ lecons: [interro('v', { titre: 'Révision' })], maintenant: MAINTENANT });
  assert.equal(r.libelle, 'Ton interro sur les volcans : tu connais la date ?');
});

test('la date posée, le besoin est fait : Interro datée = un contrôle comme les autres', () => {
  const [r] = recommandations({ lecons: [interro('v', { dateControle: '2026-12-16', objectifs: objectifs(false, false, false) })], maintenant: MAINTENANT });
  assert.deepEqual([r.rang, r.action, r.libelle], [1, 'continuer', 'Prépare ton contrôle de Sciences']);
  const [loin] = recommandations({ lecons: [interro('v', { dateControle: '2026-12-18' })], maintenant: MAINTENANT });
  assert.equal(loin.rang, 2); // marge de 3 jours, 1 séance : un contrôle sans urgence
});

test(`sans date au bout de ${INTERRO_SANS_DATE_JOURS} jours : une Leçon scolaire ordinaire (rang 3, Continuer)`, () => {
  const vieille = new Date(heure('2026-11-30')).toISOString();
  const [r] = recommandations({ lecons: [interro('v', { creee: vieille })], maintenant: MAINTENANT });
  assert.deepEqual([r.rang, r.action, r.libelle], [3, 'continuer', 'Sciences : Les volcans']);
  const jeune = new Date(heure('2026-12-01')).toISOString(); // 13 jours : encore une Interro décrite
  assert.equal(recommandations({ lecons: [interro('v', { creee: jeune })], maintenant: MAINTENANT })[0].action, 'date');
});

test('une Leçon de révision sans Document source porte le lien « photo », qui ne prend aucune des places', () => {
  const lecons = [
    interro('a', { dateControle: '2026-12-16', objectifs: objectifs(false, false, false) }),
    lecon('b', 'Mathématiques', { dateControle: '2026-12-17', objectifs: objectifs(false, false, false), creee: '2026-12-01T00:00:00Z' }),
    lecon('c', 'Français', { dateControle: '2026-12-17', objectifs: objectifs(false, false, false) }),
    lecon('d', 'Histoire', { dateControle: '2026-12-17', objectifs: objectifs(false, false, false) }),
  ];
  const liste = recommandations({ lecons, maintenant: MAINTENANT });
  assert.equal(liste.length, RECOMMANDATIONS_MAX);
  assert.deepEqual(liste.filter((r) => r.photo).map((r) => r.cible), ['lecon:a']);
  assert.equal(vueEleve(liste).find((r) => r.lecon === 'a').photo, true);
});

test('raisons pour le parent : la Lacune dit sa date et son score, la Matière à soutenir est une raison, sans changer le signal', () => {
  const l = { id: 'a', titre: 'Titre a', categorie: 'Sciences', mode: 'cours', objectifs: [{ texte: 'O', atteint: false }], questions: [], scores: [], versAcquis: { etape: 'quiz', restantes: 1, pretes: 0 }, planificateur: 'fsrs6', archivee: null };
  const suggestion = { cle: 'k', semaine: '2026-W50', categorie: 'Sciences', notion: 'les mélanges', lecon: 'a', justes: 1, repondues: 4, date: new Date(2026, 11, 7, 10).toISOString() };
  const maintenant = new Date(2026, 11, 8, 12).getTime();
  const [r] = recommandations({ lecons: [l], suggestions: [suggestion], soutenir: ['Sciences'], maintenant });
  assert.deepEqual(r.raisons.map((x) => x.texte), ['Lacune : les mélanges, relevée le 7/12 (1 sur 4)', 'Matière à soutenir']);
  assert.equal(r.raison, null, 'rien de dicible à l’Élève');
  const [sans] = recommandations({ lecons: [l], suggestions: [suggestion], soutenir: [], maintenant });
  assert.equal(sans.signal, r.signal);
});
