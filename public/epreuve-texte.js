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
  titre: `Bilan ${e.nom}\u00a0: ${d.nom}`,
  cartouche: e.nom,
  accroche: 'Pour voir ce que tu sais déjà. Pas de note.',
});

// Vue parent.
export const introEpreuveParent = (e) => `${e.titre} : ${periodeEpreuve(e.jours)} (${quand(e.joursAvant)}), en matinée.`;
export const resultatsEpreuve = (e) => (e.resultats ? `Résultats remis aux écoles le ${jourEnClair(e.resultats, { day: 'numeric', month: 'long' })}.` : '');
// Le nom officiel de la discipline, suivi de la Catégorie de l'appli quand elles diffèrent (« Formation historique et
// géographique (Histoire) ») : le parent retrouve la même matière dans les cases, les alertes et l'épreuve.
export const nomDiscipline = (d) => (d.nom === d.categorie ? d.nom : `${d.nom} (${d.categorie})`);
const dateCourte = (jour) => jourEnClair(jour, { weekday: 'short', day: 'numeric', month: 'short' });
// Date de contrôle partagée par toutes les disciplines, dite une fois ; null si elles diffèrent.
export const dateCommune = (e) => (e.disciplines.length > 1 && e.disciplines.every((d) => d.date === e.disciplines[0].date)
  ? `Contrôle de chaque matière : ${dateCourte(e.disciplines[0].date)}.` : null);
// Lignes de préparation : les disciplines sans Bilan commencé, groupées en une ligne ; une ligne (avec sa Leçon) pour
// chacune des autres. La date n'est répétée que si elle n'est pas commune. { texte, d } où d porte la Leçon.
export const lignesDisciplines = (e, mots) => {
  const commune = dateCommune(e);
  const quandD = (d) => (commune ? '' : ` (contrôle ${dateCourte(d.date)})`);
  const sans = e.disciplines.filter((d) => !d.lecon);
  const lignes = [];
  if (sans.length) {
    const noms = sans.map((d) => `${nomDiscipline(d)}${quandD(d)}`).join(', ');
    lignes.push({ texte: `${noms} : Bilan proposé sur son accueil, pas encore commencé.`, d: null });
  }
  for (const d of e.disciplines.filter((x) => x.lecon)) {
    const maitrise = d.maitrise ? `${mots[d.maitrise.palier]?.mot ?? d.maitrise.palier} (${d.maitrise.pourcentage} %)` : 'pas encore évaluée';
    lignes.push({ texte: `${nomDiscipline(d)}${quandD(d)} : Maîtrise ${maitrise}, ${d.questionsDues} question${d.questionsDues > 1 ? 's' : ''} à revoir aujourd’hui.`, d });
  }
  return lignes;
};
// Encart de l'accueil de l'Élève : l'épreuve et ses Bilans à faire, sans pression (ni compte à rebours en gros).
export const encartEpreuve = (e, aFaire) => ({
  titre: `🎓 ${e.nom} ${quand(e.joursAvant)}`,
  detail: aFaire ? 'Un Bilan par matière t’attend dans «\u00a0Apprendre quelque chose de nouveau\u00a0».' : 'Tes Révisions du jour s’en occupent.',
});
export const NOTE_JOURS_EPREUVE = 'Le jour de chaque matière n’est pas encore publié : tout est préparé pour le premier jour.';
export const NOTE_ANCIENNES_EPREUVES = 'Les épreuves des années précédentes (publiées par la FWB) peuvent servir de Documents source : ajoute-les comme une Leçon de révision.';
export const RETIRER_EPREUVE = 'Retirer cette épreuve';
export const REMETTRE_EPREUVE = 'Remettre cette épreuve';
export const EPREUVE_RETIREE = 'Retirée : elle n’apparaît plus sur son accueil.';
export const AUCUNE_EPREUVE = 'Aucune épreuve externe à venir pour son niveau.';
