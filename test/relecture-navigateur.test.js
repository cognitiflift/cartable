// « Ton prof relit sa copie… » (#330) dans un vrai Chrome ou Chromium sans interface piloté par CDP : pendant que le prof
// corrige son quiz mal formé (relance `--resume` du faux `claude`, tenue par un fichier témoin), l'attente de la première
// page, sondée toutes les 3 s, change de texte ; la page arrive quand la relance finit. Ignoré si le navigateur est absent.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, hote, base, cdp, lecon, temoin;

const quiz = (question) => JSON.stringify({ pretest: true, objectifs: [1], questions: [{ id: 't1', type: 'trous', enonce: 'Complète', explication: 'Le cratère.', ...question }] });
const MAL_FORME = quiz({ texte: 'La {1} sort du cratère.', trous: ['lave'], banque: ['lave', 'neige'] });
const CORRIGE = quiz({ texte: 'La [lave] sort du cratère.', intrus: ['neige'] });

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-relecture-'));
  const store = createStore(path.join(dossier, 'eleves'));
  const slug = (await store.creerEleve({ pseudo: 'Cdp-Relecture', age: 11, niveau: 'Primaire 6' })).slug;
  lecon = { slug, id: (await store.creerLecon(slug, { sujet: 'Les volcans', mode: 'libre', point: { categorie: 'Sciences', notion: 'Les volcans' } })).id };
  temoin = path.join(dossier, 'attendre-relance');
  // 1er appel : écrit la page au quiz mal formé. Reprise (`--resume`) : attend le témoin, puis corrige la page.
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
mkdir -p lessons
case "$*" in *--resume*)
  while [ -e '${temoin}' ]; do sleep 0.05; done
  cat > lessons/0001-page.html <<'FIN'
<p>corrigée</p>
<script type="application/json" id="cartable-quiz">${CORRIGE}</script>
FIN
  echo '{"result":"Corrigé.","session_id":"s-2","is_error":false}'
  exit 0
esac
echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan"]}' > lesson.json
cat > lessons/0001-page.html <<'FIN'
<p>écrite</p>
<script type="application/json" id="cartable-quiz">${MAL_FORME}</script>
FIN
echo '{"result":"Voici ta première page.","session_id":"s-1","is_error":false}'
`, { mode: 0o755 });
  environnement = await ouvrirEnvironnement({ dossier, env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier } });
  ({ base, hote, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

const texte = (morceau) => cdp.evaluer(`document.body.textContent.includes(${JSON.stringify(morceau)})`);

test('Ton prof relit sa copie (#330) : l\'attente change de texte pendant la relance, puis la page arrive', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(lecon.slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?o=${Date.now()}#/lecon/${lecon.id}` });
  await fs.writeFile(temoin, '');
  try {
    await jusqua(() => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commencer'); if (!b) return false; b.click(); return true; })()`), 'bouton Commencer');
    await jusqua(() => texte('Ton prof prépare ta première page…'), 'attente de la première page');
    assert.equal(await texte('Ton prof relit sa copie…'), false);
    await jusqua(() => texte('Ton prof relit sa copie…'), 'étape relit affichée', 8000);
    assert.equal(await texte('Ton prof prépare ta première page…'), false);
  } finally {
    await fs.rm(temoin, { force: true });
  }
  await jusqua(async () => !(await texte('Ton prof relit sa copie…')), 'attente finie');
  const { pages } = await (await fetch(`${hote}api/eleves/${lecon.slug}/lecons/${lecon.id}`)).json();
  assert.deepEqual(pages, ['0001-page.html']);
});
