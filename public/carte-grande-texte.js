// La carte ouverte en grand (spec #302, ticket #304), sans DOM : les textes du dialogue.
export const TEXTES_CARTE_GRANDE = {
  retourner: 'Retourner',
  fermer: 'Fermer',
  dialogue: (nom) => `Carte en grand : ${nom}`,
  gyroscope: 'Incliner avec le gyroscope', // seulement sur un appareil qui demande la permission, en HTTPS
};
