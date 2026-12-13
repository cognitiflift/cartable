// Programme de l'Élève (#280) à largeur de téléphone : bouton sous les Leçons (absent pour un niveau sans liste),
// matières avec résumé, vue Sciences par thème dans l'ordre du référentiel, attendus dessinés par `station` avec leur
// état en mots, texte long rendu en entier, pas de défilement horizontal. Vrai Chromium sans interface piloté par CDP
// (même harnais que test/controle-proche-navigateur.test.js). Ignoré avec un message sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, slug, slugSansListe, slugVu, slugPoint, idContinuer, idContinuerTheme;

// Attendus de la vraie liste de Sciences de S1 (attendus/secondaire-1/sciences.json).
const ECOSYSTEME = 'Décrire un écosystème : biotope, biocénose et relations entre vivants (prédation, parasitisme, coopération, compétition)';
const JOUR_MS = 86_400_000;

// Leçon d'attendu en fixture : son Objectif « attendu » réussi à un quiz (atteint), ou à deux quiz à deux jours d'écart (Retenu).
async function leconDAttendu(store, eleves, id, texte, quiz) {
  const l = await store.creerLecon(slug, { sujet: texte, mode: 'libre', attendu: { id, categorie: 'Sciences', niveau: 'Secondaire 1', texte } });
  const dir = path.join(eleves, slug, 'lecons', l.id);
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: texte, categorie: 'Sciences', objectifs: [texte] }));
  const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
  etat.scores = Array.from({ length: quiz }, (_, i) => ({ score: 100, objectifs: [1], date: new Date(Date.now() - (2 - i) * JOUR_MS).toISOString() }));
  await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
  return l.id;
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-programme-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Prog-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  slugSansListe = (await store.creerEleve({ pseudo: 'Sans-Liste', age: 12, niveau: 'Autre' })).slug;
  await leconDAttendu(store, eleves, 's1-sciences-02', ECOSYSTEME, 2);
  await leconDAttendu(store, eleves, 's1-sciences-10', 'Distinguer un mélange d\'un corps pur avec un modèle moléculaire et différencier soluté, solvant et solution', 1);
  // « Vu en classe » (#283) : un Point d'il y a 3 jours relie une notion de Sciences à s1-sciences-10 ; FHGES sans attendu.
  slugVu = (await store.creerEleve({ pseudo: 'Vu-Classe', age: 12, niveau: 'Secondaire 1' })).slug;
  const date = new Date(Date.now() - 3 * JOUR_MS);
  date.setHours(18, 0, 0, 0);
  await fs.writeFile(path.join(eleves, slugVu, 'point.json'), JSON.stringify({ points: [{ semaine: '2026-W48', date: date.toISOString(), matieres: [
    { categorie: 'Sciences', notion: 'Les mélanges et corps purs', questions: false, attendu: 's1-sciences-10', creneaux: [{ jour: 'lundi', periodes: [1] }] },
    { categorie: 'FHGES', notion: 'Les cartes', questions: false },
  ] }] }));
  // « Faire le point » (#352) : Sciences sans Bilan, Mathématiques avec un Bilan en cours, Français avec un Bilan dont le quiz date d'hier.
  slugPoint = (await store.creerEleve({ pseudo: 'Point-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  const bilan = async (categorie, { rates, hier = false } = {}) => {
    const l = await store.creerLecon(slugPoint, { sujet: `Bilan de ${categorie}`, mode: 'libre', bilan: { categorie, niveau: 'Secondaire 1', attendus: [], repli: false, perimetre: 'matiere' } });
    const dir = path.join(eleves, slugPoint, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: l.sujet, categorie, objectifs: [] }));
    const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
    if (rates) etat.bilan.rates = rates;
    if (hier) etat.scores = [{ score: 50, objectifs: [], date: new Date(Date.now() - 2 * JOUR_MS).toISOString() }, { score: 100, objectifs: [1], date: new Date(Date.now() - 2 * JOUR_MS).toISOString() }];
    if (hier) await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: l.sujet, categorie, objectifs: ['Objectif atteint'] }));
    await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
    return l.id;
  };
  // « Vu en classe » et « Choisi pour toi » en Sciences : aucun bouton « Faire le point » dans ces deux sections (#353).
  await fs.writeFile(path.join(eleves, slugPoint, 'point.json'), JSON.stringify({ points: [{ semaine: '2026-W48', date: date.toISOString(), matieres: [
    { categorie: 'Sciences', notion: 'Les mélanges et corps purs', questions: false, attendu: 's1-sciences-10', creneaux: [{ jour: 'lundi', periodes: [1] }] },
  ] }] }));
  await store.modifierProfil(slugPoint, { epingles: { Sciences: ['s1-sciences-03'] } });
  // Un Bilan de thème en cours (Chimie) et un autre dont le quiz date d'hier (Biologie).
  const bilanTheme = async (theme, { hier = false } = {}) => {
    const l = await store.creerLecon(slugPoint, { sujet: `Bilan de Sciences : ${theme}`, mode: 'libre', bilan: { categorie: 'Sciences', niveau: 'Secondaire 1', attendus: [], repli: false, perimetre: 'theme', theme } });
    const dir = path.join(eleves, slugPoint, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: l.sujet, categorie: 'Sciences', objectifs: [] }));
    const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
    if (hier) {
      etat.bilan.rates = [];
      etat.scores = [{ score: 50, objectifs: [], date: new Date(Date.now() - 2 * JOUR_MS).toISOString() }, { score: 100, objectifs: [1], date: new Date(Date.now() - 2 * JOUR_MS).toISOString() }];
      await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: l.sujet, categorie: 'Sciences', objectifs: ['Objectif atteint'] }));
    }
    await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
    return l.id;
  };
  idContinuerTheme = await bilanTheme('Chimie');
  await bilanTheme('Biologie', { hier: true });
  idContinuer = await bilan('Mathématiques');
  await bilan('Français', { rates: [], hier: true });
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
});

