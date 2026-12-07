// Cartes wow (spec #302, ticket #303) : Versions de carte à style, idée, 3 à 5 calques, ajout et intitulés ;
// Régénération automatique (une seule fois) et style imposé de la Régénération manuelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionsDeCarte, versionActive, ajouterVersion, choisirVersion, vueParentCartes, vueCartes, demanderRegeneration, commencerRegeneration, terminerRegeneration,
  echouerRegeneration, terminerComposition, commencerComposition, demanderRegenerationsAuto, prochaineARegenerer, prochaineAutoARegenerer, derniersStyles, calquesEnTableau } from '../lib/cartes.js';

const T1 = Date.parse('2026-11-11T12:00:00.000Z');
const ancien = (n) => ({ l1: `<svg id="l1-${n}"/>`, l2: `<svg id="l2-${n}"/>`, heros: `<svg id="h-${n}"/>` });
const dessin = (n, champs = {}) => ({ style: 'papier', idee: null, calques: [1, 2, 3, 4].map((k) => `<svg id="c${k}-${n}"/>`), ajout: `<svg id="ajout-${n}"/>`, intitules: ['Un', 'Deux', 'Trois'], ...champs });
const carte = (id, jour, champs = {}) => ({ lecon: id, titre: id.toUpperCase(), categorie: 'Sciences', objectifs: 3, jourAcquisition: jour, etat: 'prete', essais: 1, calques: ancien(1), prete: `${jour}T10:00:00.000Z`, retourne: `${jour}T11:00:00.000Z`, ...champs });
const fichier = (...cartes) => ({ version: 1, livraison: '2026-10-01T10:00:00.000Z', son: false, ecartees: [], paliers: {}, cartes: Object.fromEntries(cartes.map((c) => [c.lecon, c])) });

test('une version garde style, idée, calques, ajout et intitulés ; la carte recopie ceux de l\'active', () => {
  const f0 = fichier(carte('a', '2026-11-02'));
  const f1 = ajouterVersion(f0, 'a', dessin(2, { style: 'libre', idee: 'Un phare' }), T1);
  const v2 = versionsDeCarte(f1.cartes.a)[1];
  assert.deepEqual(v2, { numero: 2, calques: dessin(2).calques, ajout: '<svg id="ajout-2"/>', intitules: ['Un', 'Deux', 'Trois'], style: 'libre', idee: 'Un phare', creee: '2026-11-11T12:00:00.000Z', generique: false });
  const f2 = choisirVersion(f1, 'a', 2).fichier;
  const c = f2.cartes.a;
  assert.deepEqual([c.calques, c.ajout, c.intitules, c.style, c.idee], [v2.calques, v2.ajout, v2.intitules, 'libre', 'Un phare']);
  const retour = choisirVersion(f2, 'a', 1).fichier.cartes.a;
  assert.deepEqual([retour.calques, retour.ajout, retour.intitules, retour.style], [Object.values(ancien(1)), null, [], null]);
});

test('un fichier ancien (l1, l2, heros) se lit sans migration : 3 calques, sans ajout ni intitulés', () => {
  const c = carte('a', '2026-11-02');
  assert.deepEqual(calquesEnTableau(c.calques), ['<svg id="l1-1"/>', '<svg id="l2-1"/>', '<svg id="h-1"/>']);
  assert.deepEqual(calquesEnTableau(['x', 'y', 'z']), ['x', 'y', 'z']);
  assert.equal(calquesEnTableau(null), null);
  assert.deepEqual(versionsDeCarte(c)[0], { numero: 1, calques: Object.values(ancien(1)), ajout: null, intitules: [], style: null, idee: null, creee: '2026-11-02T10:00:00.000Z', generique: false });
  // une ancienne version dans `versions` se lit de même
  const avecVersions = { ...c, versions: [{ numero: 1, calques: ancien(1), creee: 'x', generique: false }], versionActive: 1 };
  assert.deepEqual(versionsDeCarte(avecVersions)[0].calques, Object.values(ancien(1)));
  const { cartesLigne } = vueCartes(fichier(c));
  assert.deepEqual([cartesLigne[0].calques, cartesLigne[0].ajout, cartesLigne[0].intitules], [Object.values(ancien(1)), null, []]);
});

test('composition réussie : la carte porte le dessin complet, sa version 1 aussi', () => {
  const f = terminerComposition(commencerComposition(fichier(carte('a', '2026-11-02', { etat: 'a-composer', essais: 0, calques: null, prete: null, retourne: null })), 'a'), 'a', dessin(1, { style: 'musee' }), T1);
  const c = f.cartes.a;
  assert.deepEqual([c.etat, c.calques, c.ajout, c.intitules, c.style, c.idee], ['prete', dessin(1).calques, '<svg id="ajout-1"/>', ['Un', 'Deux', 'Trois'], 'musee', null]);
  assert.equal(versionsDeCarte(c)[0].style, 'musee');
  assert.equal(vueCartes(f).cartesLigne[0].calques.length, 4);
});

