// L'écran « Préparer une interro » (#344, spec #338 §3), sans DOM : les jours proposés et les mots de l'écran.
import { nomDuJour } from './jours.js';

export const NOMBRE_DE_JOURS = 14;

// Phrase fixe de l'appli (pas du prof) sous l'en-tête d'une Interro décrite sans photo (#345).
export const PHRASE_INTERRO_DECRITE = "Je prépare ta leçon d'après ce que tu m'as dit. Ajoute la photo quand tu l'as, pour coller à ta classe.";

// « Je ne sais pas encore » : pas de date de contrôle.
export const SANS_DATE = 'Je ne sais pas encore';

export const TEXTES_INTERRO = {
  bouton: '📝 Préparer une interro',
  titre: 'Préparer une interro',
  matiere: 'Quelle matière ?',
  jour: 'Pour quand ?',
  photo: 'La photo de ta leçon',
  photoAide: 'Photos ou PDF de ta leçon (plusieurs pages possibles)',
  mots: 'Pas de photo ? Dis en quelques mots ce que tu dois savoir',
  motsExemple: 'Par exemple : les fractions et les angles',
  manqueMatiere: 'Choisis une matière',
  manqueJour: 'Dis-moi pour quand, ou touche « Je ne sais pas encore »',
  manquePhotoOuMots: 'Ajoute la photo de ta leçon, ou dis en quelques mots ce que tu dois savoir',
  continuer: 'Continuer',
  rattachement: 'On la range où ?',
  rattachementAide: 'Si tu as déjà une leçon pour ça, on y ajoute ta photo. Sinon on en ouvre une nouvelle.',
  groupes: {
    meilleure: 'Ça ressemble à',
    recentes: 'Tes leçons récentes',
    notions: 'Vu au Point ces dernières semaines',
  },
  autreChose: "C'est autre chose",
  echec: "Ça n'a pas marché. Ce n'est pas de ta faute : réessaie dans un instant.",
};

const jourPlus = (jour, n) => {
  const d = new Date(`${jour}T12:00:00`); // à midi local, à l'abri des changements d'heure
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
};

// Les 14 jours à venir depuis `aujourdhui` (AAAA-MM-JJ) : « demain », puis « lundi 21 ».
export function joursProposes(aujourdhui) {
  return Array.from({ length: NOMBRE_DE_JOURS }, (_, i) => {
    const jour = jourPlus(aujourdhui, i + 1);
    return { jour, libelle: i === 0 ? 'demain' : `${nomDuJour(jour)} ${Number(jour.slice(8))}` };
  });
}
