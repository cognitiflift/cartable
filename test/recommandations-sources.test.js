// « Ton prof te recommande » (#340) : Bilans, Épreuve externe, notions vues au Point, Chapitres en difficulté, attendus épinglés,
// rang 4 et bonus. Calcul pur, comme test/recommandations.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommandations, vueEleve, estFaite, ciblesEnBesoin } from '../lib/recommandations.js';
import { RECO_VU_FORT_JOURS, RECO_VU_MAX_JOURS, RECO_VIEILLISSEMENT_JOURS } from '../lib/veille.js';

const heure = (jour, h = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, h).getTime(); };
const MAINTENANT = heure('2026-12-14'); // lundi
const JOUR = 86_400_000;
const objectifs = (...atteints) => atteints.map((atteint, i) => ({ texte: `O${i}`, atteint }));
const lecon = (id, categorie, extra = {}) => ({ id, titre: `Titre ${id}`, categorie, mode: 'libre', objectifs: objectifs(false), questions: [], versAcquis: { etape: 'quiz', restantes: 1, pretes: 0 }, planificateur: 'fsrs6', archivee: null, ...extra });
const scolaire = (id, categorie, extra = {}) => lecon(id, categorie, { point: { categorie }, ...extra });
const ids = (liste) => liste.map((r) => r.cible);
const il = (jours) => new Date(MAINTENANT - jours * JOUR).toISOString();
const point = (jours, ...matieres) => ({ semaine: '2026-W50', date: il(jours), matieres: matieres.map((m) => ({ etat: 'vu', ...m })) });
const reco = (entree) => recommandations({ maintenant: MAINTENANT, ...entree });

test('Seuils : notion vue 7 et 14 jours, vieillissement 4 semaines', () => {
  assert.deepEqual([RECO_VU_FORT_JOURS, RECO_VU_MAX_JOURS, RECO_VIEILLISSEMENT_JOURS], [7, 14, 28]);
});

// ── Bilan ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('Bilan : une Matière à soutenir sans Bilan, « Ton point de départ », rang 3, jamais le mot soutien', () => {
  const [r] = reco({ soutenir: ['Mathématiques'] });
  assert.deepEqual([r.cible, r.rang, r.action, r.lecon, r.libelle], ['bilan:Mathématiques', 3, 'bilan', null, 'Ton point de départ en Mathématiques']);
  assert.deepEqual(r.creation, { bilan: 'Mathématiques' });
  assert.equal(r.raison, null);
  assert.ok(!JSON.stringify(vueEleve([r])).toLowerCase().includes('soutien'), 'ni raison ni libellé ne parlent de soutien');
});

test('Bilan : un Bilan d’épreuve seul ne retire pas « Ton point de départ »', () => {
  const epreuve = lecon('e', 'Mathématiques', { bilan: { categorie: 'Mathématiques', epreuve: 'ceb-2027', perimetre: 'epreuve' } });
  assert.ok(ids(reco({ soutenir: ['Mathématiques'], lecons: [epreuve] })).includes('bilan:Mathématiques'));
});

test('Bilan : déjà ouvert, plus de point de départ ; ses attendus ratés non atteints sont à continuer (rang 3)', () => {
  const bilan = lecon('b', 'Mathématiques', { bilan: { categorie: 'Mathématiques', rates: [1] }, objectifs: objectifs(false, true) });
  const [r, ...autres] = reco({ soutenir: ['Mathématiques'], lecons: [bilan] });
  assert.deepEqual([r.cible, r.rang, r.action, r.libelle, autres.length], ['lecon:b', 3, 'continuer', 'Mathématiques : Titre b', 0]);
  assert.deepEqual(reco({ soutenir: ['Mathématiques'], lecons: [{ ...bilan, objectifs: objectifs(true) }] }), [], 'tous les attendus atteints');
});

