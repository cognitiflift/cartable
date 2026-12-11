// Interro décrite (#346, spec #338 §4) : la première photo recale les Objectifs provisoires. Le prof répond dans
// `recalage.json` : { garder: [numéros], retirer: [numéros], ajouter: [textes] }. L'appli valide et applique ; le prof
// n'écrit jamais l'état d'un Objectif. Module pur.
// Un Objectif retiré garde son numéro : l'appli le marque (`objectifsRetires` de etat.json) au lieu de décaler les
// suivants, car les numéros sont écrits dans les scores, la Banque et les quiz des pages.
import { AJOUTS_MAX } from './veille.js';

const TEXTE_MAX = 200;
const entiers = (v) => Array.isArray(v) && v.every(Number.isInteger);
const norme = (t) => t.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// `objectifs` : ceux que la Leçon expose (numero, texte, atteint, aConfirmer), retirés exclus. `brut` : la réponse du prof.
// Renvoie null (réponse mal formée : rien ne change) ou { retirer, ajouter, refuses: [{ numero, raison }] }.
// `garder` est informatif : ne pas retirer suffit à garder. Retrait refusé : Objectif atteint ou à confirmer (réussi au
// Pré-test) ; numéro inconnu, doublon : ignorés ; on ne vide jamais la liste sans rien ajouter.
export function decisionDeRecalage(objectifs = [], brut) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const { garder, retirer = [], ajouter = [] } = brut;
  if (!entiers(retirer) || (garder !== undefined && !entiers(garder)) || !Array.isArray(ajouter) || !ajouter.every((t) => typeof t === 'string')) return null;
  const refuses = [];
  const aRetirer = [];
  for (const numero of new Set(retirer)) {
    const o = objectifs.find((x) => x.numero === numero);
    if (!o) continue;
    if (o.atteint || o.aConfirmer) refuses.push({ numero, raison: o.atteint ? 'atteint' : 'à confirmer' });
    else aRetirer.push(numero);
  }
  const connus = new Set(objectifs.map((o) => norme(o.texte)));
  const aAjouter = [];
  for (const t of ajouter.map((x) => x.trim().slice(0, TEXTE_MAX))) {
    if (!t || connus.has(norme(t)) || aAjouter.length >= AJOUTS_MAX) continue;
    connus.add(norme(t));
    aAjouter.push(t);
  }
  const resteraient = objectifs.length - aRetirer.length + aAjouter.length;
  return { retirer: resteraient > 0 ? aRetirer.sort((a, b) => a - b) : [], ajouter: aAjouter, refuses };
}
