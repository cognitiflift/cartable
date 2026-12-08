// Bulletin de la Vue parent (#244) : dépôt d'une photo, relevé par un faux claude, relecture corrigée puis enregistrement,
// dans un vrai Chrome/Chromium sans interface piloté par CDP via test/aide-navigateur.js. Ignoré avec un message si le
// navigateur est absent (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

// GET de l'API depuis la page (même origine) : Node ne résout pas cartable.test.
const api = (chemin) => cdp.evaluer(`fetch('/api/${chemin}').then((r) => r.json())`);

let dossier, environnement, base, cdp, slug;

// Faux claude : écrit un relevé de S1 en appréciations (FHGES « Non acquis », Sciences « Non évalué »).
const FAUX = `#!/bin/sh
cat > releve.json <<'FIN'
{"echelle":"A = Acquis, NA = Non acquis, NE = Non évalué","matieres":[
  {"intitule":"FHGES","categorie":"FHGES","resultat":{"forme":"appreciation","valeur":"Non acquis"},"competences":[{"intitule":"Lire une carte","appreciation":"Non acquis"}],"remarques":""},
  {"intitule":"Sciences","categorie":"Sciences","resultat":{"forme":"appreciation","valeur":"Non évalué"},"competences":[],"remarques":""}
]}
FIN
echo '{"result":"ok","session_id":"s","is_error":false,"total_cost_usd":0.1}'
`;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  slug = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Bulletin', age: 12, niveau: 'Secondaire 1' })).slug;
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, FAUX, { mode: 0o755 });
  environnement = await ouvrirEnvironnement({ dossier, env: { CLAUDE_BIN: faux } });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

test('Vue parent : déposer un bulletin, relire et corriger le relevé, l’enregistrer', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('#bulletin-fichiers')`), 'dépôt du bulletin affiché');

  // Un fichier choisi par programme (DataTransfer), puis « Lire le bulletin ».
  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File(['photo'], 'bulletin.jpg', { type: 'image/jpeg' }));
    document.querySelector('#bulletin-fichiers').files = t.files;
    [...document.querySelectorAll('.bulletin-depot button')].find((b) => b.textContent === 'Lire le bulletin').click(); return true; })()`);
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.matiere-releve').length === 2`), 'relevé à relire affiché', 15_000);
  const coches = await cdp.evaluer(`[...document.querySelectorAll('.bulletin-relecture .cases-matieres input:checked')].map((i) => i.parentElement.textContent.trim())`);
  assert.deepEqual(coches, ['FHGES'], '« Non évalué » n’est pas proposé');

  // Correction : une remarque ajoutée aux Sciences, puis enregistrement.
  await cdp.evaluer(`(() => { const t = document.querySelectorAll('.matiere-releve')[1].querySelectorAll('textarea')[1]; t.value = 'Absent au contrôle.'; t.dispatchEvent(new Event('input')); return true; })()`);
  await cdp.evaluer(`[...document.querySelectorAll('.bulletin-relecture button')].find((b) => b.textContent === 'Enregistrer le bulletin').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.bulletins-precedents details')`), 'bulletin enregistré');
  assert.match(await cdp.evaluer(`document.querySelector('.bulletins-precedents').textContent`), /Absent au contrôle\./);
  const soutenues = await cdp.evaluer(`[...document.querySelectorAll('.matieres-soutenir input:checked')].map((i) => i.parentElement.textContent.trim())`);
  assert.deepEqual(soutenues, ['FHGES']);
  const enregistre = await api(`eleves/${slug}/parent/bulletins`);
  assert.deepEqual(enregistre.matieresASoutenir, ['FHGES']);
  assert.equal(enregistre.bulletins.length, 1);
});

test('Vue parent : Prérequis acquis décochés par défaut, cochés puis toujours cochés après rechargement (#279)', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.prerequis-acquis input')`), 'case Prérequis acquis affichée');
  assert.equal(await cdp.evaluer(`document.querySelector('.prerequis-acquis input').checked`), false);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');
  await cdp.evaluer(`document.querySelector('.prerequis-acquis input').click(); true`);
  await jusqua(async () => (await api(`eleves/${slug}`)).prerequisAcquis === true, 'Prérequis acquis enregistrés');
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelector('.prerequis-acquis input')?.checked === true`), 'toujours cochés après rechargement');
});
