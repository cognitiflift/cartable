// Textes du chemin vers Acquis et de « Rejouer les questions », sans DOM : partagés par l'appli et testés à part.
// L'Élève lit la règle en mots à lui (stations qui se remplissent, des jours différents), puis ce qu'il peut faire
// maintenant. Jamais de décompte d'Objectifs (DESIGN.md : la ligne suffit) ; le nombre de Questions prêtes dit la taille
// du travail. On ne parle pas de « révisions » : l'accueil dit déjà si la Révision du jour a des Questions dues.
// Espaces insécables ( ) avant : ? ! et dans les guillemets, pour qu'un retour à la ligne n'en isole aucun.

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const VERS_ACQUIS = {
  // Nom accessible du terminus pas encore allumé, qui ouvre l'explication.
  terminus: 'Comment allumer Acquis ?',
  titre: 'Pour allumer Acquis',
  // La règle encadre une station pleine dessinée par l'appli : « Une station se remplit [●] quand… ».
  regle: {
    avant: 'Une station se remplit',
    apres: 'quand tu réussis ses questions des jours différents, avec du temps entre les deux. Quand toutes les stations sont pleines, Acquis s’allume.',
  },
  etapes: {
    quiz: 'D’abord, continue la leçon : réussis le quiz de chaque page pour atteindre toutes les stations.',
    rejouer: (pretes) => `Tu peux déjà rejouer ${pluriel(pretes, 'question')} de cette leçon pour te rapprocher d’Acquis.`,
    demain: 'Pour aujourd’hui, c’est fait. Reviens demain : tes questions seront prêtes.',
    bientot: 'Pour l’instant, rien à rejouer. Tes questions reviendront d’elles-mêmes dans quelques jours.',
  },
};

export const REJOUER = {
  menu: 'Rejouer les questions',
  bouton: '🧠 Rejouer les questions', // le nombre de Questions est dit juste au-dessus, une fois
  // Pourquoi l'entrée du menu attend, selon l'étape.
  attente: { quiz: 'D’abord, réussis le quiz', demain: 'Rien à rejouer avant demain', bientot: 'Rien à rejouer pour l’instant' },
  titre: (titre) => `🧠 Rejouer : ${titre}`,
  compteur: (i, n) => `Question ${i} sur ${n}`,
  // La série vient d'allumer Acquis : la carte de ligne gagnée attend sur l'accueil (Mes badges, Carte de ligne).
  acquise: '🎉 Acquis\u00a0! Ta carte de ligne t’attend sur l’accueil.',
  fin: '🎉 Tu as rejoué tout ce qui pouvait avancer aujourd’hui. Reviens demain pour la suite !',
};
