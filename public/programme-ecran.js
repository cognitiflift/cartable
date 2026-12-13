// Programme de l'Élève (#280, lib/programme.js) : ses matières qui ont une liste d'attendus (Matières à soutenir
// d'abord, chacune avec son résumé), puis, pour une matière, tous ses attendus par thème dans l'ordre du référentiel.
// Chaque attendu est une rangée pleine largeur : sa station (dessinée par `station`, sans nouveau dessin), son texte
// entier, son état en mots. Ni note, ni pourcentage, ni comparaison.
// `outils` : { h, api, montrer, styleLigne, station, insecables, retourAccueil, ouvrirAttendu, ouvrirPoint } de public/app.js (pas
// d'import circulaire).

import { nomDuJour } from './jours.js';
import { LIBELLES_ETAT_ATTENDU, TEXTES_PROGRAMME, libelleEpingle, libelleProposition, libellePoint, libelleThemePoint, texteBilanParent, texteResume, texteVuLe } from './programme-texte.js';

export const lienProgramme = (categorie) => `#/programme${categorie ? `/${encodeURIComponent(categorie)}` : ''}`;

export async function ecranProgramme(profil, categorie, outils) {
  return categorie ? vueMatiere(profil, categorie, outils) : vueMatieres(profil, outils);
}

async function vueMatieres(profil, { h, api, montrer, styleLigne, retourAccueil }) {
  const { matieres = [] } = await api(`eleves/${profil.slug}/programme`);
  montrer(
    retourAccueil(),
    h('h2', {}, TEXTES_PROGRAMME.titre),
    matieres.length
      ? [h('p', { className: 'doux' }, TEXTES_PROGRAMME.intro),
        h('ul', { className: 'programme-matieres' }, matieres.map((matiere) => h('li', {},
          h('a', { className: 'programme-matiere', href: lienProgramme(matiere.categorie), style: styleLigne(matiere.categorie) },
            h('strong', {}, matiere.categorie),
            matiere.soutenir && h('span', { className: 'cartouche-type' }, TEXTES_PROGRAMME.soutenir),
            h('span', { className: 'doux programme-resume' }, texteResume(matiere.resume))))))]
      : h('p', { className: 'doux' }, TEXTES_PROGRAMME.vide));
  scrollTo(0, 0); // l'écran s'ouvre en haut, pas à la hauteur où était l'accueil
}

// Une rangée d'attendu, pour l'Élève comme pour la Vue parent : sa station, son texte entier, son état en mots, puis
// `suite` (le jour où il a été vu, les boutons du parent). Avec `surToucher`, toute la rangée est un bouton.
function rangeeAttendu(attendu, { h, station, insecables }, { surToucher, suite } = {}) {
  const contenu = [station(attendu.objectif ?? {}, { ariaHidden: 'true' }),
    h('span', { className: 'programme-attendu-texte' }, insecables(attendu.texte), h('small', {}, LIBELLES_ETAT_ATTENDU[attendu.etat]), suite)];
  return surToucher
    ? h('button', { type: 'button', className: 'programme-attendu', onclick: surToucher }, contenu)
    : h('div', { className: 'programme-attendu' }, contenu);
}

// Une rangée de l'Élève : toucher l'attendu ouvre sa Leçon d'attendu, ou la crée (#281). Sous « Vu en classe » (#283),
// l'attendu dit aussi le jour où il a été vu.
const rangeeEleve = (attendu, outils) => rangeeAttendu(attendu, outils, {
  surToucher: () => outils.toucher(attendu),
  suite: attendu.jour && outils.h('small', { className: 'programme-vu-le' }, texteVuLe(attendu.jour)),
});

// Toucher un attendu (#281) : sa Leçon d'attendu s'ouvre directement ; sans elle, `ouvrirAttendu` (public/app.js) pose
// « Tu en sais déjà… » puis la crée. Pendant ce temps, aucune autre rangée ne répond : jamais deux Leçons d'un toucher.
const toucherAttendu = (ouvrirAttendu) => async (attendu) => {
  if (attendu.lecon) { location.hash = `#/lecon/${attendu.lecon}`; return; }
  const rangees = [...document.querySelectorAll('button.programme-attendu')];
  rangees.forEach((b) => (b.disabled = true));
  try {
    await ouvrirAttendu(attendu);
  } finally {
    rangees.forEach((b) => (b.disabled = false));
  }
};

