// L'inclinaison d'une carte, sans DOM (spec #302, ticket #304). `--px` et `--py` valent de -1 à 1 ; le CSS les convertit en
// degrés (jusqu'à environ 20°). Ce module ne sait que calculer : l'écoute du pointeur, du gyroscope et la boucle
// d'animation vivent dans `animerCarte` (public/app.js).

export const DUREE_RESPIRATION = 6000; // la respiration au repos s'arrête d'elle-même (WCAG 2.2.2), et repart après un geste

const borner = (v) => Math.max(-1, Math.min(1, v));

// Au repos, la carte en grand respire : un va-et-vient lent, d'un peu plus de la moitié de l'inclinaison.
export const respiration = (ms) => ({ x: Math.sin(ms / 1600) * .55, y: Math.cos(ms / 2100) * .35 });

// L'inclinaison de l'appareil (gamma : gauche-droite, beta : avant-arrière, tenu à 40° pour lire) vers celle de la carte.
// Un appareil sans capteur envoie des valeurs vides : null, on ignore.
export function inclinaisonGyro({ gamma, beta }) {
  if (gamma == null || beta == null) return null;
  return { x: borner(gamma / 22), y: borner((beta - 40) / 22) };
}

// Un pas de lissage vers la cible (k : part de l'écart parcourue à chaque image).
export const versLaCible = (courant, cible, k) => ({ x: courant.x + (cible.x - courant.x) * k, y: courant.y + (cible.y - courant.y) * k });

// Ce que la page peut faire du gyroscope : 'aucun' (hors HTTPS ou sans capteur : rien à afficher, l'inclinaison reste au
// doigt), 'ecoute' (on écoute l'orientation, sans permission) ou 'permission' (iOS : à demander au premier geste).
export function gyroscope({ securise, capteur, permission }) {
  if (!securise || !capteur) return 'aucun';
  return permission ? 'permission' : 'ecoute';
}
