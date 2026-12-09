// Attribution des récompenses : ce que l'Élève gagne après un score, un Retour de quiz, une réponse en révision ou une
// Révision du jour terminée (Étoile de l'Objectif du jour, Étoile des 5 bonnes réponses, niveaux 5 et 10 franchis,
// Badges, Cartes de ligne, Saisons de carte). Les règles pures sont dans lib/badges.js, lib/cartes.js, lib/saisons.js,
// lib/recompenses.js et lib/rythme.js ; ce module tient l'ordre de leurs étapes et les écritures qu'elles déclenchent.
// L'état d'une Leçon (action du Retour, Défi, Leçon terminée, Étoiles et Fusées de la Leçon) n'en fait pas partie.
//
// `creerAttribution({ store, composerCartes })` : `composerCartes(slug)` est appelé quand une carte attend d'être
// composée (en arrière-plan : la réponse ne l'attend pas).
import { HttpError } from './http-error.js';
import { calculerBadges, fusionnerBadges, niveauxFranchis } from './badges.js';
import { fusionnerCartes, prochaineAComposer } from './cartes.js';
import { fusionnerSaisons } from './saisons.js';
import { totauxRecompenses, etoileObjectifARecevoir, totalCinqBonnesARecevoir } from './recompenses.js';
import { activiteParJour, objectifDuJour, reponsesDeRevision } from './rythme.js';
import { joursDeRevisionTerminee, etoileDuJour } from './revision-du-jour.js';
import { regleObjectif } from './temps-actif.js';
import { phraseBadges } from './retour.js';
import { jourLocal, jourDe } from './jour.js';

const nonVide = (cle, liste) => (liste.length ? { [cle]: liste } : {});

