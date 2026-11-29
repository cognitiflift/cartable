// Listes d'attendus du dépôt (attendus/<niveau>/<matière>.json) : chaque attendu a un id stable et un thème court,
// et les thèmes d'une liste se suivent dans l'ordre du référentiel (#278).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DOSSIER = path.resolve('attendus');
const PREFIXES = { 'primaire-6': 'p6', 'secondaire-1': 's1' };

const listes = fs.readdirSync(DOSSIER).flatMap((niveau) =>
  fs.readdirSync(path.join(DOSSIER, niveau)).filter((f) => f.endsWith('.json')).map((f) => ({
    niveau,
    fichier: f.replace(/\.json$/, ''),
    liste: JSON.parse(fs.readFileSync(path.join(DOSSIER, niveau, f), 'utf8')),
  })));

test('chaque attendu a un id au format <niveau>-<fichier>-NN qui correspond à sa liste', () => {
  assert.ok(listes.length >= 20);
  for (const { niveau, fichier, liste } of listes) {
    const prefixe = PREFIXES[niveau];
    assert.ok(prefixe, `préfixe connu pour ${niveau}`);
    for (const a of liste.attendus) {
      assert.match(a.id ?? '', /^[a-z0-9]+(-[a-z0-9]+)*-\d{2}$/, `${niveau}/${fichier} : ${a.texte}`);
      assert.ok(a.id.startsWith(`${prefixe}-${fichier}-`), `${a.id} dans ${niveau}/${fichier}`);
    }
  }
});

test('aucun id en double, toutes listes confondues', () => {
  const vus = new Map();
  for (const { niveau, fichier, liste } of listes) {
    for (const a of liste.attendus) {
      assert.ok(!vus.has(a.id), `${a.id} dans ${niveau}/${fichier} et ${vus.get(a.id)}`);
      vus.set(a.id, `${niveau}/${fichier}`);
    }
  }
});

test('chaque attendu a un thème court, et les thèmes d\'une liste sont contigus', () => {
  for (const { niveau, fichier, liste } of listes) {
    const finis = new Set();
    let courant = null;
    for (const a of liste.attendus) {
      assert.ok(typeof a.theme === 'string' && a.theme.trim() && a.theme.length <= 30, `${niveau}/${fichier} : ${a.texte}`);
      if (a.theme !== courant) {
        assert.ok(!finis.has(a.theme), `${niveau}/${fichier} : le thème « ${a.theme} » revient après un autre`);
        if (courant) finis.add(courant);
        courant = a.theme;
      }
    }
  }
});

test('exemples de la spec : s1-sciences-10 et s1-sciences-14', () => {
  const sciences = listes.find((l) => l.niveau === 'secondaire-1' && l.fichier === 'sciences').liste.attendus;
  const parId = (id) => sciences.find((a) => a.id === id);
  assert.match(parId('s1-sciences-10').texte, /mélange.*corps pur/);
  assert.match(parId('s1-sciences-14').texte, /chaleur et température/i);
  assert.equal(parId('s1-sciences-10').theme, 'Chimie');
  assert.equal(parId('s1-sciences-14').theme, 'Physique');
});
