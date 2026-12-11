// L'encadré « Ton prof te recommande » de l'accueil (#339, ADR 0008) : les recommandations calculées par le serveur
// (lib/recommandations.js, route `recommandations`), une ligne chacune. `liste` : [{ cible, lecon, action, libelle, raison, nouveau, faite }],
// figée pour la journée (#341) : « Nouveau » jusqu'au lendemain pour une entrée apparue en cours de journée, ✓ pour une
// recommandation faite. Ni note, ni pourcentage, ni reproche ; la raison n'est là que quand l'Élève peut la lire.
export const TITRE_RECOMMANDATIONS = 'Ton prof te recommande';
export const TEXTE_TOUT_FAIT = 'Tout ce que je t’ai conseillé est fait ✓';
export const toutEstFait = (liste) => liste?.length > 0 && liste.every((r) => r.faite);

export const TEXTES_ACTION = {
  continuer: { texte: 'Continuer →', lien: (id) => `#/lecon/${id}` },
  reviser: { texte: 'Réviser →', lien: (id) => `#/revisions/${id}` },
};

// Caché quand il n'y a rien : mieux vaut aucune recommandation que du remplissage.
export function encadreRecommandations(liste, { h }) {
  if (!liste?.length) return null;
  return h('section', { className: 'carte encadre-prof', 'aria-labelledby': 'titre-encadre-prof' },
    h('h2', { id: 'titre-encadre-prof' }, TITRE_RECOMMANDATIONS),
    h('ul', { className: 'recommandations' }, liste.map((r) => {
      const { texte, lien } = TEXTES_ACTION[r.action] ?? TEXTES_ACTION.continuer;
      return h('li', {}, h('a', { className: `recommandation${r.faite ? ' faite' : ''}`, href: lien(r.lecon) },
        h('strong', {}, r.libelle, !r.faite && r.nouveau && h('span', { className: 'recommandation-nouveau' }, 'Nouveau')),
        r.raison && h('span', { className: 'doux' }, r.raison),
        r.faite ? h('span', { className: 'recommandation-fait' }, '✓ Fait') : h('span', { className: 'encart-action' }, texte)));
    }),
    toutEstFait(liste) && h('p', { className: 'doux tout-fait' }, TEXTE_TOUT_FAIT)));
}
