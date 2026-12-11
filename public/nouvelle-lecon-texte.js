// Textes de l'écran Nouvelle leçon (spec #115), sans DOM : partagés par l'appli et testés à part.
// Ce module décide de ce que l'écran dit ; l'écran ne fait que le dessiner. Chaque texte attendu est une chaîne
// non vide, jamais `false` ni `null`, pour que rien ne s'affiche comme « false ».

// État de la section d'idées quand la lecture des Propositions a échoué ; les autres états viennent de
// GET …/propositions : « prêtes », « en préparation », « indisponibles ».
export const ECHEC_LECTURE = 'échec de lecture';

const QUOI_FAIRE = "Tu peux choisir ton propre sujet, ou demander d'autres idées.";

// Section « 🎲 Des idées pour toi », d'après l'état des Propositions et le nombre de cartes affichées.
// Renvoie { texte?, autresIdees } : `texte` (absent quand les cartes suffisent) se dit sous les cartes ;
// `autresIdees` dit si « D'autres idées » est proposé, c'est-à-dire si aucune préparation n'est en cours.
export function sectionIdees({ etat, nombreCartes }) {
  if (etat === 'en préparation') {
    return { texte: nombreCartes > 0 ? 'Nouvelles idées en préparation…' : 'On prépare tes idées…', autresIdees: false };
  }
  if (etat === ECHEC_LECTURE) return { texte: `Tes idées n'ont pas pu s'afficher, ce n'est pas de ta faute. ${QUOI_FAIRE}`, autresIdees: true };
  if (nombreCartes === 0) return { texte: `Pas d'idée pour l'instant. ${QUOI_FAIRE}`, autresIdees: true };
  return { autresIdees: true };
}

// Cartouche d'une carte de Proposition, d'après son type. Une suite « prolonge » une ligne du réseau de l'Élève :
// pas « Pour aller plus loin », qui désigne déjà le Dépassement d'une Page de leçon.
export function cartoucheProposition(type) {
  return type === 'suite' ? 'Prolonge ta ligne' : 'Nouveau sujet';
}

// Nombre de colonnes de la grille des Propositions quand la place en tient au plus `maximum` : le plus grand nombre
// qui ne laisse aucune carte seule sur la dernière rangée (5 cartes en 3 + 2 plutôt qu'en 4 + 1), et une seule
// colonne quand aucun ne convient.
export function colonnesPropositions(nombre, maximum) {
  for (let colonnes = Math.min(nombre, maximum); colonnes > 1; colonnes--) {
    if (nombre % colonnes !== 1) return colonnes;
  }
  return 1;
}

// Confirmation des photos ou PDF choisis pour « Réviser une leçon de classe », d'après leurs noms dans l'ordre choisi.
export function confirmationFichiers(noms) {
  return `${noms.length} ${noms.length > 1 ? 'pages' : 'page'} : ${noms.join(', ')}`;
}

// Messages de validation des deux voies, dits par l'appli à côté du formulaire, à la place de la bulle du navigateur.
export const FICHIERS_MANQUANTS = 'Choisis au moins une photo ou un PDF de ta leçon';

// Message pour le sujet tapé (espaces autour ignorés, comme le serveur), ou `null` s'il convient.
export function messageSujet(texte, sujetMax) {
  const sujet = texte.trim();
  if (!sujet) return 'Dis-moi ce que tu veux apprendre';
  if (sujet.length > sujetMax) return `Ton sujet est trop long (${sujetMax} caractères au plus)`;
  return null;
}

// Carte d'attente, pendant que le prof prépare la Leçon après le Cadrage. `sujet` : sujet tapé ou titre de la
// Proposition, s'il est connu ; `mode` : 'libre' ou 'revision' (le sujet ne se connaît qu'après la lecture du document).
// Renvoie { titre, duree, ensuite } ; la suite annoncée est le Pré-test, dans les deux modes.
export function carteAttente({ sujet, mode }) {
  const nom = sujet?.trim();
  const titre = mode === 'revision' ? 'Ton prof lit ta leçon de classe et la prépare…'
    : nom ? `Ton prof prépare « ${nom} »…` : 'Ton prof prépare ta leçon…';
  return { titre, duree: 'Ça peut prendre quelques minutes.', ensuite: 'Ensuite : quelques questions pour deviner ce que tu sais déjà.' };
}

// Carte d'erreur, à la place de la carte d'attente quand la préparation échoue : le message du serveur, en mots simples,
// ou un message qui dit quoi faire quand il n'en donne pas. Renvoie { titre, message }.
export function carteErreur({ message }) {
  return { titre: "Ta leçon n'a pas pu se préparer", message: message?.trim() || "Ce n'est pas de ta faute. Tu peux réessayer, ou choisir autre chose." };
}

// Question du Cadrage telle que l'écran la pose (#118). `question` et `avecSujet` sont servies par la configuration
// (lib/cadrage.js) : la question seule, et sa tournure qui nomme le sujet (`{sujet}`). Avec un `sujet` connu (sujet tapé
// ou titre d'une Proposition), la question le nomme. En révision d'une leçon de classe, le sujet n'est pas encore
// connu : la question reste celle du serveur. Les réponses et les valeurs ne changent pas.
export function questionCadrage({ question, avecSujet, sujet }) {
  const nom = sujet?.trim();
  return nom && avecSujet ? avecSujet.replaceAll('{sujet}', () => nom) : question;
}

// Carte d'un Bilan proposé (#245), pour une Matière à soutenir : quelques questions sans document, pour voir d'où
// l'Élève part. Le texte ne parle ni de note ni de difficulté : c'est un point de départ.
export const texteBilan = (categorie) => ({
  titre: `Bilan de ${categorie}`,
  cartouche: 'Bilan',
  accroche: 'Quelques questions pour trouver ton point de départ. Pas de note.',
});

// Titre de l'attente d'un tour du prof selon l'étape du tour (#330) : à l'étape `relit`, le prof corrige son quiz.
export const TITRE_RELECTURE = 'Ton prof relit sa copie…';
export const titreAttente = (etape, titre) => (etape === 'relit' ? TITRE_RELECTURE : titre);

// Document source ajouté à une Leçon existante (#343), depuis le menu de la carte.
export const PHOTO_LECON = { menu: '📷 Ajouter la photo de ma leçon' };
