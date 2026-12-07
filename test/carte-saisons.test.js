import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saisonMontree, ajoutsDeSaison, particulesDeLumiere, stationsGravees, motifGrave, urlMotifGrave, TEXTES_SAISONS } from '../public/carte-saisons.js';
import { cartesDuGain, cleCarte, nouvellesCartes, contientNouveau } from '../public/nouvelles-cartes.js';
import { libelleCarteLigne } from '../public/carte-ligne-texte.js';

const dire = (jour) => `le ${jour}`;
const ligne = (surcharge = {}) => ({ lecon: 'a', titre: 'Les volcans', categorie: 'Sciences', objectifs: 4, jourAcquisition: '2026-01-10', calques: ['<svg/>', '<svg/>', '<svg/>'], ajout: null, retourne: 'x', saison: 1, saisonVue: 1, saisonADecouvrir: null, ...surcharge });

test('la carte montre la Saison que l\'Élève a vue, sauf si l\'appelant en impose une, entre 1 et 4', () => {
  assert.equal(saisonMontree(ligne()), 1);
  assert.equal(saisonMontree(ligne({ saisonVue: 3 })), 3);
  assert.equal(saisonMontree(ligne({ saisonVue: 2 }), 4), 4);
  assert.equal(saisonMontree({ titre: 'ancienne' }), 1); // un serveur sans Saisons
  assert.equal(saisonMontree(ligne(), 9), 4);
});

test('chaque Saison ajoute ses couches : ajout ou particules, feuille gravée, liseré et astre', () => {
  assert.deepEqual(ajoutsDeSaison(ligne(), 1), []);
  assert.deepEqual(ajoutsDeSaison(ligne({ ajout: '<svg/>' }), 2), [{ saison: 2, type: 'ajout' }]);
  assert.deepEqual(ajoutsDeSaison(ligne(), 2), [{ saison: 2, type: 'particules' }]); // sans ajout : repli
  assert.deepEqual(ajoutsDeSaison(ligne(), 3).map((a) => a.type), ['particules', 'grave']);
  assert.deepEqual(ajoutsDeSaison(ligne({ ajout: '<svg/>' }), 4).map((a) => `${a.saison}:${a.type}`), ['2:ajout', '3:grave', '4:lisere', '4:astre']);
});

test('les particules de repli sont stables pour une même carte', () => {
  const a = particulesDeLumiere('volcans'), b = particulesDeLumiere('volcans');
  assert.deepEqual(a, b);
  assert.equal(a.length, 14);
  assert.notDeepEqual(a, particulesDeLumiere('glaciers'));
  assert.ok(a.every((p) => p.gauche >= 2 && p.gauche <= 98 && p.opacite <= .85 && p.delai <= 0));
});

test('la feuille gravée suit la ligne : une station par Objectif, et le motif de fond', () => {
  assert.equal(stationsGravees(3).length, 3);
  assert.equal(stationsGravees(0).length, 1);
  assert.equal(stationsGravees(20).length, 8);
  const svg = motifGrave(4);
  assert.equal((svg.match(/<circle cx='\d+' cy='\d+' r='[69]'/g) ?? []).length, 4); // les stations
  assert.match(svg, /<polyline/);
  assert.match(svg, /<polygon/); // alvéoles de fond
  assert.doesNotMatch(svg, /#[0-9a-f]{3,6}|rgb\(|white|black/i); // aucune couleur : le motif ne sert que de masque
  assert.match(urlMotifGrave(4), /^url\("data:image\/svg\+xml,/);
});

test('le texte alternatif dit la Saison, sans date ni décompte de jours', () => {
  assert.doesNotMatch(libelleCarteLigne(ligne(), dire), /Saison/);
  const t = libelleCarteLigne(ligne({ saisonVue: 3, saisonADecouvrir: 4 }), dire);
  assert.match(t, /Saison 3 sur 4/);
  assert.match(t, /Nouveau/);
  assert.doesNotMatch(t, /jour(s)? (de|depuis|avant)|\d+ jours|30|90|365/);
  assert.match(libelleCarteLigne(ligne({ saisonVue: 1 }), dire, 2), /Saison 2 sur 4/);
  assert.doesNotMatch(Object.values(TEXTES_SAISONS).map((f) => (typeof f === 'function' ? f('Titre', 2) : f)).join(' '), /\d{4}-\d{2}|jours/);
});

test('une Saison gagnée est proposée à la fin de la Révision tant qu\'elle attend', () => {
  const a = ligne({ saison: 2, saisonADecouvrir: 2 });
  const vue = { collection: [], cartesLigne: [a, ligne({ lecon: 'b' })], aRetourner: [{ type: 'saison', id: 'a', saison: 2 }] };
  const gain = cartesDuGain({ ...vue, saisons: [{ id: 'a', saison: 2 }, { id: 'b', saison: 2 }, { id: 'a', saison: 3 }] });
  assert.deepEqual(gain.map((c) => c.cle), ['saison/a/2']); // « b » et la Saison 3 n'attendent pas
  assert.equal(gain[0].ligne, a);
  assert.match(gain[0].libelle, /gagné une Saison/);
  assert.equal(cleCarte({ type: 'saison', id: 'a', saison: 3 }), 'saison/a/3');
  assert.deepEqual(cartesDuGain({ ...vue, saisons: [] }), []);
  // « Nouveau » du compteur, mais pas de groupe « Nouvelles cartes » : la Saison attend sur sa carte
  assert.equal(contientNouveau(vue.aRetourner), true);
  assert.deepEqual(nouvellesCartes(vue), []);
});
