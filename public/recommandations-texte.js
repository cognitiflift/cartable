// L'encadré « Ton prof te recommande » de l'accueil (#339, ADR 0008) : les recommandations calculées par le serveur
// (lib/recommandations.js, route `recommandations`), une ligne chacune. `liste` : [{ cible, lecon, action, libelle, raison, photo?, nouveau, faite }],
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

// Interro décrite (#345) : « tu connais la date ? » se répond en un geste (une liste de jours), et une Leçon de révision sans
// Document source propose, sous sa ligne, d'ajouter la photo : lien secondaire, hors des 3 recommandations.
export const TEXTES_INTERRO_DECRITE = { date: 'Pour quand ?', choisir: 'Choisis le jour', sansDate: 'Je ne sais pas encore', photo: '📷 Ajoute la photo de ta leçon' };

// `jours` : [{ jour, libelle }] (joursProposes) ; `poserDate(idLecon, jour)` et `ajouterPhoto(idLecon)` : les gestes de l'écran.
// Caché quand il n'y a rien : mieux vaut aucune recommandation que du remplissage.
export function encadreRecommandations(liste, { h, ouvrir = () => {}, jours = [], poserDate = () => {}, ajouterPhoto = () => {} }) {
  if (!liste?.length) return null;
  return h('section', { className: 'carte encadre-prof', 'aria-labelledby': 'titre-encadre-prof' },
    h('h2', { id: 'titre-encadre-prof' }, TITRE_RECOMMANDATIONS),
    h('ul', { className: 'recommandations' }, liste.map((r) => {
      const { texte, lien } = TEXTES_ACTION[r.action] ?? TEXTES_ACTION.continuer;
      const classe = `recommandation${r.faite ? ' faite' : ''}`;
      const contenu = [h('strong', {}, r.libelle, !r.faite && r.nouveau && h('span', { className: 'recommandation-nouveau' }, 'Nouveau')),
        r.raison && h('span', { className: 'doux' }, r.raison),
        r.faite ? h('span', { className: 'recommandation-fait' }, '✓ Fait') : h('span', { className: 'encart-action' }, texte)];
      const ligne = r.action === 'date' && !r.faite
        ? h('div', { className: 'recommandation' },
          h('strong', {}, r.libelle, r.nouveau && h('span', { className: 'recommandation-nouveau' }, 'Nouveau')),
          h('select', { className: 'recommandation-date', ariaLabel: TEXTES_INTERRO_DECRITE.date, onchange: (ev) => { if (ev.target.value) poserDate(r.lecon, ev.target.value); } },
            h('option', { value: '' }, TEXTES_INTERRO_DECRITE.choisir), ...jours.map((j) => h('option', { value: j.jour }, j.libelle))))
        : lien ? h('a', { className: classe, href: lien(r.lecon) }, ...contenu) : h('button', { type: 'button', className: classe, onclick: () => ouvrir(r) }, ...contenu);
      return h('li', {}, ligne, r.photo && !r.faite && h('button', { type: 'button', className: 'secondaire recommandation-photo', onclick: () => ajouterPhoto(r.lecon) }, TEXTES_INTERRO_DECRITE.photo));
    }),
    toutEstFait(liste) && h('p', { className: 'doux tout-fait' }, TEXTE_TOUT_FAIT)));
}
