// Régénération automatique des cartes de ligne (spec #302, ticket #303), au démarrage du serveur : un fichier de cartes écrit
// avant les cartes wow (calques l1, l2, heros, pas de drapeau `regenAuto`) reçoit, une seule fois, une Version de plus par carte
// dont la Leçon existe encore, les plus récentes d'abord, un tour à la fois, sans changer l'active ni le retournement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';
import { createStore } from '../lib/store.js';

let dossier, eleves, faux, slug;
const ids = {};
const serveurs = [];
const svg = (interieur) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280">${interieur}</svg>`;
const ancien = { l1: svg('<rect width="200" height="280" fill="var(--nuit)"/>'), l2: svg('<rect width="9" height="9" fill="var(--rouge)"/>'), heros: svg('<rect width="5" height="5" fill="var(--nouveau)"/>') };
const fichierCartes = () => path.join(eleves, slug, 'cartes.json');
const lireCartes = async () => JSON.parse(await fs.readFile(fichierCartes(), 'utf8'));
const attendre = async (fn, ok, message) => {
  for (let i = 0; i < 200; i++) { const v = await fn(); if (ok(v)) return v; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error(message);
};
const prompts = async () => (await fs.readdir(dossier)).filter((f) => f.startsWith('prompt-')).sort();
const demarrer = async () => {
  const s = await lancerServeur({ env: { HOST: '127.0.0.1', CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: eleves, CARTABLE_PREPARATION: '0' } });
  serveurs.push(s);
  return s;
};

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-regen-auto-'));
  eleves = path.join(dossier, 'eleves');
  faux = path.join(dossier, 'faux-claude.sh');
  const calque = svg('<rect width="200" height="280" fill="var(--il-ciel)"/>');
  await fs.writeFile(path.join(dossier, 'reponse.json'), JSON.stringify({ result: JSON.stringify({ style: 'moment', idee: null, calques: [calque, calque, calque], ajout: null, intitules: [] }), session_id: 's', is_error: false, total_cost_usd: 0.5 }));
  // Tour « carte » : le prompt et les arguments sont gardés (un fichier par tour), la réponse est un dessin conforme.
  await fs.writeFile(faux, `#!/bin/sh
if [ "$(basename "$PWD")" = carte ]; then
  n=$(ls '${dossier}' | grep -c '^prompt-')
  printf '%s' "$2" > '${dossier}'/prompt-$n
  printf '%s\\n' "$@" > '${dossier}'/args-$n
  sleep 0.2
  cat '${dossier}'/reponse.json
  exit 0
fi
echo '{"result":"Bonjour !","session_id":"s-1","is_error":false,"total_cost_usd":0.1}'
`, { mode: 0o755 });
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Regen-Auto', age: 12, niveau: 'Secondaire 1' })).slug;
  const lecon = async (nom, mission) => {
    const { id } = await store.creerLecon(slug, { sujet: nom, mode: 'libre' });
    const dir = path.join(eleves, slug, 'lecons', id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: nom, categorie: 'Sciences', objectifs: ['Premier objectif', 'Second objectif'] }));
    if (mission) await fs.writeFile(path.join(dir, 'MISSION.md'), mission);
    ids[nom] = id;
  };
  await lecon('vieille', 'Mission de la vieille Leçon.');
  await lecon('milieu');
  await lecon('recente');
  const carte = (nom, jour) => ({ lecon: ids[nom] ?? nom, titre: nom, categorie: 'Sciences', objectifs: 2, jourAcquisition: jour, etat: 'prete', essais: 1, calques: ancien, prete: `${jour}T10:00:00.000Z`, retourne: `${jour}T11:00:00.000Z` });
  const cartes = [carte('vieille', '2026-10-01'), carte('recente', '2026-11-05'), carte('milieu', '2026-10-20'), carte('supprimee', '2026-11-30')];
  await fs.writeFile(fichierCartes(), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], paliers: {}, cartes: Object.fromEntries(cartes.map((c) => [c.lecon, c])) }));
});

after(async () => {
  for (const s of serveurs) s.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

test('au démarrage : une Version de plus par carte dont la Leçon existe, les plus récentes d\'abord, active et retournement intacts', async () => {
  await demarrer();
  const fini = await attendre(lireCartes, (f) => ['vieille', 'milieu', 'recente'].every((n) => f.cartes[ids[n]].versions?.length === 2 && !f.cartes[ids[n]].regeneration), 'Régénération automatique jamais finie');
  assert.equal(fini.regenAuto, true);
  for (const n of ['vieille', 'milieu', 'recente']) {
    const c = fini.cartes[ids[n]];
    assert.deepEqual([c.versionActive, c.calques, c.retourne], [1, ancien, `${c.jourAcquisition}T11:00:00.000Z`], n);
    assert.deepEqual([c.versions[1].style, c.versions[1].calques.length], ['moment', 3]);
    assert.equal(c.echecRegeneration, undefined);
  }
  assert.equal(fini.cartes.supprimee.versions, undefined);
  assert.equal(fini.cartes.supprimee.regeneration, undefined);
  // Un tour à la fois, la plus récente d'abord.
  const tours = await prompts();
  assert.equal(tours.length, 3);
  const sujets = await Promise.all(tours.map(async (t) => /Sujet : (\w+)/.exec(await fs.readFile(path.join(dossier, t), 'utf8'))[1]));
  assert.deepEqual(sujets, ['recente', 'milieu', 'vieille']);
  // Le tour reçoit MISSION.md, le dossier de la Leçon en lecture seule, et tourne sur Opus.
  const vieille = (await Promise.all(tours.map((t) => fs.readFile(path.join(dossier, t), 'utf8')))).find((p) => /Sujet : vieille/.test(p));
  assert.match(vieille, /Mission de la vieille Leçon\./);
  const n = (await Promise.all(tours.map((t) => fs.readFile(path.join(dossier, t), 'utf8')))).findIndex((p) => /Sujet : vieille/.test(p));
  const args = await fs.readFile(path.join(dossier, tours[n].replace('prompt', 'args')), 'utf8');
  assert.match(args, /--model\nopus\n/);
  assert.match(args, /--fallback-model\nsonnet\n/);
  assert.match(args, /--add-dir\n[^\n]*\/lecons\/[^\n]*vieille/);
  assert.match(args, /--disallowedTools\nBash,PowerShell,Write,Edit/);
});

test('un second démarrage ne relance rien : la Régénération automatique n\'a lieu qu\'une fois', async () => {
  for (const s of serveurs) s.arreter();
  await new Promise((r) => setTimeout(r, 300));
  const avant = (await prompts()).length;
  await demarrer();
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal((await prompts()).length, avant);
  const f = await lireCartes();
  assert.equal(f.cartes[ids.vieille].versions.length, 2);
});
