// Textes du bandeau « contrôle proche » de l'accueil (#261). `c` : un contrôle de controlesProches (lib/revisions.js),
// { titre, joursAvant (0 à 3), questionsDues }. Une phrase courte, sans pourcentage ; sans Question due, la félicitation.
export const quandControle = (jours) => (jours === 0 ? "aujourd'hui" : jours === 1 ? 'demain' : `dans ${jours} jours`);

export function texteControleProche({ titre, joursAvant, questionsDues }) {
  const titreLigne = `Contrôle de ${titre} ${quandControle(joursAvant)}`;
  if (!questionsDues) return { titre: titreLigne, detail: 'Tout est revu : tu es prêt. Bravo !', pret: true };
  return { titre: `${titreLigne} : ${questionsDues} question${questionsDues > 1 ? 's' : ''} à revoir`, action: 'Réviser maintenant →', pret: false };
}