after(async () => { await environnement?.fermer(); });

const ouvrirAccueil = async (s) => {
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(s)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.lecons-tete')`), 'accueil affiché');
};

test('Programme : bouton sous les Leçons, matières avec résumé, Sciences par thème, stations et états en mots, texte entier, sans défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slug);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('a.bouton-programme')`), 'bouton du Programme');
  assert.equal(await cdp.evaluer(`document.querySelector('a.bouton-programme').textContent`), '🗺️ Mon programme');
  assert.equal(await cdp.evaluer(`document.querySelector('.reseau').compareDocumentPosition(document.querySelector('a.bouton-programme')) & Node.DOCUMENT_POSITION_FOLLOWING`), 4, 'sous les Leçons');

  await cdp.evaluer(`document.querySelector('a.bouton-programme').click(); true`);
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.programme-matiere').length === 10`), 'les 10 matières de S1');
  const sciences = await cdp.evaluer(`[...document.querySelectorAll('.programme-matiere')].find((m) => m.querySelector('strong').textContent === 'Sciences').querySelector('.programme-resume').textContent`);
  assert.equal(sciences, '2 sur 15 · 1 Retenu');
  assert.doesNotMatch(await cdp.evaluer(`document.getElementById('app').textContent`), /%/);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal (matières)');

  await cdp.evaluer(`[...document.querySelectorAll('.programme-matiere')].find((m) => m.querySelector('strong').textContent === 'Sciences').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/programme/Sciences' && !!document.querySelector('.programme-attendu')`), 'vue Sciences');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.programme-theme h3')].map((t) => t.textContent)`), ['Démarche scientifique', 'Biologie', 'Chimie', 'Physique']);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-attendu .station').length`), 15, 'une station par attendu');
  const etats = await cdp.evaluer(`[...document.querySelectorAll('.programme-attendu')].map((a) => [a.querySelector('.station').className, a.querySelector('small').textContent])`);
  assert.deepEqual(etats[0], ['station pas-encore', 'pas commencé']);
  assert.ok(etats.some(([c, e]) => c === 'station retenue' && e === 'Retenu'), 'un attendu Retenu');
  assert.ok(etats.some(([c, e]) => c === 'station atteinte' && e === 'atteint'), 'un attendu atteint');

  const long = await cdp.evaluer(`(() => {
    const a = [...document.querySelectorAll('.programme-attendu')].find((x) => x.textContent.includes('biocénose'));
    const t = a.querySelector('.programme-attendu-texte');
    const hauteurLigne = parseFloat(getComputedStyle(t).lineHeight) || 20;
    return { texte: t.firstChild.textContent, haut: t.getBoundingClientRect().height > 2 * hauteurLigne, coupe: getComputedStyle(t).textOverflow, cible: a.getBoundingClientRect().height >= 44, large: a.getBoundingClientRect().width > innerWidth * 0.8 };
  })()`);
  assert.equal(long.texte.replace(/ /g, ' '), ECOSYSTEME, 'texte entier');
  assert.equal(long.haut, true, 'sur plusieurs lignes');
  assert.notEqual(long.coupe, 'ellipsis');
  assert.equal(long.cible, true, 'cible tactile ≥ 44 px');
  assert.equal(long.large, true, 'pleine largeur');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal (Sciences)');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelector('.programme').childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent)`), [], 'aucun texte parasite (sections vides)');

  // Toucher un attendu sans Leçon (#281) : une seule question, « Tu en sais déjà… » ; annuler ne crée rien.
  await cdp.evaluer(`document.querySelector('button.programme-attendu').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('dialog.cadrage[open]')`), 'question du Cadrage');
  assert.match(await cdp.evaluer(`document.querySelector('dialog.cadrage h2').textContent`), /^Sur « .* », tu en sais déjà…$/);
  assert.equal(await cdp.evaluer(`!!document.querySelector('.cadrage-etape')`), false, 'pas de « Question 1 sur 2 »');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('button.programme-attendu:disabled').length`), 15, 'rangées désactivées');
  await cdp.evaluer(`document.querySelector('dialog.cadrage .annuler').click(); true`);
  await jusqua(() => cdp.evaluer(`!document.querySelector('dialog.cadrage') && !document.querySelector('button.programme-attendu:disabled')`), 'Cadrage annulé');
  // Un attendu qui a sa Leçon d'attendu l'ouvre directement.
  await cdp.evaluer(`[...document.querySelectorAll('button.programme-attendu')].find((x) => x.textContent.includes('biocénose')).click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash.startsWith('#/lecon/')`), 'Leçon d’attendu ouverte');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Programme : pas de bouton pour un niveau sans liste d’attendus', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugSansListe);
  assert.equal(await cdp.evaluer(`!!document.querySelector('a.bouton-programme')`), false);
});

test('Programme : « Vu en classe » en tête de Sciences avec le jour du Point, absent en FHGES', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugVu);
  await cdp.evaluer(`location.hash = '#/programme/Sciences'; true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.programme-attendu')`), 'vue Sciences');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.programme-theme h3')].map((t) => t.textContent)`), ['Vu en classe', 'Démarche scientifique', 'Biologie', 'Chimie', 'Physique'], 'en tête, avant les thèmes');
  const jour = new Date(Date.now() - 3 * JOUR_MS);
  const attendu = `vu le ${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][jour.getDay()]} ${String(jour.getDate()).padStart(2, '0')}/${String(jour.getMonth() + 1).padStart(2, '0')}`;
  const vu = await cdp.evaluer(`[...document.querySelectorAll('.programme-vu .programme-attendu')].map((a) => [a.querySelector('.station').className, a.textContent])`);
  assert.equal(vu.length, 1);
  assert.equal(vu[0][0], 'station pas-encore', 'sa station');
  assert.match(vu[0][1], /mélange/);
  assert.match(vu[0][1], /pas commencé/);
  assert.ok(vu[0][1].endsWith(attendu), `« ${attendu} »`);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-attendu .station').length`), 16, 'il reste aussi sous son thème');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');

  await cdp.evaluer(`location.hash = '#/programme/FHGES'; true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/programme/FHGES' && document.querySelector('.programme h2')?.textContent === 'FHGES'`), 'vue FHGES');
  assert.equal(await cdp.evaluer(`!!document.querySelector('.programme-vu')`), false, 'pas de « Vu en classe » sans attendu relié');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Programme : « Faire le point » sous la matière, trois libellés selon l’état, sans défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugPoint);
  const libelle = async (categorie) => {
    await cdp.evaluer(`location.hash = '#/programme/${categorie}'; true`);
    await jusqua(() => cdp.evaluer(`document.querySelector('.programme h2')?.textContent === '${categorie}'`), `vue ${categorie}`);
    return cdp.evaluer(`(() => {
      const b = document.querySelector('.programme-point');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const resume = document.querySelector('.programme-resume').getBoundingClientRect();
      const premier = document.querySelector('.programme-theme').getBoundingClientRect();
      return { texte: b.textContent, haut: r.height >= 44, sousLeResume: r.top >= resume.bottom, avantLesAttendus: r.bottom <= premier.top, large: document.documentElement.scrollWidth <= innerWidth };
    })()`);
  };
  for (const [categorie, texte] of [['Sciences', 'Faire le point'], ['Mathématiques', 'Continuer'], ['Français', 'Refaire le point']]) {
    const b = await libelle(categorie);
    assert.equal(b?.texte, texte, categorie);
    assert.deepEqual([b.haut, b.sousLeResume, b.avantLesAttendus, b.large], [true, true, true, true], `${categorie} : touchable, sous le résumé, sans défilement horizontal`);
    assert.doesNotMatch(await cdp.evaluer(`document.getElementById('app').textContent`), /bilan|test|évaluation|examen/i, 'jamais le mot « Bilan » côté Élève');
  }
  // « Continuer » ouvre le point en cours.
  await libelle('Mathématiques');
  await cdp.evaluer(`document.querySelector('.programme-point').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/lecon/${idContinuer}'`), 'point en cours ouvert');
  assert.deepEqual(cdp.erreursPage, []);
});

