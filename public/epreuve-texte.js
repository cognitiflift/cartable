// Textes des Épreuves externes (#248), pour l'accueil de l'Élève et la Vue parent. Module pur, testé sans navigateur.
// La règle de réussite n'est dite qu'au parent (décision sans fondement écrit, docs/cadres-scientifiques.md).

const jourEnClair = (jour, options) => new Date(`${jour}T12:00`).toLocaleDateString('fr-BE', options);
const quand = (jours) => (jours === 0 ? "aujourd'hui" : jours === 1 ? 'demain' : `dans ${jours} jours`);

// « du lundi 21 au vendredi 25 juin 2027 »
export const periodeEpreuve = (jours) => (jours.length === 1
  ? `le ${jourEnClair(jours[0], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`
  : `du ${jourEnClair(jours[0], { weekday: 'long', day: 'numeric' })} au ${jourEnClair(jours.at(-1), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`);

// Accueil : une ligne au-dessus des Bilans de l'épreuve.
export const annonceEpreuve = (e) => `🎓 ${e.nom} ${periodeEpreuve(e.jours)}, ${quand(e.joursAvant)}. Un Bilan par matière pour savoir où tu en es ; ensuite, tes Révisions du jour s'en occupent.`;

// Carte de Bilan d'une discipline sur l'accueil.
export const texteBilanEpreuve = (e, d) => ({
  titre: `Bilan ${e.nom} : ${d.nom}`,
  cartouche: e.nom,
  accroche: 'Quelques questions pour voir ce que tu sais déjà. Ce n’est pas noté.',
});

// Vue parent.
export const introEpreuveParent = (e) => `${e.titre} : ${periodeEpreuve(e.jours)} (${quand(e.joursAvant)}), en matinée.`;
export const resultatsEpreuve = (e) => (e.resultats ? `Résultats remis aux écoles le ${jourEnClair(e.resultats, { day: 'numeric', month: 'long' })}.` : '');
export const ligneDiscipline = (d, mots) => {
  const date = jourEnClair(d.date, { weekday: 'short', day: 'numeric', month: 'short' });
  if (!d.lecon) return `${d.nom} (contrôle ${date}) : Bilan proposé sur son accueil, pas encore commencé.`;
  const maitrise = d.maitrise ? `${mots[d.maitrise.palier]?.mot ?? d.maitrise.palier} (${d.maitrise.pourcentage} %)` : 'pas encore évaluée';
  return `${d.nom} (contrôle ${date}) : Maîtrise ${maitrise}, ${d.questionsDues} question${d.questionsDues > 1 ? 's' : ''} à revoir aujourd’hui.`;
};
export const NOTE_JOURS_EPREUVE = 'Le jour de chaque matière n’est pas encore publié : tout est préparé pour le premier jour.';
export const NOTE_ANCIENNES_EPREUVES = 'Les épreuves des années précédentes (publiées par la FWB) peuvent servir de Documents source : ajoute-les comme une Leçon de révision.';
export const RETIRER_EPREUVE = 'Retirer cette épreuve';
export const REMETTRE_EPREUVE = 'Remettre cette épreuve';
export const EPREUVE_RETIREE = 'Retirée : elle n’apparaît plus sur son accueil.';
export const AUCUNE_EPREUVE = 'Aucune épreuve externe à venir pour son niveau.';
