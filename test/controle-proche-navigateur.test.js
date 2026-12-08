// Contrôle proche sur l'accueil (#261) : bandeau de J-3 à J, le plus proche d'abord, absent à J-4 et après la date,
// félicitation sans Question due, clic vers les Révisions du jour. Vrai Chrome/Chromium sans interface piloté par CDP
// via test/aide-navigateur.js, dates relatives à aujourd'hui. Ignoré avec un message sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, slug;

// Jour local à n jours d'aujourd'hui (AAAA-MM-JJ).
const jourDans = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Une Question de QCM ratée il y a 3 jours : due aujourd'hui.
const banqueDue = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`0001-page.html#q${i}`, {
  id: `q${i}`, page: '0001-page.html',
  contenu: { enonce: `Question ${i} ?`, reponses: ['Juste', 'Faux'], bonne: 0, explication: 'Parce que.', objectifs: [] },
  journal: [{ date: new Date(Date.now() - 3 * 86_400_000).toISOString(), juste: false, origine: 'quiz' }],
}]));

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-ctrl-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Ctrl-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  const lecons = [
    ['Volcans', 3, 2], ['Fractions', 1, 3], ['Verbes', 2, 0], ['Loin', 4, 1], ['Passé', -1, 1],
  ];
  for (const [titre, jours, dues] of lecons) {
    const l = await store.creerLecon(slug, { sujet: titre, mode: 'revision', dateControle: jourDans(jours) });
    const dir = path.join(eleves, slug, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre, categorie: 'Sciences', objectifs: [] }));
    if (dues) await fs.writeFile(path.join(dir, 'questions.json'), JSON.stringify(banqueDue(dues)));
  }
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

test('Accueil : contrôles de J-3 à J en tête, le plus proche d’abord, félicitation sans question due, clic vers les Révisions', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.encarts-controles') && !!document.querySelector('.lecon')`), 'accueil avec les contrôles');

  assert.equal(await cdp.evaluer(`document.querySelectorAll('.encart-controle').length`), 1, 'une seule carte');
  assert.equal(await cdp.evaluer(`document.querySelector('.encart-controle strong').textContent`), '📅 Contrôle de Fractions demain : 3 questions à revoir', 'le plus proche en titre');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.encart-suivant')].map((s) => s.textContent)`), [
    'Ensuite : Contrôle de Verbes dans 2 jours, tout est revu ✓',
    'Ensuite : Contrôle de Volcans dans 3 jours : 2 questions à revoir',
  ], 'ni J-4 ni contrôle passé ; dans l’ordre');
  assert.equal(await cdp.evaluer(`document.querySelector('.encarts-controles').previousElementSibling === null`), true, 'en tête de l’accueil');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');

  await cdp.evaluer(`document.querySelector('a.encart-controle').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/revisions' && !!document.querySelector('.revisions')`), 'Révisions du jour ouvertes');
  assert.deepEqual(cdp.erreursPage, []);
});
