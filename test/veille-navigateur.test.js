// Alertes de veille dans la Vue parent (#250) : Matière à surveiller, Ignorer, Passer en Matière à soutenir, dans un vrai Chrome ou Chromium sans interface piloté par CDP.
// Ignoré avec un message si le navigateur est absent (échec en CI). Élèves dans un dossier temporaire, supprimé en fin de test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, hote, base, cdp, slug;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Cdp-Veille', age: 12, niveau: 'Secondaire 1' })).slug;
  // Sciences et FHGES, non soutenues : 1/6 la veille, sous le seuil de 60 %.
  const hier = Date.now() - 86_400_000;
  const questions = [true, false, false, false, false, false].map((juste, i) => ({ id: `q${i}`, enonce: `Q${i}`, choisie: 'a', bonne: juste ? 'a' : 'b', juste }));
  for (const [categorie, notion] of [['Sciences', 'Les états de la matière'], ['FHGES', 'Les cartes']]) {
    const id = (await store.creerLecon(slug, { sujet: notion, mode: 'libre', point: { categorie, notion } })).id;
    await store.enregistrerScore(slug, id, { page: 'p.html', questions }, { maintenant: hier });
  }
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
  hote = base.replace('cartable.test', '127.0.0.1'); // appels de l'API depuis Node : cartable.test n'est résolu que par Chrome
});

after(async () => { await environnement?.fermer(); });

test('Vue parent : alertes de veille, Ignorer et Passer en Matière à soutenir', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 1024, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.alerte-veille').length === 2`), 'alertes affichées');
  const textes = await cdp.evaluer(`[...document.querySelectorAll('.alerte-veille')].map((a) => a.textContent)`);
  assert.ok(textes.some((t) => /Matière à surveiller : Sciences/.test(t) && /Sciences : 1\/6 sur 3 semaines, surtout « /.test(t)));
  assert.ok(textes.some((t) => /Matière à surveiller : FHGES/.test(t)));

  // Ignorer Sciences : l'alerte disparaît, rien n'a basculé.
  const cliquer = (titre, bouton) => cdp.evaluer(`(() => { const a = [...document.querySelectorAll('.alerte-veille')].find((x) => x.querySelector('h5').textContent.includes(${JSON.stringify(titre)}));
    [...a.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(bouton)}).click(); return true; })()`);
  await cliquer('Sciences', 'Ignorer');
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.alerte-veille').length === 1`), 'Sciences ignorée');

  // Passer FHGES en Matière à soutenir : elle devient un Chapitre en difficulté, avec un lien vers la Leçon.
  await cliquer('FHGES', 'Passer en Matière à soutenir');
  await jusqua(() => cdp.evaluer(`document.querySelector('.alerte-veille h5')?.textContent === 'Chapitre en difficulté en FHGES'`), 'chapitre en difficulté');
  assert.equal(await cdp.evaluer(`!!document.querySelector('.alerte-veille a.lien-lecon[href^="#/apercu/"]')`), true);
  const soutenir = await (await fetch(`${hote}api/eleves/${slug}/parent/bulletins`)).json();
  assert.deepEqual(soutenir.matieresASoutenir, ['FHGES']);
});