test('Bilan : une compétence « Non acquis » du Bulletin est une raison de plus, jamais dite, et un bonus', () => {
  const nonAcquis = { Mathématiques: ['Résoudre une équation'] };
  const [r] = reco({ soutenir: ['Mathématiques'], nonAcquis });
  assert.deepEqual(r.raisons.map((x) => x.source).sort(), ['bilan', 'bulletin', 'soutien']);
  assert.equal(r.raison, null);
  assert.deepEqual(Object.keys(vueEleve([r])[0]).sort(), ['action', 'cible', 'creation', 'lecon', 'libelle', 'raison']);
  assert.ok(!JSON.stringify(vueEleve([r])).includes('équation'));
  // Sans Bilan à faire, rien ne porte la raison : le Bulletin n'est pas une source.
  assert.deepEqual(reco({ nonAcquis }), []);
  // Le bonus départage : deux rang 3 de même matière… ici deux matières, celle du Bulletin passe devant.
  const liste = reco({ soutenir: ['Histoire', 'Mathématiques'], nonAcquis });
  assert.deepEqual(ids(liste), ['bilan:Mathématiques', 'bilan:Histoire']);
});

// ── Épreuve externe ────────────────────────────────────────────────────────────────────────────────────────────────────
const CEB = { id: 'ceb-2027', nom: 'CEB', niveau: '6e primaire', jours: ['2026-12-18'], disciplines: [{ nom: 'Mathématiques', categorie: 'Mathématiques', jour: null }, { nom: 'Français', categorie: 'Français', jour: '2026-12-23' }] };

test('Épreuve externe : le Bilan d’une discipline compte comme un contrôle (marge), avec le nom de l’Épreuve et la date', () => {
  const liste = reco({ epreuves: [CEB] });
  const maths = liste.find((r) => r.cible === 'bilan:Mathématiques');
  // le 18 : 4 jours, 2 séances (sans Objectifs) : marge 2 → rang 2
  assert.deepEqual([maths.rang, maths.action, maths.libelle], [2, 'bilan-epreuve', 'Bilan CEB : Mathématiques (vendredi)']);
  assert.deepEqual(maths.creation, { bilan: 'Mathématiques', epreuve: 'ceb-2027' });
  assert.equal(maths.raison, 'C’est pour vendredi');
  const proche = reco({ epreuves: [{ ...CEB, jours: ['2026-12-16'] }] }).find((r) => r.cible === 'bilan:Mathématiques');
  assert.equal(proche.rang, 1, '2 jours, 2 séances : marge 0');
  assert.equal(proche.libelle, 'Bilan CEB : Mathématiques (mercredi)');
});

test('Épreuve externe : au-delà de 10 jours ou Bilan déjà ouvert, pas de Bilan à proposer', () => {
  assert.deepEqual(reco({ epreuves: [{ ...CEB, jours: ['2026-12-25'], disciplines: [CEB.disciplines[0]] }] }), []);
  const ouvert = lecon('b', 'Mathématiques', { bilan: { categorie: 'Mathématiques', epreuve: 'ceb-2027' }, objectifs: objectifs(true), versAcquis: null });
  assert.deepEqual(ids(reco({ epreuves: [CEB], lecons: [ouvert] })), ['bilan:Français']);
});

test('Épreuve externe : la Leçon Bilan ouverte, avec sa date de contrôle, dit le nom de l’Épreuve', () => {
  const bilan = lecon('b', 'Mathématiques', { bilan: { categorie: 'Mathématiques', epreuve: 'ceb-2027' }, dateControle: '2026-12-18' });
  const [r] = reco({ epreuves: [CEB], lecons: [bilan] }).filter((x) => x.cible === 'lecon:b');
  assert.deepEqual([r.rang, r.action, r.libelle], [2, 'continuer', 'Bilan CEB : Mathématiques (vendredi)']);
});

test('Épreuve externe et soutien sur la même matière : une seule recommandation, l’action de l’Épreuve', () => {
  const liste = reco({ epreuves: [{ ...CEB, disciplines: [CEB.disciplines[0]] }], soutenir: ['Mathématiques'] });
  assert.equal(liste.length, 1);
  assert.deepEqual([liste[0].action, liste[0].raisons.map((x) => x.source).sort()], ['bilan-epreuve', ['bilan', 'controle', 'soutien']]);
});