test('la Vue parent montre le style de chaque version, et l\'idée', () => {
  const f = ajouterVersion(fichier(carte('a', '2026-11-02')), 'a', dessin(2, { style: 'libre', idee: 'Un phare' }), T1);
  const { versions } = vueParentCartes(f, ['a']).lignes[0];
  assert.deepEqual(versions.map((v) => [v.numero, v.style, v.idee, v.calques.length]), [[1, null, null, 3], [2, 'libre', 'Un phare', 4]]);
});

test('régénération manuelle : le style imposé est gardé dans la demande ; sans style, au choix de l\'agent', () => {
  const f = fichier(carte('a', '2026-11-02'));
  const avec = demanderRegeneration(f, 'a', ['a'], 'musee').fichier;
  assert.equal(avec.cartes.a.regeneration.style, 'musee');
  assert.equal(commencerRegeneration(avec, 'a').cartes.a.regeneration.style, 'musee');
  assert.equal(demanderRegeneration(f, 'a', ['a']).fichier.cartes.a.regeneration.style, undefined);
});

test('Régénération automatique : une seule fois, cartes de ligne d\'une Leçon existante, sans toucher l\'active ni le retournement', () => {
  const f0 = fichier(carte('vieille', '2026-10-02'), carte('recente', '2026-11-05'), carte('supprimee', '2026-11-01'), carte('milieu', '2026-10-20'),
    carte('attente', '2026-11-08', { etat: 'a-composer', essais: 0, calques: null, prete: null, retourne: null }));
  const f1 = demanderRegenerationsAuto(f0, ['vieille', 'recente', 'milieu', 'attente']);
  assert.equal(f1.regenAuto, true);
  assert.deepEqual(Object.values(f1.cartes).filter((c) => c.regeneration).map((c) => c.lecon).sort(), ['milieu', 'recente', 'vieille']);
  assert.equal(f1.cartes.supprimee.regeneration, undefined);
  assert.equal(f1.cartes.attente.regeneration, undefined); // sa première composition aura déjà le nouveau format
  // plus récentes d'abord, un tour à la fois
  const ordre = [];
  let f = f1;
  for (;;) {
    const id = prochaineAutoARegenerer(f);
    if (!id) break;
    ordre.push(id);
    f = terminerRegeneration(commencerRegeneration(f, id), id, dessin(2), T1);
  }
  assert.deepEqual(ordre, ['recente', 'milieu', 'vieille']);
  for (const id of ordre) {
    assert.equal(versionActive(f.cartes[id]), 1);
    assert.deepEqual(f.cartes[id].calques, ancien(1));
    assert.equal(f.cartes[id].retourne, f0.cartes[id].retourne);
    assert.equal(versionsDeCarte(f.cartes[id]).length, 2);
  }
  // une seule fois : le drapeau est posé, plus aucune demande
  const apres = demanderRegenerationsAuto(f, ['vieille', 'recente', 'milieu']);
  assert.equal(apres, f);
  assert.equal(demanderRegenerationsAuto(f1, ['recente']), f1);
});

test('Régénération automatique : la file manuelle passe avant, un abandon ne marque pas d\'échec, la demande manuelle reprend la place de l\'automatique', () => {
  const f1 = demanderRegenerationsAuto(fichier(carte('a', '2026-11-02'), carte('b', '2026-11-03')), ['a', 'b']);
  assert.equal(prochaineARegenerer(f1), null); // la file manuelle ne voit pas l'automatique
  assert.equal(prochaineAutoARegenerer(f1), 'b');
  // deux essais ratés : abandon, sans avertir le parent
  let f = f1;
  f = echouerRegeneration(commencerRegeneration(f, 'b'), 'b', T1);
  f = echouerRegeneration(commencerRegeneration(f, 'b'), 'b', T1);
  assert.equal(f.cartes.b.regeneration, undefined);
  assert.equal(f.cartes.b.echecRegeneration, undefined);
  assert.equal(vueParentCartes(f, ['a', 'b']).lignes.find((l) => l.lecon === 'b').echecRegeneration, false);
  // le parent demande a à la main, avec un style : elle devient manuelle
  const manuelle = demanderRegeneration(f1, 'a', ['a', 'b'], 'moment');
  assert.equal(manuelle.statut, 'demandee');
  assert.equal(prochaineARegenerer(manuelle.fichier), 'a');
  assert.equal(manuelle.fichier.cartes.a.regeneration.style, 'moment');
  assert.equal(prochaineAutoARegenerer(manuelle.fichier), 'b');
});

test('derniersStyles : les styles des 5 cartes les plus récentes, hors la carte en cours', () => {
  const styles = ['moment', 'papier', 'musee', 'libre', 'moment', 'papier', 'musee'];
  const cartes = styles.map((s, i) => carte(`c${i}`, `2026-11-0${i + 1}`, { style: s }));
  const f = fichier(...cartes, carte('ancienne', '2026-10-01'), carte('sans', '2026-11-09', { etat: 'a-composer', calques: null, prete: null }));
  assert.deepEqual(derniersStyles(f), ['musee', 'papier', 'moment', 'libre', 'musee']);
  assert.deepEqual(derniersStyles(f, 'c6'), ['papier', 'moment', 'libre', 'musee', 'papier']);
  assert.deepEqual(derniersStyles(null), []);
});
