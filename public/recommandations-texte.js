// L'encadré « Ton prof te recommande » de l'accueil (#339, ADR 0008) : les recommandations calculées par le serveur
// (lib/recommandations.js, route `recommandations`), une ligne chacune. `liste` : [{ cible, lecon, action, libelle, raison, nouveau, faite }],
// figée pour la journée (#341) : « Nouveau » jusqu'au lendemain pour une entrée apparue en cours de journée, ✓ pour une
// recommandation faite. Ni note, ni pourcentage, ni reproche ; la raison n'est là que quand l'Élève peut la lire.
export const TITRE_RECOMMANDATIONS = 'Ton prof te recommande';
export const TEXTE_TOUT_FAIT = 'Tout ce que je t’ai conseillé est fait ✓';
export const toutEstFait = (liste) => liste?.length > 0 && liste.every((r) => r.faite);

// Une action sur une Leçon est un lien ; celle qui ouvre une Leçon (Bilan, attendu, notion : #340) est un bouton, que l'accueil
// traite (`ouvrir(recommandation)` : création de la Leçon puis ouverture).
export const TEXTES_ACTION = {
  continuer: { texte: 'Continuer →', lien: (id) => `#/lecon/${id}` },
  reviser: { texte: 'Réviser →', lien: (id) => `#/revisions/${id}` },
  bilan: { texte: 'Commencer →' },
  'bilan-epreuve': { texte: 'Commencer →' },
  attendu: { texte: 'Commencer →' },
  notion: { texte: 'Commencer →' },
};

// Caché quand il n'y a rien : mieux vaut aucune recommandation que du remplissage.
export function encadreRecommandations(liste, { h, ouvrir = () => {} }) {
  if (!liste?.length) return null;
  return h('section', { className: 'carte encadre-prof', 'aria-labelledby': 'titre-encadre-prof' },
    h('h2', { id: 'titre-encadre-prof' }, TITRE_RECOMMANDATIONS),
    h('ul', { className: 'recommandations' }, liste.map((r) => {
      const { texte, lien } = TEXTES_ACTION[r.action] ?? TEXTES_ACTION.continuer;
      const ligne = [h('strong', {}, r.libelle, !r.faite && r.nouveau && h('span', { className: 'recommandation-nouveau' }, 'Nouveau')),
        r.raison && h('span', { className: 'doux' }, r.raison),
        r.faite ? h('span', { className: 'recommandation-fait' }, '✓ Fait') : h('span', { className: 'encart-action' }, texte)];
      const classe = `recommandation${r.faite ? ' faite' : ''}`;
      return h('li', {}, lien ? h('a', { className: classe, href: lien(r.lecon) }, ...ligne) : h('button', { type: 'button', className: classe, onclick: () => ouvrir(r) }, ...ligne));
    }),
    toutEstFait(liste) && h('p', { className: 'doux tout-fait' }, TEXTE_TOUT_FAIT)));
}