// Sections « Vu en classe » (#283) et « Choisi pour toi » (#284) : rendues seulement si elles ont des attendus.
// `bouton` (#353) : « Faire le point » d'un thème, à côté de son titre ; ni « Vu en classe » ni « Choisi pour toi » n'en ont.
const sectionAttendus = (titre, attendus, outils, classe = '', bouton = null) => attendus?.length > 0 && outils.h('section', { className: `programme-theme ${classe}`.trim() },
  bouton ? outils.h('div', { className: 'programme-theme-entete' }, outils.h('h3', {}, titre), bouton) : outils.h('h3', {}, titre), outils.h('ul', { className: 'programme-attendus' }, attendus.map((attendu) => outils.h('li', {}, rangeeEleve(attendu, outils)))));

// Bouton « Faire le point » (#352) sous le résumé de la matière, ou (#353) à côté du titre d'un thème : 'faire', 'continuer' (ouvre le point en cours) ou
// 'refaire' (une nouvelle Leçon, l'ancienne reste) ; aucun le jour même du quiz. Désactivé pendant l'appel.
const boutonPoint = ({ point, categorie, theme = null }, { h, ouvrirPoint }) => {
  const libelle = libellePoint(point?.etat);
  if (!libelle) return null;
  const bouton = h('button', { type: 'button', className: 'secondaire programme-point', ...(theme && { ariaLabel: libelleThemePoint(point.etat, theme) }), onclick: async () => {
    if (point.etat === 'continuer' && point.lecon) { location.hash = `#/lecon/${point.lecon}`; return; }
    bouton.disabled = true;
    try {
      await ouvrirPoint(categorie, theme);
    } finally {
      bouton.disabled = false;
    }
  } }, libelle);
  return bouton;
};

async function vueMatiere(profil, categorie, outilsApp) {
  const toucher = toucherAttendu(outilsApp.ouvrirAttendu);
  const outils = { ...outilsApp, toucher: (attendu) => toucher({ ...attendu, categorie }) }; // la carte d'attente prend sa couleur
  const { h, api, montrer, styleLigne } = outils;
  const p = await api(`eleves/${profil.slug}/programme/${encodeURIComponent(categorie)}`);
  montrer(
    h('a', { className: 'retour-accueil', href: lienProgramme() }, TEXTES_PROGRAMME.retourMatieres),
    h('div', { className: 'programme', style: styleLigne(p.categorie) },
      h('h2', {}, p.categorie),
      h('p', { className: 'doux programme-resume' }, texteResume(p.resume)),
      boutonPoint(p, outils),
      sectionAttendus(TEXTES_PROGRAMME.vuEnClasse, p.vuEnClasse, outils, 'programme-vu'),
      sectionAttendus(TEXTES_PROGRAMME.choisis, p.choisis, outils, 'programme-choisis'),
      p.themes.map((t) => sectionAttendus(t.theme, t.attendus, outils, '', boutonPoint({ point: t.point, categorie, theme: t.theme }, outils)))));
  scrollTo(0, 0);
}

