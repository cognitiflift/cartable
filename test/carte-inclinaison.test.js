import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inclinaisonGyro, respiration, versLaCible, gyroscope, DUREE_RESPIRATION } from '../public/carte-inclinaison.js';
import { TEXTES_CARTE_GRANDE } from '../public/carte-grande-texte.js';

test('Respiration : un va-et-vient lent et doux, toujours dans l\'amplitude de la carte', () => {
  const echantillons = Array.from({ length: 400 }, (_, i) => respiration(i * 100));
  assert.ok(echantillons.some((p) => Math.abs(p.x) > .4), 'elle va jusqu\'à un peu plus de la moitié de l\'inclinaison');
  for (const { x, y } of echantillons) { assert.ok(Math.abs(x) <= .55 + 1e-9); assert.ok(Math.abs(y) <= .35 + 1e-9); }
  assert.notDeepEqual(respiration(0), respiration(1000), 'elle bouge');
});

test('Respiration : bornée à 6 secondes de repos, pour qu\'aucun mouvement automatique ne dure indéfiniment (WCAG 2.2.2)', () => {
  assert.equal(DUREE_RESPIRATION, 6000);
});

test('Gyroscope : l\'inclinaison de l\'appareil devient une inclinaison de carte, bornée à -1..1 ; la position de lecture est neutre', () => {
  assert.deepEqual(inclinaisonGyro({ gamma: 0, beta: 40 }), { x: 0, y: 0 });
  assert.deepEqual(inclinaisonGyro({ gamma: 11, beta: 51 }), { x: .5, y: .5 });
  assert.deepEqual(inclinaisonGyro({ gamma: 90, beta: -90 }), { x: 1, y: -1 });
  assert.equal(inclinaisonGyro({ gamma: null, beta: null }), null, 'un appareil sans capteur envoie des valeurs vides : on ignore');
});

test('Lissage : la carte rejoint sa cible sans saut, plus vite quand on la touche', () => {
  const pas = versLaCible({ x: 0, y: 0 }, { x: 1, y: -1 }, .25);
  assert.deepEqual(pas, { x: .25, y: -.25 });
  assert.deepEqual(versLaCible(pas, pas, .25), pas);
});

test('Gyroscope : hors HTTPS, ou sans capteur, rien ; ailleurs on écoute ; sur iOS il faut la permission, demandée au premier geste', () => {
  assert.equal(gyroscope({ securise: false, capteur: true, permission: true }), 'aucun', 'hors HTTPS : aucun bouton, aucune erreur');
  assert.equal(gyroscope({ securise: true, capteur: false, permission: false }), 'aucun');
  assert.equal(gyroscope({ securise: true, capteur: true, permission: false }), 'ecoute');
  assert.equal(gyroscope({ securise: true, capteur: true, permission: true }), 'permission');
});

test('Texte de la carte ouverte en grand : deux boutons, un nom de dialogue', () => {
  assert.equal(TEXTES_CARTE_GRANDE.retourner, 'Retourner');
  assert.equal(TEXTES_CARTE_GRANDE.fermer, 'Fermer');
  assert.equal(TEXTES_CARTE_GRANDE.dialogue('Les volcans'), 'Carte en grand : Les volcans');
  assert.match(TEXTES_CARTE_GRANDE.gyroscope, /gyroscope/i);
});
