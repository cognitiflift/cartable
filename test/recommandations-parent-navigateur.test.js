// Rubrique « Recommandations » de la Vue parent (#342) : celles du jour avec toutes leurs raisons, « Ne plus recommander »,
// « Rétablir », l'historique et la matière sans donnée de classe, dans un vrai Chrome piloté par CDP (ignoré sans navigateur).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();
let dossier, environnement, hote, base, cdp, slug;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const store = createStore(path.join(dossier, 'eleves'));
  slug = (await store.creerEleve({ pseudo: 'Cdp-Reco-Parent', age: 12, niveau: 'Secondaire 1' })).slug;
  // Un contrôle dans 3 jours : une recommandation du jour (source « contrôle »).
  const dans3 = new Date(Date.now() + 3 * 86_400_000), p = (n) => String(n).padStart(2, '0');
  await store.creerLecon(slug, { sujet: 'Les fractions', mode: 'revision', dateControle: `${dans3.getFullYear()}-${p(dans3.getMonth() + 1)}-${p(dans3.getDate())}`, point: { categorie: 'Mathématiques', notion: 'Les fractions' } });
  // Emploi du temps : Néerlandais sans aucune donnée de classe, Mathématiques avec un contrôle.
  const cours = (categorie) => ({ type: 'cours', matieres: [{ categorie, intitule: categorie }] });
  const vide = { type: 'vide' };
  await store.modifierEmploiDuTemps(slug, () => [{ grilles: [{ id: 'g1', date: new Date().toISOString(), grille: { periodes: [{ numero: 1, cases: { lundi: cours('Mathématiques'), mardi: cours('Langue moderne'), mercredi: vide, jeudi: vide, vendredi: vide } }] } }] }, null]);
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, hote, cdp } = environnement);
  await fetch(`${hote}api/eleves/${slug}/recommandations`); // l'accueil de l'Élève fige la liste du jour
});

after(async () => { await environnement?.fermer(); });

test('Vue parent : recommandations du jour, Ne plus recommander, Rétablir, matière sans donnée', { skip: raison, timeout: 40_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  const rubrique = () => `[...document.querySelectorAll('.bloc-parent section, .bloc-parent details')].find((s) => /Recommandations/.test(s.querySelector('h4, summary')?.textContent ?? ''))`;
  await jusqua(() => cdp.evaluer(`!!${rubrique()}?.querySelector('.reco-parent')`), 'recommandation affichée');
  const texte = () => cdp.evaluer(`${rubrique()}.textContent`);
  assert.match(await texte(), /Prépare ton contrôle de Mathématiques/);
  assert.match(await texte(), /C’est pour /);
  assert.match(await texte(), /Aucune donnée de classe en Langue moderne depuis 4 semaines/);
  assert.doesNotMatch(await texte(), /Aucune donnée de classe en Mathématiques/);

  // Ne plus recommander : elle quitte la liste du jour et rejoint les cibles écartées.
  await cdp.evaluer(`${rubrique()}.querySelector('.reco-parent button').click(); true`);
  await jusqua(() => cdp.evaluer(`!${rubrique()}.querySelector('.reco-parent') && !!${rubrique()}.querySelector('.ecartees-recommandations li')`), 'cible écartée');
  assert.deepEqual((await (await fetch(`${hote}api/eleves/${slug}/recommandations`)).json()).recommandations, [], 'partie de l’accueil');

  // Rétablir : elle quitte la liste des cibles écartées et revient sur l'accueil de l'Élève.
  await cdp.evaluer(`${rubrique()}.querySelector('.ecartees-recommandations button').click(); true`);
  await jusqua(() => cdp.evaluer(`!${rubrique()}.querySelector('.ecartees-recommandations')`), 'cible rétablie');
  assert.equal((await (await fetch(`${hote}api/eleves/${slug}/recommandations`)).json()).recommandations.length, 1);
});