// ── Notion vue au Point ────────────────────────────────────────────────────────────────────────────────────────────────
test('notion vue au Point avec une Leçon : Continuer, rang 2 jusqu’à 7 jours, « Vu en classe », sans le jour', () => {
  const l = scolaire('sci', 'Sciences');
  const [r] = reco({ lecons: [l], points: [point(6, { categorie: 'Sciences', notion: 'les mélanges', lecon: 'sci' })] });
  assert.deepEqual([r.cible, r.rang, r.action, r.raison], ['lecon:sci', 2, 'continuer', 'Vu en classe']);
  const [hier] = reco({ lecons: [l], points: [point(1, { categorie: 'Sciences', notion: 'les mélanges', lecon: 'sci' })] });
  assert.equal(hier.raison, 'Vu en classe');
  assert.deepEqual(hier.raisons.map((x) => x.source).sort(), ['point', 'scolaire'], 'convergence avec la Leçon scolaire');
});

test('notion vue : rang 3 de 8 à 13 jours, plus rien à 14', () => {
  const l = lecon('sci', 'Sciences'); // Leçon libre : seule la notion la recommande
  const rang = (jours) => reco({ lecons: [l], points: [point(jours, { categorie: 'Sciences', notion: 'n', lecon: 'sci' })] })[0]?.rang;
  assert.deepEqual([rang(7), rang(8), rang(13), rang(14)], [2, 3, 3, undefined]);
});

test('notion vue rattachée à une Leçon du chapitre (rattacher) : la cible est cette Leçon', () => {
  const l = lecon('f', 'Français', { titre: 'Le texte narratif', point: { categorie: 'Français' } });
  const [r] = reco({ lecons: [l], points: [point(2, { categorie: 'Français', notion: 'le schéma narratif' })] });
  assert.deepEqual([r.cible, r.action], ['lecon:f', 'continuer']);
});

test('notion vue sans Leçon : Leçon d’attendu si elle a un attendu, sinon Nouvelle leçon sur la notion', () => {
  const [a] = reco({ points: [point(2, { categorie: 'Mathématiques', notion: 'les fractions', attendu: 'm-01' })], attendus: { Mathématiques: [{ id: 'm-01', texte: 'Comparer des fractions' }] } });
  assert.deepEqual([a.cible, a.action, a.rang, a.libelle, a.raison], ['attendu:m-01', 'attendu', 2, 'Les fractions : on s’y met ?', 'Vu en classe']);
  assert.deepEqual(a.creation, { attendu: 'm-01', texte: 'les fractions', categorie: 'Mathématiques' });
  const [n] = reco({ points: [point(2, { categorie: 'Histoire', notion: 'les Romains' })] });
  assert.deepEqual([n.cible, n.action, n.lecon], ['notion:Histoire|les Romains', 'notion', null]);
  assert.deepEqual(n.creation, { sujet: 'les Romains', categorie: 'Histoire' });
});

test('notion vue : une Leçon archivée ne la porte pas', () => {
  const [r] = reco({ lecons: [scolaire('x', 'Histoire', { archivee: '2026-12-01T00:00:00Z' })], points: [point(2, { categorie: 'Histoire', notion: 'les Romains', lecon: 'x' })] });
  assert.equal(r.cible, 'notion:Histoire|les Romains');
});

test('notion vue sur une Leçon terminée : Continuer quand même (la notion part au prof)', () => {
  const finie = scolaire('sci', 'Sciences', { objectifs: objectifs(true), versAcquis: null });
  assert.equal(reco({ lecons: [finie], points: [point(2, { categorie: 'Sciences', notion: 'n', lecon: 'sci' })] })[0].action, 'continuer');
});

// ── Chapitre en difficulté, épingles ───────────────────────────────────────────────────────────────────────────────────
test('Chapitre en difficulté : Continuer, rang 3, raison jamais dite', () => {
  const l = lecon('ch', 'Mathématiques'); // Leçon libre : seule l'alerte la recommande
  const [r] = reco({ lecons: [l], chapitres: [{ cle: 'chapitre:ch', categorie: 'Mathématiques', lecon: 'ch', titre: 'Titre ch', raison: 'Titre ch : 1/6 sur 3 semaines' }] });
  assert.deepEqual([r.cible, r.rang, r.action, r.libelle, r.raison], ['lecon:ch', 3, 'continuer', 'Mathématiques : Titre ch', null]);
  assert.ok(!JSON.stringify(vueEleve([r])).includes('semaines'));
  assert.deepEqual(reco({ lecons: [{ ...l, objectifs: objectifs(true), versAcquis: null }], chapitres: [{ lecon: 'ch' }] }), [], 'rien à faire');
});