export function creerAttribution({ store, composerCartes = () => {} }) {
  // Un événement daté de l'Élève, enregistré sans jamais faire échouer la requête qui l'a produit.
  const noterEvenement = (slug, evenement) =>
    store.enregistrerEvenement(slug, evenement).catch((e) => console.error(`Événement de ${slug} : ${e.message}`));

  // Règle de l'Objectif du jour du Profil (#243) : en activité, ou en minutes de temps actif.
  const objectifDe = async (slug) => regleObjectif(await store.lireEleve(slug));

  // Badges (#95) : recalculés depuis tout l'historique de l'Élève à `maintenant`, puis fusionnés avec son fichier de
  // Badges, sans jamais en retirer. `nouveaux` : Paliers gagnés par ce recalcul (aucun au premier calcul, qui attribue
  // d'office l'historique) ; `nouvellesLignes` : Leçons dont la carte de ligne vient d'être enregistrée (#197).
  async function recalculerBadges(slug, maintenant) {
    const [lecons, evenements, cartesAvant, objectif] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), store.lireCartes(slug), objectifDe(slug)]);
    const calcul = calculerBadges({ lecons, evenements, maintenant, cartes: cartesAvant, objectif }); // cartes : pour 🚉 Terminus (#220)
    const { fichier, nouveaux } = await store.modifierBadges(slug, (avant) => {
      const fusion = fusionnerBadges(avant, calcul, maintenant);
      return [fusion.fichier, fusion];
    });
    // Cartes de ligne (#183) : au même endroit, une Leçon devenue Acquise enregistre sa carte « à composer ».
    let nouvellesLignes = [];
    let nouvellesSaisons = [];
    const cartes = await store.modifierCartes(slug, (avant) => {
      const fusion = fusionnerCartes(avant, { lecons, badges: fichier, maintenant });
      nouvellesLignes = fusion.nouvelles;
      // Saisons de carte (#306) : au même endroit, une Leçon qui tient dans le temps fait grandir sa carte.
      const saisons = fusionnerSaisons(fusion.fichier, { lecons, maintenant });
      nouvellesSaisons = saisons.nouvelles;
      return [saisons.fichier, saisons.fichier];
    });
    if (prochaineAComposer(cartes)) composerCartes(slug);
    return { nouveaux, nouvellesLignes, nouvellesSaisons, fichier, calcul, cartes, totaux: totauxRecompenses({ lecons, evenements, maintenant }), lecons, evenements, objectif };
  }

  // Si l'Objectif du jour est atteint et que son Étoile n'est pas encore notée aujourd'hui, note l'événement
  // `objectif-atteint` (une Étoile par jour) et renvoie true. Avant le recalcul des Badges, pour que l'Étoile compte dans
  // ⭐ Collection d'Étoiles.
  async function noterObjectifDuJour(slug, maintenant) {
    const [lecons, evenements, objectif] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), objectifDe(slug)]);
    if (!etoileObjectifARecevoir(evenements, maintenant)) return false;
    if (!objectifDuJour(activiteParJour(lecons, { evenements, objectif }), maintenant, objectif).atteint) return false;
    await noterEvenement(slug, { type: 'objectif-atteint', date: new Date(maintenant).toISOString() });
    return true;
  }

  // Les nouveaux Paliers, nommés pour leur annonce (lib/retour.js), et les cartes de ligne et Saisons gagnées.
  async function annoncerBadges(slug, maintenant) {
    const { nouveaux, nouvellesLignes, nouvellesSaisons, calcul } = await recalculerBadges(slug, maintenant);
    return {
      nouveauxBadges: nouveaux.map(({ id, palier, jour }) => ({ id, nom: calcul.find((b) => b.id === id).nom, palier, jour })),
      nouvellesCartesLigne: nouvellesLignes,
      nouvellesSaisons,
    };
  }

  // Livraison des cartes (#183) : le premier calcul écarte les Leçons déjà Acquises, il doit donc précéder le score qui
  // peut en faire une ; sans effet une fois la livraison fixée. Les Badges ne sont ni écrits ni annoncés ici.
  async function fixerLivraison(slug, maintenant) {
    if ((await store.lireCartes(slug))?.livraison) return;
    const [lecons, evenements, avantBadges, objectif] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), store.lireBadges(slug), objectifDe(slug)]);
    const { fichier: badges } = fusionnerBadges(avantBadges, calculerBadges({ lecons, evenements, maintenant, objectif }), maintenant);
    await store.modifierCartes(slug, (avant) => [avant?.livraison ? avant : fusionnerCartes(avant, { lecons, badges, maintenant }).fichier, null]);
  }

  // Niveaux 5 et 10 (#220) : une Leçon libre qui franchit l'un d'eux note un événement `niveau-atteint`, une seule fois
  // par Leçon et par niveau (les Objectifs ne sont pas datés : sans cet événement, rien ne dirait quand).
  async function noterNiveauxFranchis(slug, lecon, niveauAvant, maintenant) {
    if (lecon.mode !== 'libre') return;
    const franchis = niveauxFranchis(niveauAvant, lecon.niveauLecon, await store.lireEvenements(slug), lecon.id);
    for (const niveau of franchis) await noterEvenement(slug, { type: 'niveau-atteint', date: new Date(maintenant).toISOString(), lecon: lecon.id, niveau });
  }

  return {
    // Score d'un quiz : la livraison des cartes est fixée avant (une Acquisition de ce quiz donne sa carte), les niveaux
    // franchis sont notés après. Renvoie la Leçon lue après le score.
    async enregistrerScore(slug, id, corps, maintenant) {
      await fixerLivraison(slug, maintenant);
      const niveauAvant = (await store.lireLecon(slug, id, { maintenant })).niveauLecon;
      const lecon = await store.enregistrerScore(slug, id, corps, { maintenant });
      await noterNiveauxFranchis(slug, lecon, niveauAvant, maintenant);
      return lecon;
    },

    // Retour de quiz (fin d'une Page de leçon) : ce que le Retour annonce, champs vides omis :
    // { nouveauxBadges?, nouvellesCartesLigne?, nouvellesSaisons?, objectifDuJour? }.
    async apresQuiz(slug, maintenant) {
      const objectifAtteint = await noterObjectifDuJour(slug, maintenant); // annoncé dans ce Retour seulement (#243)
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(slug, maintenant);
      return { ...nonVide('nouveauxBadges', nouveauxBadges), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons), ...(objectifAtteint && { objectifDuJour: true }) };
    },

    // Réponse en révision (Révision du jour ou de Leçon) : une Étoile toutes les 5 bonnes réponses (`cinq-bonnes`), et
    // l'Étoile de l'Objectif du jour s'il vient d'être atteint. null sans nouveauté, sinon
    // { etoileBonnes?, objectifDuJour?, paliers?, annonce?, nouvellesCartesLigne?, nouvellesSaisons? }.
    async apresReponseDeRevision(slug, juste, maintenant) {
      let etoileBonnes = false;
      if (juste === true) {
        const [lecons, evenements] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug)]);
        const total = totalCinqBonnesARecevoir(lecons, evenements);
        if (total !== null) {
          await noterEvenement(slug, { type: 'cinq-bonnes', date: new Date(maintenant).toISOString(), total });
          etoileBonnes = true;
        }
      }
      const objectifAtteint = await noterObjectifDuJour(slug, maintenant);
      if (!etoileBonnes && !objectifAtteint) return null;
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(slug, maintenant);
      const paliers = nouveauxBadges.map(({ id, palier, jour }) => ({ id, palier, jour }));
      const annonce = phraseBadges(nouveauxBadges);
      return { ...(etoileBonnes && { etoileBonnes }), ...(objectifAtteint && { objectifDuJour: true }), ...nonVide('paliers', paliers), ...(annonce && { annonce }), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons) };
    },

    // Révision du jour menée jusqu'au bout (#94) : il faut au moins une réponse de Révision du jour dans la journée (400
    // sinon). Enregistre l'événement daté ; `nbQuestions` : nombre de Questions de la série servie, que seul l'écran
    // connaît (« Série pleine », #221). Renvoie { recompenses: { etoile, paliers, objectifDuJour?, annonce?,
    // nouvellesCartesLigne?, nouvellesSaisons? }, etoilesRevisionDuJour }.
    async revisionTerminee(slug, nbQuestions, maintenant) {
      const [lecons, evenements] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug)]);
      const aujourdhui = jourLocal(maintenant);
      if (!lecons.some((l) => reponsesDeRevision(l).some((r) => jourDe(r.date) === aujourdhui))) throw new HttpError(400, "Aucune Révision du jour répondue aujourd'hui");
      const etoile = etoileDuJour(evenements, maintenant);
      const evenement = { type: 'revision-terminee', date: new Date(maintenant).toISOString(), ...(Number.isInteger(nbQuestions) && nbQuestions > 0 && { questions: nbQuestions }) };
      await store.enregistrerEvenement(slug, evenement);
      const objectifAtteint = await noterObjectifDuJour(slug, maintenant); // son Étoile s'ajoute à celle de la Révision (#243)
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(slug, maintenant);
      const paliers = nouveauxBadges.map(({ id, palier, jour }) => ({ id, palier, jour }));
      const annonce = phraseBadges(nouveauxBadges); // même phrase que le Retour de quiz (#98)
      return {
        recompenses: { etoile, paliers, ...(objectifAtteint && { objectifDuJour: true }), ...(annonce && { annonce }), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons) },
        etoilesRevisionDuJour: joursDeRevisionTerminee(lecons, [...evenements, evenement], maintenant).length,
      };
    },

    // Mes badges : Badges, cartes et Saisons recalculés et fusionnés à `maintenant`, sans annonce.
    // Renvoie { fichier, calcul, cartes, totaux, lecons, evenements, objectif }.
    async etat(slug, maintenant) {
      const { fichier, calcul, cartes, totaux, lecons, evenements, objectif } = await recalculerBadges(slug, maintenant);
      return { fichier, calcul, cartes, totaux, lecons, evenements, objectif };
    },
  };
}
