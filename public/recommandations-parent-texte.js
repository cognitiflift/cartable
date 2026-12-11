// La rubrique « Recommandations » de la Vue parent (spec #338 §5, ticket #342) : ce que le prof recommande à l'Élève et pourquoi,
// l'historique (RECO_HISTORIQUE_JOURS derniers jours), les recommandations retirées, les matières sans donnée de classe. `vue` vient de
// lib/recommandations-parent.js (`vueParent` + `sansDonnee`) ; les nombres de jours et de semaines viennent d'elle (`historiqueJours`,
// `semainesSansDonnee`, seuils de lib/veille.js). Les textes sont purs ; le dessin reçoit `h`, `api`, `styleLigne`.

import { pluriel } from './vers-acquis-texte.js';

export const TEXTES_RECOMMANDATIONS_PARENT = {
  intro: 'Ce que le prof conseille à l’Élève sur son accueil, et pourquoi. L’Élève ne lit que la première raison qu’il peut entendre ; ici, toutes.',
  videAujourdhui: 'Rien n’est recommandé aujourd’hui (ou l’Élève n’a pas encore ouvert son accueil).',
  faite: '✓ Faite',
  ecarter: 'Ne plus recommander',
  retablir: 'Rétablir',
  titreHistorique: (jours) => `Les ${jours} derniers jours`,
  videHistorique: 'Rien à raconter pour l’instant.',
  titreEcartees: 'Recommandations retirées',
  videEcartees: 'Aucune : le prof peut tout recommander.',
  noteEcartees: 'Une recommandation rétablie revient sur l’accueil de l’Élève à son prochain affichage.',
  titreSansDonnee: 'Où l’appli ne voit rien',
};

// `disparue` : le besoin n'existe plus (soutien décoché, Leçon archivée, recommandation retirée) : rien n'a été ignoré. Seule `expiree` l'a été.
export const ISSUES_RECOMMANDATION = { faite: 'faite', disparue: 'plus d’actualité', expiree: 'ignorée (expirée)', null: 'en cours' };
export const texteIssue = (issue) => ISSUES_RECOMMANDATION[issue ?? 'null'];

export const texteHistorique = (h) => `${h.nom} : ${texteIssue(h.issue)}, ${pluriel(h.jours, 'jour')} affiché${h.jours > 1 ? 's' : ''} (depuis le ${h.depuis.slice(8, 10)}/${h.depuis.slice(5, 7)})`;
export const texteSansDonnee = (matiere, semaines) => `Aucune donnée de classe en ${matiere} depuis ${pluriel(semaines, 'semaine')}`;
export const libelleEcarter = (r) => `${TEXTES_RECOMMANDATIONS_PARENT.ecarter} : ${r.libelle}`;
export const libelleRetablir = (e) => `${TEXTES_RECOMMANDATIONS_PARENT.retablir} : ${e.libelle}`;

// Indicateur « part des recommandations faites » (#342), par source ; `part` : { total, parSource } de lib/indicateurs.js.
export const SOURCES_RECOMMANDATION = { controle: 'contrôle', interro: 'Interro décrite', lacune: 'Lacune', point: 'notion vue au Point', scolaire: 'Leçon scolaire', bilan: 'Bilan', chapitre: 'Chapitre en difficulté', epingle: 'attendu choisi', inconnue: 'source inconnue' };
const partDe = (l) => `${l.pourcentage} % (${l.faites} sur ${pluriel(l.recommandations, 'recommandation')})`;
export const texteRecommandationsFaites = (part) => (part?.total?.recommandations
  ? `${partDe(part.total)}${part.parSource.length > 1 ? ` : ${part.parSource.map((l) => `${SOURCES_RECOMMANDATION[l.source] ?? l.source} ${partDe(l)}`).join(' ; ')}` : ''}.`
  : 'aucune recommandation sur la période.');

export function recommandationsParent(vue, contexte, { h, api, styleLigne }) {
  const t = TEXTES_RECOMMANDATIONS_PARENT;
  const { aujourdhui = [], historique = [], ecartees = [], sansDonnee = [], historiqueJours, semainesSansDonnee } = vue ?? {};
  const erreur = h('p', { className: 'erreur', role: 'alert' });
  const agir = (fn) => async (e) => {
    e.target.disabled = true;
    try { await fn(); await contexte.recharger(); } catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
  };
  const ecarter = (cible, libelle, ecartee) => agir(() => api(`eleves/${contexte.slug}/parent/recommandations`, { method: 'PUT', body: { cible, libelle, ecartee } }));
  return h('div', { className: 'recommandations-parent' },
    h('p', { className: 'doux' }, t.intro),
    aujourdhui.length ? h('div', { className: 'alertes-parent' }, aujourdhui.map((r) => h('article', { className: 'reco-parent', style: styleLigne(r.matiere) },
      h('h5', {}, r.libelle),
      r.faite && h('p', { className: 'recommandation-fait' }, t.faite),
      h('p', { className: 'doux' }, r.matiere),
      h('ul', {}, r.raisons.map((x) => h('li', {}, x))),
      h('div', { className: 'alerte-actions' },
        h('button', { className: 'secondaire', 'aria-label': libelleEcarter(r), onclick: ecarter(r.cible, r.libelle, true) }, t.ecarter)))))
      : h('p', { className: 'doux' }, t.videAujourdhui),
    h('h5', {}, t.titreHistorique(historiqueJours)),
    historique.length ? h('ul', { className: 'historique-recommandations' }, historique.map((x) => h('li', {}, texteHistorique(x)))) : h('p', { className: 'doux' }, t.videHistorique),
    sansDonnee.length > 0 && [h('h5', {}, t.titreSansDonnee), h('ul', {}, sansDonnee.map((m) => h('li', {}, texteSansDonnee(m, semainesSansDonnee))))],
    h('h5', {}, t.titreEcartees),
    ecartees.length > 0 && h('p', { className: 'doux' }, t.noteEcartees),
    ecartees.length ? h('ul', { className: 'ecartees-recommandations' }, ecartees.map((e) => h('li', {}, e.libelle, ' ',
      h('button', { className: 'secondaire', 'aria-label': libelleRetablir(e), onclick: ecarter(e.cible, e.libelle, false) }, t.retablir)))) : h('p', { className: 'doux' }, t.videEcartees),
    erreur);
}
