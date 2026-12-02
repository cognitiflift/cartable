// Schéma à trous (spec #287, lot A) : ce que la lecture du quiz (test/kit.test.js) ne couvre pas : le marquage dans la
// figure copiée, le passage par la Banque et les Révisions du jour, les répétées, la lecture à voix haute et le rendu
// (masquage dans la copie, jamais dans la page), avec un DOM factice (pas de jsdom dans le dépôt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraireFigure, construireFigure, textesDeTrous } from '../public/kit/v1/figure-logique.js';
import { quizDeLaPage, questionsIgnoreesDeLaPage, ajouterReponsesDuQuiz, questionDuContenu, contenuDeQuestion } from '../lib/banque.js';
import { questionsRepetees } from '../lib/repetees.js';
import { corriger, lireQuiz, reponseAttendue } from '../public/kit/v1/quiz-logique.js';
import { texteDeQuestion } from '../public/kit/v1/lecture-logique.js';
import { textesDeTrousDeLaPage } from '../public/kit/v1/figure.js';

const QUIZ = {
  objectifs: [1],
  questions: [
    { id: 'q1', enonce: 'Où sort la lave ?', reponses: ['Le cratère', 'La racine'], bonne: 0, explication: 'Par le cratère.' },
    {
      id: 's1', type: 'schema', enonce: 'Place les noms sur le schéma du volcan.', figure: 'volcan',
      trous: ['cratere', 'chambre'], intrus: ['nuage', 'racine'], explication: 'Le magma monte de la chambre au cratère.',
    },
  ],
};
const page = (quiz = QUIZ) => `<!doctype html><html><body>
<figure class="kit-figure" id="volcan"><svg viewBox="0 0 100 50">
  <text class="kit-place-cratere" x="50" y="5">cratère</text>
  <g class="kit-place-chambre"><text x="50" y="45">chambre magmatique</text></g>
</svg><figcaption>Schéma d'un volcan</figcaption></figure>
<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script></body></html>`;

test('Schéma à trous : la marque kit-place-<id> passe la liste blanche de la copie, sur le <text> comme sur le <g>', () => {
  const copie = extraireFigure(page(), 'volcan');
  assert.deepEqual(copie.enfants[0].enfants[0].attributs, { class: 'kit-place-cratere', x: '50', y: '5' });
  assert.equal(copie.enfants[0].enfants[1].attributs.class, 'kit-place-chambre');
  assert.deepEqual(textesDeTrous(copie), { cratere: 'cratère', chambre: 'chambre magmatique' });
  assert.equal(textesDeTrous(null), null);
  // Une classe étrangère au Kit est retirée : elle ne marque rien.
  const etrangere = extraireFigure('<figure class="kit-figure" id="f"><svg><text class="place-x">a</text></svg></figure>', 'f');
  assert.deepEqual(textesDeTrous(etrangere), {});
});

test('Schéma à trous : la Banque garde la question avec ses textes et la copie de la figure marquée ; la Révision la corrige', () => {
  const html = page();
  const quiz = quizDeLaPage(html);
  const q = quiz.questions[1];
  assert.deepEqual(q.textes, ['cratère', 'chambre magmatique']);
  const resultat = { id: 's1', juste: false, points: 0.5, sur: true, bonus: false };
  const banque = ajouterReponsesDuQuiz({}, { page: 'p.html', quiz, html, resultats: [resultat], date: '2026-10-01T10:00:00.000Z' });
  const { contenu } = banque['p.html#s1'];
  assert.equal(contenu.type, 'schema');
  assert.deepEqual(contenu.trous, ['cratere', 'chambre']);
  assert.deepEqual(contenu.textes, ['cratère', 'chambre magmatique']);
  assert.deepEqual(contenu.figure, extraireFigure(html, 'volcan')); // copie avec ses marques
  // Révision du jour : le serveur corrige d'après le contenu gardé, sans la page.
  const aRevoir = questionDuContenu(contenu);
  assert.equal(corriger(aRevoir, [0, 2]).points, 0.5);
  assert.equal(corriger(aRevoir, reponseAttendue(aRevoir)).juste, true);
  assert.equal(contenuDeQuestion(q, [1], null).figure, undefined);
});

