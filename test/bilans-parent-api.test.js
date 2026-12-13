// Bilans de chaque matière dans la Vue parent (#355) par l'API : GET parent/programme liste, par matière, tous ses
// Bilans (matière, thème, épreuve) du plus récent au plus ancien, avec « à travailler sur » ou « en cours ». Bilans
// posés en fixture sur disque (le Bilan de thème n'a pas encore de route). Faux claude inutile : aucun tour n'est lancé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier, store;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-bilans-parent-'));
  store = createStore(path.join(dossier, 'eleves'));
  serveur = await lancerServeur({ env: { CLAUDE_BIN: '/usr/bin/true', TEACH_SKILL_DIR: dossier, ELEVES_DIR: path.join(dossier, 'eleves'), CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
});
after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

// Leçon Bilan écrite sur disque, créée à `creee` ; `rates` absent : quiz pas encore fait.
async function poserBilan(slug, categorie, creee, bilan, rates) {
  const attendus = [{ texte: 'a' }, { texte: 'b' }, { texte: 'c' }];
  const l = await store.creerLecon(slug, { sujet: `Bilan ${categorie}`, mode: 'libre', bilan: { categorie, niveau: 'Secondaire 1', attendus, repli: false, ...bilan } });
  const fichier = path.join(dossier, 'eleves', slug, 'lecons', l.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, creee, ...(rates && { bilan: { ...etat.bilan, rates } }) }));
}
const parent = async (slug) => (await (await fetch(`${base}/api/eleves/${slug}/parent/programme`)).json()).matieres;

test('chaque matière liste ses Bilans du plus récent au plus ancien, avec périmètre et « à travailler sur »', async () => {
  const slug = (await store.creerEleve({ pseudo: 'Bilans-Parent', age: 12, niveau: 'Secondaire 1' })).slug;
  await poserBilan(slug, 'Sciences', '2026-11-02T10:00:00.000Z', { perimetre: 'matiere' }, [1, 3]);
  await poserBilan(slug, 'Sciences', '2026-11-20T10:00:00.000Z', { perimetre: 'theme', theme: 'Biologie' });
  await poserBilan(slug, 'Sciences', '2026-11-10T10:00:00.000Z', { perimetre: 'epreuve', epreuve: 'ceb-2027' }, []);
  await poserBilan(slug, 'Sciences', '2026-10-01T10:00:00.000Z', {}, [2]); // ancien Bilan sans périmètre : matière

  const sciences = (await parent(slug)).find((m) => m.categorie === 'Sciences');
  assert.deepEqual(sciences.bilans.map(({ lecon, ...b }) => b), [
    { date: '2026-11-20', perimetre: 'theme', theme: 'Biologie', fait: false, aTravailler: 0, sur: 3 },
    { date: '2026-11-10', perimetre: 'epreuve', epreuve: 'ceb-2027', fait: true, aTravailler: 0, sur: 3 },
    { date: '2026-11-02', perimetre: 'matiere', fait: true, aTravailler: 2, sur: 3 },
    { date: '2026-10-01', perimetre: 'matiere', fait: true, aTravailler: 1, sur: 3 },
  ]);
  const autres = (await parent(slug)).filter((m) => m.categorie !== 'Sciences');
  assert.ok(autres.every((m) => m.bilans.length === 0));
});
