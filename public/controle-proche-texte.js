// Textes du bandeau « contrôle proche » de l'accueil (#261). `c` : un contrôle de controlesProches (lib/revisions.js),
// { titre, joursAvant (0 à JOURS_CONTROLE_PROCHE), questionsDues }. Une phrase courte, sans pourcentage ; sans Question due, la félicitation.
// Fenêtre du contrôle proche, en jours avant la date (aujourd'hui compris) : bandeau de l'accueil (lib/revisions.js),
// indicateur des Révisions avant un contrôle (lib/indicateurs.js) et son libellé. 3 jours : hypothèse à mesurer.
export const JOURS_CONTROLE_PROCHE = 3;

export const quandControle = (jours) => (jours === 0 ? "aujourd'hui" : jours === 1 ? 'demain' : `dans ${jours} jours`);

export function texteControleProche({ titre, joursAvant, questionsDues }) {
  const titreLigne = `Contrôle de ${titre} ${quandControle(joursAvant)}`;
  if (!questionsDues) return { titre: titreLigne, detail: 'Tout est revu : tu es prêt. Bravo !', pret: true };
  return { titre: `${titreLigne} : ${questionsDues} question${questionsDues > 1 ? 's' : ''} à revoir`, action: 'Réviser maintenant →', pret: false };
}