test('Schéma à trous : la page signale au prof une figure introuvable, un trou inconnu et le Pré-test', () => {
  const avec = (champs, racine = {}) => questionsIgnoreesDeLaPage(page({ ...QUIZ, ...racine, questions: [QUIZ.questions[0], { ...QUIZ.questions[1], ...champs }] }));
  assert.deepEqual(questionsIgnoreesDeLaPage(page()), []);
  assert.match(avec({ figure: 'absente' })[0].raison, /figure « absente » introuvable/);
  assert.match(avec({ trous: ['cratere', 'sommet'] })[0].raison, /trou « sommet » absent/);
  assert.match(avec({}, { pretest: true })[0].raison, /Pré-test/);
});

test('Schéma à trous : une question répétée est relevée d’après ses étiquettes', () => {
  const html = page();
  const quiz = quizDeLaPage(html);
  const banque = ajouterReponsesDuQuiz({}, { page: 'autre.html', quiz, html, resultats: [{ id: 's1', juste: true, bonus: false }], date: '2026-10-01T10:00:00.000Z' });
  const repetees = questionsRepetees(html, banque, 'p.html');
  assert.deepEqual(repetees.map((r) => r.id), ['s1']);
});

test('Schéma à trous : la lecture à voix haute donne les étiquettes triées, jamais la réponse', () => {
  const [, q] = quizDeLaPage(page()).questions;
  const texte = texteDeQuestion(q);
  assert.match(texte, /Les étiquettes : chambre magmatique[^ ]* cratère[^ ]* nuage[^ ]* racine/);
  assert.doesNotMatch(texte, /Bravo|bonne réponse/);
});

// Un DOM factice : de quoi construire le rendu et toucher ses boutons.
class Noeud {
  constructor(balise) { Object.assign(this, { tagName: balise.toUpperCase(), enfants: [], attrs: {}, dataset: {}, ecouteurs: {}, classes: new Set(), textContent: '', hidden: false, disabled: false }); }
  set className(v) { this.classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this.classes].join(' '); }
  get classList() { const s = this.classes; return { add: (c) => s.add(c), contains: (c) => s.has(c), toggle: (c, f) => (f ? s.add(c) : s.delete(c)) }; }
  append(...c) { this.enfants.push(...c); if (typeof c[0] === 'string' && this.enfants.length === 1) this.textContent = c[0]; }
  setAttribute(n, v) { this.attrs[n] = String(v); if (n === 'class') this.className = v; }
  getAttribute(n) { return n === 'class' ? this.className || null : this.attrs[n] ?? null; }
  addEventListener(t, f) { (this.ecouteurs[t] ??= []).push(f); }
  click() { if (!this.disabled) for (const f of this.ecouteurs.click ?? []) f(); }
  descendants() { return this.enfants.filter((e) => typeof e === 'object').flatMap((e) => [e, ...e.descendants()]); }
  querySelectorAll() { return this.descendants().filter((e) => e.className); }
  cloneNode() { return this; }
  removeAttribute() {}
  querySelector(balise) { return this.descendants().find((e) => e.tagName === balise.toUpperCase()) ?? null; }
}
const texteSvg = (classe, texte) => { const t = new Noeud('text'); t.className = classe; t.textContent = texte; return t; };

