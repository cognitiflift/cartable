// La carte de ligne à l'écran (spec #182, ticket #185), sans DOM : textes et stations, partagés par
// l'appli et testés à part.
//
// Une carte de ligne est celle que renvoie GET …/badges dans `cartesLigne` :
// { lecon, titre, categorie, objectifs, jourAcquisition, etat, calques: [3 à 5 SVG], ajout, intitules, style, idee, retourne, … }.
// `calques` : de trois à cinq chaînes SVG (viewBox 0 0 200 280), du fond vers le héros, déjà filtrées par le serveur (une scène
// générique aussi). Une carte d'un fichier ancien porte encore { l1, l2, heros } : elle se lit comme trois calques.

export { cleCategorieCarte } from './categories-carte.js';

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Les Objectifs d'une carte, pour `ligneLecon` : une station par Objectif, tous Retenus (la Leçon est Acquise). La
// carte ne garde que leur nombre ; une carte sans compte garde une station, pour que la ligne existe.
export function objectifsDeCarte(nombre) {
  return Array.from({ length: Math.max(1, nombre ?? 0) }, (_, i) => ({ texte: `Objectif ${i + 1}`, atteint: true, retenu: true }));
}

// `dire(jour)` met le jour en mots (« le 11 novembre 2026 »).
// `saison` : la Saison que la carte montre (Saisons de carte, #306) ; jamais de date ni de décompte de jours pour l'Élève.
export function libelleCarteLigne(c, dire, saison = c.saisonVue ?? 1) {
  const saisons = saison > 1 ? ` Saison ${saison} sur 4.` : '';
  const aDecouvrir = c.saisonADecouvrir ? ' Nouveau : une Saison à découvrir.' : '';
  return `Carte de la ligne « ${c.titre} », ${c.categorie} : Leçon acquise ${dire(c.jourAcquisition)}, ${pluriel(c.objectifs, 'Objectif')} Retenu${c.objectifs > 1 ? 's' : ''}.${saisons}${aDecouvrir}`;
}

// Le dos : ce que la carte salue, sans chiffre ni pourcentage.
export const dosCarteLigne = (c, dire) => ({
  cartouche: c.categorie, nom: c.titre,
  salue: 'Tous les Objectifs sont Retenus : la ligne est allée jusqu\'au terminus.',
  date: `Acquise ${dire(c.jourAcquisition)}.`,
});

// Les calques viennent toujours du serveur (carte prête ou scène générique composée par lib/carte-generique.js) : une carte
// sans calques est un défaut, qui échoue visiblement plutôt que de s'afficher dessinée autrement. Rend toujours un tableau, du fond
// vers le héros (le dernier).
export function calquesDeCarte(c) {
  const { calques } = c;
  const liste = Array.isArray(calques) ? calques : calques?.l1 && calques?.l2 && calques?.heros ? [calques.l1, calques.l2, calques.heros] : null;
  if (liste && liste.length >= 3 && liste.length <= 5 && liste.every((s) => typeof s === 'string' && s)) return liste;
  throw new Error(`Carte « ${c.titre} » sans calques : le serveur doit les fournir`);
}

// La profondeur de l'ajout d'une Saison 2 (#306) : juste devant le calque de fond le plus proche, sans agrandissement.
export function profondeurDeLAjout(nombreDeCalques) {
  return { k: profondeursDuFond(nombreDeCalques).at(-1).k + 1, e: 1 };
}

// Le diorama : la profondeur de chaque calque du fond (tous sauf le héros, le dernier) est fixe selon sa place, du plus
// lointain (qui glisse le plus, en sens inverse du héros, et déborde le plus) au plus proche. `k` : glissement en px par unité
// d'inclinaison (-1 à 1) ; `e` : agrandissement qui garde le bord couvert pendant le glissement.
export function profondeursDuFond(nombreDeCalques) {
  if (!Number.isInteger(nombreDeCalques) || nombreDeCalques < 3 || nombreDeCalques > 5) throw new Error(`Une carte compte de 3 à 5 calques, pas ${nombreDeCalques}`);
  const fond = nombreDeCalques - 1;
  return Array.from({ length: fond }, (_, i) => ({ k: -16 + (12 * i) / (fond - 1), e: Math.round((1.14 - (0.1 * i) / (fond - 1)) * 100) / 100 }));
}
