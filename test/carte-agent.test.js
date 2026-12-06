import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { consignesCarte, promptCarte, consignesBadge, promptBadge } from '../lib/carte-agent.js';
import { JETONS, CLASSES, TAILLE_MAX, JETONS_IL, STYLES, TAILLE_MAX_CARTE } from '../lib/carte-svg.js';

const carte = { lecon: '2026-11-10-les-volcans', titre: 'Les volcans', categorie: 'Sciences', objectifs: 4 };
const titresObjectifs = ['Savoir d’où vient la lave', 'Reconnaître les parties d’un volcan'];

test('la Trousse : tronc commun (format, lumière, exactitude, zones calmes, héros qui déborde, animations, JSON attendu)', () => {
  const t = consignesCarte();
  assert.match(t, /200 × 280/);
  assert.match(t, /haut à gauche/i);
  assert.match(t, /pastille/);
  assert.match(t, /source de lumière/i);
  assert.match(t, /exact/i);
  assert.match(t, /DÉBORDER/);
  assert.match(t, /clignot/i);
  assert.match(t, /une ou deux animations/i);
  assert.match(t, /3 à 5 calques/);
  for (const cle of ['style', 'idee', 'calques', 'ajout', 'intitules']) assert.ok(t.includes(`"${cle}"`), cle);
  assert.match(t, /25 caractères/);
  assert.match(t, /Saison 2/);
  assert.match(t, new RegExp(String(TAILLE_MAX_CARTE)));
  for (const c of CLASSES) assert.ok(t.includes(c), c);
});

test('la Trousse : une section par style et les recettes de matières', () => {
  const t = consignesCarte();
  for (const s of STYLES) assert.ok(t.includes(`\`${s}\``), s);
  assert.match(t, /papier[^]*au moins 4 calques/i);
  assert.match(t, /libre[^]*phrase d['’]idée/i);
  for (const m of ['argent', 'or', 'bronze', 'verre', 'eau', 'flamme', 'bois']) assert.match(t, new RegExp(`\\*\\*${m}\\*\\*`, 'i'), m);
});

test('la Trousse : palette d’illustration, couleurs de ligne et de Palier, aucun jeton d’interface ; tous dans les :root clair et sombre', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const racines = css.match(/:root\s*\{[^}]*\}/g) ?? [];
  assert.ok(racines.length >= 2);
  const t = consignesCarte();
  const permis = [...JETONS_IL, ...JETONS.filter((j) => /^(palier|ligne)-/.test(j))];
  for (const j of permis) {
    assert.ok(t.includes(`--${j}`), `Trousse : --${j}`);
    assert.ok(racines.every((r) => new RegExp(`--${j}:`).test(r)), `style.css : --${j} dans chaque :root`);
  }
  for (const j of ['nuit', 'sur-nuit', 'encre-noire', 'station-vide']) assert.ok(!t.includes(`\`--${j}\``), `jeton d’interface : --${j}`);
});

test('le prompt donne l’identifiant, le sujet, la Catégorie et les titres des Objectifs', () => {
  const p = promptCarte(carte, titresObjectifs);
  assert.match(p, /2026-11-10-les-volcans/);
  assert.match(p, /Les volcans/);
  assert.match(p, /var\(--ligne-sciences\)/);
  for (const o of titresObjectifs) assert.ok(p.includes(o));
  assert.match(promptCarte({ ...carte, categorie: 'Numérique' }, []), /var\(--ligne-numerique\)/);
  assert.match(promptCarte({ ...carte, categorie: 'Cuisine' }, []), /var\(--ligne-autre\)/);
});

test('le prompt donne MISSION.md, le dossier de la Leçon, les styles des 5 dernières cartes, le style imposé et la vérification web', () => {
  const p = promptCarte(carte, titresObjectifs, { mission: 'Comprendre pourquoi les volcans entrent en éruption.', dossier: '/eleves/milo/lecons/volcans', derniersStyles: ['moment', 'papier', 'musee', 'moment', 'libre'], style: 'musee' });
  assert.match(p, /MISSION\.md/);
  assert.match(p, /Comprendre pourquoi les volcans entrent en éruption/);
  assert.match(p, /\/eleves\/milo\/lecons\/volcans/);
  assert.match(p, /moment, papier, musee, moment, libre/);
  assert.match(p, /Style imposé : `musee`/);
  assert.match(p, /web/i);
  const sans = promptCarte(carte, []);
  assert.doesNotMatch(sans, /Style imposé/);
  assert.doesNotMatch(sans, /MISSION\.md/);
  assert.match(sans, /web/i);
});

test('Trousse de Badge : les règles du filtre et les animations des cartes de ligne, plus une consigne propre', () => {
  const t = consignesBadge();
  for (const j of JETONS) assert.ok(t.includes(`--${j}`), `--${j}`);
  for (const c of CLASSES) assert.ok(t.includes(c), c);
  assert.match(t, new RegExp(String(TAILLE_MAX)));
  assert.match(t, /"l1".*"l2".*"heros"/s);
  assert.match(t, /symboles? de cette Famille/i);
  assert.match(t, /même pour tous les Paliers/i);
  assert.match(t, /zones calmes/);
  assert.match(t, /AUCUNE station/);
  assert.match(t, /AUCUN texte/);
  assert.doesNotMatch(t, /pastille/); // la scène d'une carte de ligne n'est pas celle d'un Badge
});

test('Prompt de Badge : identifiant (préfixe des dégradés), nom, emoji et ce que le badge salue', () => {
  const famille = { id: 'memoire', emoji: '🧠', nom: 'Mémoire', phrase: 'Les Objectifs qui restent en mémoire.', surprise: false };
  const p = promptBadge(famille);
  assert.match(p, /Identifiant de la carte : memoire/);
  assert.match(p, /Mémoire 🧠/);
  assert.match(p, /restent en mémoire/);
  assert.match(p, /Famille de Badges/);
  assert.match(promptBadge({ ...famille, id: 'cliche', nom: 'Cliché !', surprise: true }), /badge surprise/);
});