test('Schéma à trous : le rendu masque les textes marqués dans la copie, se remplit en touchant et se corrige', async () => {
  globalThis.document = { createElement: (b) => new Noeud(b) };
  try {
    const { rendreSchema } = await import('../public/kit/v1/rendus/schema.js');
    const quiz = lireQuiz(QUIZ, { textesDeFigure: (id) => textesDeTrous(extraireFigure(page(), id)) });
    const q = quiz.questions[1];
    const figure = new Noeud('figure');
    const cratere = texteSvg('kit-place-cratere', 'cratère');
    const chambre = new Noeud('g'); chambre.className = 'kit-place-chambre';
    const dedans = new Noeud('text'); dedans.textContent = 'chambre magmatique'; chambre.enfants.push(dedans);
    figure.enfants.push(cratere, chambre);
    let reponse = null;
    const rendu = rendreSchema(q, { quandPrete: (r) => { reponse = r; }, figure });
    assert.equal(rendu.figureIntegree, true);
    assert.equal(cratere.textContent, '①'); // masqué dans la copie
    assert.equal(dedans.textContent, '②');
    const [, emplacements, banque, valider] = rendu.zone.enfants;
    const etiquette = (t) => banque.enfants.find((b) => b.textContent === t);
    assert.deepEqual(banque.enfants.map((b) => b.textContent).sort(), ['chambre magmatique', 'cratère', 'nuage', 'racine']);
    assert.equal(valider.disabled, true);
    // Étiquette puis emplacement (sur le schéma pour l'un, dans la liste pour l'autre).
    etiquette('cratère').click();
    cratere.click();
    assert.equal(cratere.textContent, 'cratère');
    assert.equal(etiquette('cratère').disabled, true);
    etiquette('nuage').click();
    emplacements.enfants[1].click();
    assert.equal(dedans.textContent, 'nuage');
    assert.equal(valider.disabled, false);
    // Un emplacement touché sans étiquette choisie rend son étiquette à la banque.
    emplacements.enfants[1].click();
    assert.equal(dedans.textContent, '②');
    assert.equal(etiquette('nuage').disabled, false);
    etiquette('chambre magmatique').click();
    chambre.click();
    valider.click();
    assert.deepEqual(reponse, [0, 1]);
    // Correction : « Je ne sais pas » (sans détail) remet les bons textes en place.
    rendu.figer();
    rendu.montrerCorrection({});
    assert.equal(cratere.textContent, 'cratère');
    assert.equal(chambre.classList.contains('kit-bonne'), true);
    assert.equal(emplacements.enfants[0].classList.contains('kit-bonne'), true);
  } finally {
    delete globalThis.document;
  }
});

test('Schéma à trous : la page et le serveur lisent les mêmes textes à retrouver (parité)', () => {
  // Les mêmes SVG, en HTML pour le serveur (textesDeTrous) et en DOM factice pour la page (textesDeTrousDeLaPage).
  const cas = {
    'text marqué': { svg: '<text class="kit-place-a">cratère</text>', noeuds: () => [texteSvg('kit-place-a', 'cratère')] },
    'g marqué': { svg: '<g class="kit-place-a"><text>chambre   magmatique </text></g>', noeuds: () => { const g = new Noeud('g'); g.className = 'kit-place-a'; g.enfants.push(texteSvg('', 'chambre   magmatique ')); return [g]; } },
    'marque absente': { svg: '<text>cratère</text>', noeuds: () => [texteSvg('', 'cratère')] },
    'texte vide': { svg: '<text class="kit-place-a">  </text>', noeuds: () => [texteSvg('kit-place-a', '  ')] },
  };
  for (const [nom, { svg, noeuds }] of Object.entries(cas)) {
    const serveur = textesDeTrous(extraireFigure(`<figure class="kit-figure" id="f"><svg>${svg}</svg></figure>`, 'f'));
    const figure = new Noeud('figure'); figure.className = 'kit-figure'; figure.enfants.push(...noeuds());
    const doc = { getElementById: (id) => (id === 'f' ? figure : null) };
    assert.deepEqual(textesDeTrousDeLaPage(doc, 'f'), serveur, nom);
  }
  assert.equal(textesDeTrousDeLaPage({ getElementById: () => null }, 'f'), null);
});
