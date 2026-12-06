// Le coup d'envoi d'une carte de ligne (spec #302, ticket #305), sans DOM : la partition de la cérémonie. Un point parcourt
// les stations, une toutes les 0,4 s ; chacune s'allume avec son intitulé et sa note ; le terminus clôt le parcours.
import { objectifsDeCarte } from './carte-ligne-texte.js';

export const PAS_STATION = 400; // ms entre deux stations
export const SECOUSSE = 450; // ms de tremblement de la carte au terminus, avant l'éclair
export const ECLAIR = 550; // ms d'un seul éclair adouci
export const MONTEE_CALQUES = 1900; // ms de retournement et de montée des calques, avant le nom

// Les étapes d'une carte de ligne : { stations: [{ intitule, debut }], terminus: { debut } } (debut en ms depuis le geste).
// L'intitulé est celui de la Version active (déjà coupé par le serveur), sinon le nom de l'Objectif.
export function etapesCoupDEnvoi(ligne) {
  const objectifs = objectifsDeCarte(ligne.objectifs);
  const stations = objectifs.map((o, i) => ({ intitule: ligne.intitules?.[i] || o.texte, debut: i * PAS_STATION }));
  return { stations, terminus: { debut: stations.length * PAS_STATION } };
}