test('attendu épinglé sans Leçon : « Choisi pour toi », Leçon d’attendu, rang 3 ; avec une Leçon, plus de besoin propre', () => {
  const attendus = { Sciences: [{ id: 's-01', texte: 'Distinguer mélange et corps pur' }] };
  const [r] = reco({ epingles: { Sciences: ['s-01'] }, attendus });
  assert.deepEqual([r.cible, r.rang, r.action, r.libelle, r.raison], ['attendu:s-01', 3, 'attendu', 'Choisi pour toi : Distinguer mélange et corps pur', 'Choisi pour toi']);
  assert.deepEqual(r.creation, { attendu: 's-01', texte: 'Distinguer mélange et corps pur', categorie: 'Sciences' });
  assert.deepEqual(reco({ epingles: { Sciences: ['s-01'] }, attendus, lecons: [lecon('a', 'Sciences', { attendu: { id: 's-01', categorie: 'Sciences' }, objectifs: objectifs(true), versAcquis: null })] }), []);
  assert.deepEqual(reco({ epingles: { Sciences: ['inconnu'] }, attendus }), [], 'attendu hors liste');
});

test('attendu en cours dans un Bilan (#351) : épingle et notion vue mènent à ce Bilan, « Continuer »', () => {
  const attendus = { Sciences: [{ id: 's-01', texte: 'Distinguer mélange et corps pur' }] };
  const b = lecon('bil', 'Sciences', { bilan: { categorie: 'Sciences', attendus: [{ id: 's-01', texte: 'Distinguer mélange et corps pur' }], rates: [1] }, objectifs: [{ texte: 'Distinguer mélange et corps pur', atteint: false, retenu: false }], versAcquis: null });
  const [e] = reco({ epingles: { Sciences: ['s-01'] }, attendus, lecons: [b] });
  assert.deepEqual([e.cible, e.action, e.lecon, e.source], ['attendu:s-01', 'continuer', 'bil', 'epingle'], 'l’épingle reste, résolue vers le Bilan');
  const [r] = reco({ lecons: [b], points: [point(2, { categorie: 'Sciences', notion: 'les mélanges', attendu: 's-01' })], attendus });
  assert.deepEqual([r.cible, r.action], ['lecon:bil', 'continuer']);
});

test('Bilan proposé par le parent (#354) : « Choisi pour toi », rang 3, cible qui porte le périmètre, sans Leçon', () => {
  const d = '2026-12-14T10:00:00.000Z';
  const [m] = reco({ propositionsBilan: { Sciences: { perimetre: 'matiere', date: d } } });
  assert.deepEqual([m.cible, m.rang, m.action, m.lecon, m.libelle, m.raison, m.source], ['bilan:Sciences|matiere', 3, 'bilan', null, 'Faire le point en Sciences', 'Choisi pour toi', 'bilan-parent']);
  assert.deepEqual(m.creation, { bilan: 'Sciences' });
  const [t] = reco({ propositionsBilan: { Sciences: { perimetre: 'theme', theme: 'Les mélanges', date: d } } });
  assert.deepEqual([t.cible, t.libelle], ['bilan:Sciences|theme|Les mélanges', 'Faire le point : Les mélanges']);
  assert.deepEqual(t.creation, { bilan: 'Sciences', theme: 'Les mélanges' });
  assert.ok(!/bilan|test|évaluation|examen/i.test(JSON.stringify(vueEleve([m, t]).map((r) => [r.libelle, r.raison]))));
  assert.deepEqual(reco({}), []);
});

test('Bilan proposé : masqué tant qu’un Bilan du même périmètre est en cours ; le même jour d’un quiz, il reste proposé', () => {
  const p = { propositionsBilan: { Sciences: { perimetre: 'matiere', date: il(0) } } };
  const bilan = (rates) => lecon('b', 'Sciences', { bilan: { categorie: 'Sciences', attendus: [], ...(rates && { rates }) }, objectifs: objectifs(true), versAcquis: null });
  assert.ok(!ids(reco({ ...p, lecons: [lecon('b', 'Sciences', { bilan: { categorie: 'Sciences', attendus: [] }, versAcquis: null })] })).includes('bilan:Sciences|matiere'), 'en cours : on le continue');
  assert.deepEqual(ids(reco({ ...p, lecons: [bilan([])] })), ['bilan:Sciences|matiere'], 'fini aujourd’hui : démarrable quand même');
});