test('Programme : « Faire le point » à côté de chaque thème, absent sous « Vu en classe » et « Choisi pour toi »', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(slugPoint);
  await cdp.evaluer(`location.hash = '#/programme/Sciences'; true`);
  await jusqua(() => cdp.evaluer(`document.querySelector('.programme h2')?.textContent === 'Sciences' && !!document.querySelector('.programme-attendu')`), 'vue Sciences');
  const themes = await cdp.evaluer(`[...document.querySelectorAll('.programme-theme-entete')].map((e) => {
    const b = e.querySelector('button.programme-point'); const r = b.getBoundingClientRect(); const t = e.querySelector('h3').getBoundingClientRect();
    return { titre: e.querySelector('h3').textContent, texte: b.textContent, nom: b.getAttribute('aria-label'), haut: r.height >= 44, dansLeCadre: r.right <= innerWidth && t.right <= innerWidth };
  })`);
  assert.deepEqual(themes.map((t) => [t.titre, t.texte]), [['Démarche scientifique', 'Faire le point'], ['Biologie', 'Refaire le point'], ['Chimie', 'Continuer'], ['Physique', 'Faire le point']]);
  assert.equal(themes.find((t) => t.titre === 'Chimie').nom, 'Continuer : Chimie');
  assert.ok(themes.every((t) => t.haut && t.dansLeCadre), 'touchables et sans débordement');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-vu, .programme-choisis').length`), 2, 'les deux sections sont là');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.programme-vu button.programme-point, .programme-choisis button.programme-point, .programme-vu h3 ~ button, .programme-choisis h3 ~ button').length`), 0, 'pas de bouton sous « Vu en classe » ni « Choisi pour toi »');
  assert.equal(await cdp.evaluer(`document.querySelectorAll('button.programme-point').length`), 5, 'un pour la matière, un par thème');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal');
  assert.doesNotMatch(await cdp.evaluer(`document.getElementById('app').textContent`), /bilan|test|évaluation|examen/i);

  // « Continuer » sur un thème ouvre son point en cours.
  await cdp.evaluer(`[...document.querySelectorAll('.programme-theme-entete button')].find((b) => b.textContent === 'Continuer').click(); true`);
  await jusqua(() => cdp.evaluer(`location.hash === '#/lecon/${idContinuerTheme}'`), 'point du thème ouvert');
  assert.deepEqual(cdp.erreursPage, []);
});
