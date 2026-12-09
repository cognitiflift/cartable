// Écran Réglages (#327, ADR 0007), ouvert depuis « Qui es-tu ? » sans mot de passe : pour chacun des appels du prof,
// rangés en deux groupes, une liste Modèle et une liste Effort ; un changement s'enregistre aussitôt (PUT
// /api/reglages/<tâche>). « Revenir aux réglages conseillés » vide les Réglages (DELETE /api/reglages).
// `outils` : { h, api, montrer } de public/app.js (pas d'import circulaire).

import { TEXTES_REGLAGES, GROUPES_REGLAGES, LIBELLES_EFFORT, libelleOption, libelleMesures } from './reglages-texte.js';

export async function ecranReglages(outils) {
  dessiner(await outils.api('reglages'), outils);
  scrollTo(0, 0);
}

function dessiner(etat, outils, annonce = '') {
  const { h, api, montrer } = outils;
  const statut = h('p', { className: 'doux reglages-statut', role: 'status' }, annonce);
  // Un geste : l'état renvoyé redessine l'écran, le focus revenant sur la liste touchée.
  const envoyer = async (requete, message, focus) => {
    try {
      dessiner(await requete(), outils, message);
      if (focus) document.getElementById(focus)?.focus();
    } catch (e) {
      statut.textContent = e.message;
      statut.className = 'erreur reglages-statut';
    }
  };
  const liste = (tache, champ, options) => {
    const id = `reglage-${tache.cle}-${champ}`;
    return h('label', { className: 'reglage-champ', htmlFor: id }, h('span', {}, TEXTES_REGLAGES[champ]),
      h('select', {
        id,
        onchange: (ev) => envoyer(() => api(`reglages/${tache.cle}`, { method: 'PUT', body: { ...tache.effectif, [champ]: ev.target.value } }), TEXTES_REGLAGES.enregistre, id),
      }, options.map(({ valeur, libelle }) => h('option', { value: valeur, selected: tache.effectif[champ] === valeur }, libelleOption(libelle, tache.conseille[champ] === valeur)))));
  };
  const ligne = (tache) => h('li', { className: 'reglage' },
    h('div', { className: 'reglage-tete' },
      h('strong', {}, tache.libelle),
      tache.change && h('span', { className: 'reglage-change' }, TEXTES_REGLAGES.change)),
    h('p', { className: 'doux reglage-role' }, tache.role),
    h('p', { className: 'doux reglage-mesures' }, libelleMesures(tache.mesures)),
    h('div', { className: 'reglage-listes' },
      liste(tache, 'modele', etat.modeles.map((m) => ({ valeur: m.id, libelle: m.libelle }))),
      liste(tache, 'effort', etat.efforts.map((e) => ({ valeur: e, libelle: LIBELLES_EFFORT[e] ?? e })))));
  montrer(
    h('a', { className: 'retour-accueil', href: '#/' }, TEXTES_REGLAGES.retour),
    h('h2', {}, TEXTES_REGLAGES.titre),
    h('p', { className: 'doux' }, TEXTES_REGLAGES.intro),
    GROUPES_REGLAGES.map((groupe) => h('section', { className: 'reglages-groupe' },
      h('h3', {}, groupe.titre),
      h('ul', { className: 'reglages-liste' }, etat.taches.filter((t) => t.groupe === groupe.id).map(ligne)))),
    h('button', { type: 'button', className: 'secondaire reglages-reinitialiser', onclick: () => envoyer(() => api('reglages', { method: 'DELETE' }), TEXTES_REGLAGES.reinitialise) }, TEXTES_REGLAGES.reinitialiser),
    statut,
  );
}
