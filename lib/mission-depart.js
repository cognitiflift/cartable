// Mission d'une Leçon scolaire au premier tour (#311) : l'agent ne la demande pas à l'Élève, la consigne la lui impose,
// selon l'origine de la Leçon. Il ne choisit que les Objectifs, à l'intérieur de ce cadre (jamais au-delà, #309).
// Une seule source pour les cinq origines : les consignes et les tests lisent les mêmes formules.

export const missionRevision = (controle = null) => `réviser ce document${controle ? ` pour ton contrôle du ${controle}` : ''}`;
export const missionInterro = (mots, niveau, controle = null) => `préparer ton interro sur ${mots}, comme on le voit en classe de ${niveau}${controle ? `, pour ton contrôle du ${controle}` : ''}`;
export const missionPoint = (notion, niveau) => `maîtriser ${notion} comme attendu en classe de ${niveau}`;
export const missionAttendu = (texte) => `savoir ${texte}`;
export const MISSION_BILAN = 'combler les attendus ratés';
export const missionEpreuve = (epreuve) => `être prêt pour ${epreuve}`;

// La ligne de consigne : la mission à écrire dans MISSION.md, mot pour mot, et la limite posée aux Objectifs.
export const consigneMission = (mission) => `Mission à écrire dans MISSION.md : « ${mission} ». Ne la demande pas à l'élève et ne l'élargis pas : tu ne choisis que les Objectifs, à l'intérieur de ce cadre.`;

// Leçon scolaire : la suite annoncée en tête de page reste dans la mission. Ajoutée à chaque consigne qui peut faire
// écrire « ensuite » dans lesson.json (premier tour de chaque origine, puis chaque tour de page).
export const REGLE_SUITE_SCOLAIRE = "Leçon scolaire : la suite que tu annonces en tête de page (« ensuite » de lesson.json) désigne un Objectif pas encore atteint ; quand tout est atteint, n'annonce plus de suite.";