// Rubrique Programme de la Vue parent (#284) : par matière un dépliant (nom et même résumé que l'Élève), dedans ses
// attendus par thème, chacun avec sa station, son état en mots et un bouton pour l'épingler sous « Choisi pour toi »
// (trois au plus par matière ; le refus du serveur s'affiche en `erreur`). Après une bascule, seule la matière est
// redessinée, ouverte : l'état ouvert des dépliants de matière est gardé ici, pas par la Vue parent.
export function programmeParent(contexte, outils) {
  const { h, api, styleLigne } = outils;
  const zone = h('div', { className: 'programme-parent' }, h('p', { className: 'doux' }, '…'));
  const ouvertes = new Set();

  // Le bouton d'épingle d'un attendu et son message d'erreur ; `remplacer` redessine la matière après la bascule.
  const actionsEpingle = (attendu, matiere, remplacer) => {
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    const bouton = h('button', { className: 'secondaire', type: 'button', ariaLabel: libelleEpingle(attendu), ariaPressed: String(attendu.epingle), onclick: async () => {
      bouton.disabled = true;
      try {
        const maj = await api(`eleves/${contexte.slug}/parent/epingles`, { method: 'PUT', body: { categorie: matiere.categorie, id: attendu.id, epingle: !attendu.epingle } });
        remplacer({ ...maj, soutenir: matiere.soutenir, bilans: matiere.bilans, proposition: matiere.proposition });
      } catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, attendu.epingle ? TEXTES_PROGRAMME.retirerEpingle : TEXTES_PROGRAMME.epingler);
    return h('span', { className: 'actions-parent' }, bouton, erreur);
  };

  // Proposer un Bilan de la matière (`theme` absent) ou d'un thème (#354), ou retirer la proposition de cette portée : une seule
  // par matière, la nouvelle remplace l'ancienne. Le serveur répond par la matière à jour, qui remplace son dépliant.
  const actionsProposition = (matiere, remplacer, theme) => {
    const propose = matiere.proposition?.perimetre === (theme ? 'theme' : 'matiere') && (!theme || matiere.proposition.theme === theme);
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    const bouton = h('button', { className: 'secondaire', type: 'button', ariaLabel: libelleProposition(propose, theme ?? matiere.categorie), onclick: async () => {
      bouton.disabled = true;
      try {
        const maj = await api(`eleves/${contexte.slug}/parent/bilans-proposes`, { method: 'PUT', body: { categorie: matiere.categorie, perimetre: theme ? 'theme' : 'matiere', ...(theme && { theme }), propose: !propose } });
        remplacer({ ...maj, soutenir: matiere.soutenir, bilans: matiere.bilans });
      } catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, propose ? TEXTES_PROGRAMME.retirerProposition : theme ? TEXTES_PROGRAMME.proposerBilan : TEXTES_PROGRAMME.proposerBilanMatiere);
    return h('span', { className: 'actions-parent' }, bouton, erreur);
  };

  // Les Bilans de la matière (#355), du plus récent au plus ancien : date, périmètre, résultat en mots. Rien sans Bilan.
  const bilansDeMatiere = (bilans = []) => bilans.length > 0 && h('section', { className: 'programme-bilans' }, h('h5', {}, TEXTES_PROGRAMME.titreBilans),
    h('ul', {}, bilans.map((b) => {
      const { portee, resultat } = texteBilanParent(b);
      return h('li', {}, b.date && h('span', { className: 'doux' }, `${nomDuJour(b.date)} ${b.date.slice(8, 10)}/${b.date.slice(5, 7)}`), h('strong', {}, portee), h('span', { className: b.fait ? '' : 'doux' }, resultat));
    })));

  const depliantMatiere = (matiere) => {
    const remplacer = (maj) => details.replaceWith(depliantMatiere(maj));
    const details = h('details', { className: 'programme-parent-matiere', style: styleLigne(matiere.categorie), open: ouvertes.has(matiere.categorie),
      ontoggle: (e) => { if (!e.target.isConnected) return; if (e.target.open) ouvertes.add(matiere.categorie); else ouvertes.delete(matiere.categorie); } },
    h('summary', {}, h('strong', {}, matiere.categorie), matiere.soutenir && h('span', { className: 'cartouche-type' }, TEXTES_PROGRAMME.soutenir),
      h('span', { className: 'doux programme-resume' }, texteResume(matiere.resume))),
    h('div', { className: 'programme-proposition' }, actionsProposition(matiere, remplacer)),
    bilansDeMatiere(matiere.bilans),
    matiere.themes.map((t) => h('section', { className: 'programme-theme' }, h('h5', {}, t.theme), actionsProposition(matiere, remplacer, t.theme),
      h('ul', { className: 'programme-attendus' }, t.attendus.map((attendu) =>
        // Un attendu Retenu perd son épingle et ne s'épingle plus (le serveur le refuse) : pas de bouton.
        h('li', {}, rangeeAttendu(attendu, outils, { suite: attendu.etat !== 'retenu' && actionsEpingle(attendu, matiere, remplacer) })))))));
    return details;
  };

  api(`eleves/${contexte.slug}/parent/programme`).then(({ matieres = [] }) => zone.replaceChildren(...(matieres.length
    ? [h('p', { className: 'doux' }, TEXTES_PROGRAMME.introParent), ...matieres.map(depliantMatiere)]
    : [h('p', { className: 'doux' }, TEXTES_PROGRAMME.videParent)])))
    .catch((e) => zone.replaceChildren(h('p', { className: 'erreur', role: 'alert' }, e.message)));
  return zone;
}