test('Bilan proposé : faite au premier quiz du Bilan créé depuis', () => {
  const entree = { cible: 'bilan:Sciences|theme|Les mélanges', lecon: null, source: 'bilan-parent' };
  const bilan = (scores) => lecon('b', 'Sciences', { bilan: { categorie: 'Sciences', perimetre: 'theme', theme: 'Les mélanges', attendus: [] }, scores });
  const depuis = il(1);
  assert.equal(estFaite(entree, depuis, [bilan([])]), false);
  assert.equal(estFaite(entree, depuis, [bilan([{ date: il(2), score: 90 }])]), false, 'un quiz d’avant la recommandation');
  assert.equal(estFaite(entree, depuis, [bilan([{ date: il(0), score: 50 }])]), true);
  assert.equal(estFaite({ ...entree, cible: 'bilan:Sciences|matiere' }, depuis, [bilan([{ date: il(0), score: 50 }])]), false, 'autre périmètre');
});

test('Bilan proposé pour une Matière à soutenir sans Bilan : « Ton point de départ » seul, pas de doublon', () => {
  const p = { propositionsBilan: { Sciences: { perimetre: 'matiere', date: il(0) } } };
  assert.deepEqual(reco({ ...p, soutenir: ['Sciences'] }).map((r) => [r.cible, r.libelle]), [['bilan:Sciences', 'Ton point de départ en Sciences']]);
  const theme = { propositionsBilan: { Sciences: { perimetre: 'theme', theme: 'Vivant', date: il(0) } } };
  assert.ok(ciblesEnBesoin({ ...theme, soutenir: ['Sciences'], maintenant: MAINTENANT }).has('bilan:Sciences|theme|Vivant'), 'un thème reste proposé');
});

// ── Rang 4 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('rang 4 : une Leçon scolaire sans signal de classe depuis 4 semaines', () => {
  const rang = (extra, points = []) => reco({ lecons: [scolaire('a', 'Français', { creee: MAINTENANT - 29 * JOUR, ...extra })], points })[0].rang;
  assert.equal(rang({}), 4);
  assert.equal(rang({ creee: MAINTENANT - 27 * JOUR }), 3, 'créée il y a moins de 4 semaines');
  assert.equal(rang({ dateControle: '2026-12-30' }), 3, 'un contrôle à venir est un signal');
  assert.equal(rang({}, [point(20, { categorie: 'Français', notion: 'n', lecon: 'a' })]), 3, 'une notion du Point est un signal');
  assert.equal(reco({ lecons: [scolaire('a', 'Français')] })[0].rang, 3, 'sans date de création connue : pas de vieillissement');
});

test('rang 4 : passe après le rang 3, et une place libre suffit à l’afficher', () => {
  const vieille = scolaire('vieille', 'Français', { creee: MAINTENANT - 40 * JOUR });
  const recente = scolaire('recente', 'Histoire', { creee: MAINTENANT - 2 * JOUR });
  assert.deepEqual(reco({ lecons: [vieille, recente] }).map((r) => [r.cible, r.rang]), [['lecon:recente', 3], ['lecon:vieille', 4]]);
});

// ── Bonus ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const deux = (a, b, entree = {}) => ids(reco({ lecons: [scolaire('a', a), scolaire('b', b)], ...entree }));

test('bonus : sans rien, l’ordre alphabétique de la cible', () => {
  assert.deepEqual(deux('Français', 'Histoire'), ['lecon:a', 'lecon:b']);
});

test('bonus : +1 pour une Matière à soutenir ou à surveiller', () => {
  assert.deepEqual(deux('Français', 'Histoire', { surveiller: ['Histoire'] }), ['lecon:b', 'lecon:a']);
  assert.deepEqual(deux('Français', 'Histoire', { soutenir: ['Histoire'] })[0], 'bilan:Histoire', 'son point de départ passe devant');
});

test('la Matière à surveiller n’est jamais une source', () => {
  assert.deepEqual(reco({ surveiller: ['Histoire'], lecons: [lecon('a', 'Histoire')] }), []);
});

