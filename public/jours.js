// Noms des jours de la semaine, du lundi au dimanche, sans DOM : partagés par l'appli (calendrier de Mes badges) et les
// textes du Programme (« vu le lundi 23/11 »).

export const JOURS_ENTIERS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

// Le nom du jour AAAA-MM-JJ, lu à midi local, à l'abri des changements d'heure.
export const nomDuJour = (jour) => JOURS_ENTIERS[(new Date(`${jour}T12:00:00`).getDay() + 6) % 7];