test('bonus : +1 si la matière a cours le prochain jour de classe (Emploi du temps)', () => {
  const cours = (categorie) => ({ type: 'cours', matieres: [{ categorie, intitule: categorie }] });
  const vide = { type: 'vide' };
  const grille = { periodes: [{ numero: 1, cases: { lundi: cours('Français'), mardi: cours('Histoire'), mercredi: vide, jeudi: vide, vendredi: vide } }] };
  assert.deepEqual(deux('Français', 'Histoire', { grille }), ['lecon:b', 'lecon:a'], 'lundi : demain, mardi, Histoire');
  const vendredi = heure('2026-12-18');
  assert.deepEqual(ids(recommandations({ lecons: [scolaire('a', 'Français'), scolaire('b', 'Histoire')], grille, maintenant: vendredi })), ['lecon:a', 'lecon:b'], 'vendredi : le prochain jour de classe est lundi, Français');
});

test('bonus : puis le signal de classe le plus récent', () => {
  const lecons = [scolaire('a', 'Français', { creee: MAINTENANT - 10 * JOUR }), scolaire('b', 'Histoire', { creee: MAINTENANT - 3 * JOUR })];
  assert.deepEqual(ids(reco({ lecons })), ['lecon:b', 'lecon:a']);
});

// ── Quota épuisé ───────────────────────────────────────────────────────────────────────────────────────────────────────
test('quota épuisé : à rang égal, la Révision de la Leçon (sans tour du prof) passe devant', () => {
  const rejouer = lecon('r', 'Mathématiques', { dateControle: '2026-12-22', objectifs: objectifs(true), versAcquis: { etape: 'rejouer', restantes: 1, pretes: 4 } });
  const continuer = lecon('c', 'Français', { dateControle: '2026-12-22', objectifs: objectifs(false, false) });
  const lecons = [rejouer, continuer];
  assert.deepEqual(ids(reco({ lecons })), ['lecon:c', 'lecon:r'], 'sans quota épuisé : l’ordre alphabétique de la cible');
  assert.deepEqual(ids(reco({ lecons, quotaEpuise: true })), ['lecon:r', 'lecon:c']);
  // Jamais devant un rang strictement meilleur.
  const urgent = lecon('u', 'Histoire', { dateControle: '2026-12-15', objectifs: objectifs(false, false, false, false) });
  assert.equal(reco({ lecons: [...lecons, urgent], quotaEpuise: true })[0].cible, 'lecon:u');
});

// ── Faite ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('faite : Bilan, Leçon d’attendu et notion sans Leçon, le premier quiz de page fait', () => {
  const depuis = il(1);
  const score = (score = 0.4) => ({ page: 'p.html', date: il(0), score });
  const bilan = { cible: 'bilan:Mathématiques', lecon: null, source: 'bilan', action: 'bilan' };
  assert.equal(estFaite(bilan, depuis, [lecon('b', 'Mathématiques', { bilan: { categorie: 'Mathématiques' }, scores: [score()] })]), true, 'même sous 80 %');
  assert.equal(estFaite(bilan, depuis, [lecon('b', 'Mathématiques', { bilan: { categorie: 'Mathématiques' } })]), false, 'ouvert, pas encore répondu');
  assert.equal(estFaite(bilan, depuis, [lecon('b', 'Histoire', { bilan: { categorie: 'Histoire' }, scores: [score()] })]), false, 'le Bilan d’une autre matière');
  const attendu = { cible: 'attendu:m-01', lecon: null, source: 'epingle', action: 'attendu' };
  assert.equal(estFaite(attendu, depuis, [lecon('a', 'Mathématiques', { attendu: { id: 'm-01', categorie: 'Mathématiques' }, scores: [score()] })]), true);
  const notion = { cible: 'notion:Histoire|les Romains', lecon: null, source: 'point', action: 'notion' };
  assert.equal(estFaite(notion, depuis, [lecon('h', 'Histoire', { titre: 'Les Romains', scores: [score()] })]), true);
  assert.equal(estFaite(notion, depuis, [lecon('h', 'Histoire', { titre: 'Les Romains', scores: [{ ...score(), date: il(3) }] })]), false, 'avant l’apparition');
});

test('faite : une notion vue sur une Leçon existante compte dès une Page de leçon terminée', () => {
  const entree = { cible: 'lecon:sci', lecon: 'sci', source: 'point', action: 'continuer' };
  assert.equal(estFaite(entree, il(1), [lecon('sci', 'Sciences', { scores: [{ page: 'p.html', date: il(0), score: 0.5 }] })]), true);
});
