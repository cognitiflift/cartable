// Programme de l'Élève (#280, lib/programme.js) : ses matières qui ont une liste d'attendus (Matières à soutenir
// d'abord, chacune avec son résumé), puis, pour une matière, tous ses attendus par thème dans l'ordre du référentiel.
// Chaque attendu est une rangée pleine largeur : sa station (dessinée par `station`, sans nouveau dessin), son texte
// entier, son état en mots. Ni note, ni pourcentage, ni comparaison.
// `outils` : { h, api, montrer, styleLigne, station, insecables, retourAccueil, ouvrirAttendu } de public/app.js (pas
// d'import circulaire).

import { LIBELLES_ETAT_ATTENDU, TEXTES_PROGRAMME, texteResume } from './programme-texte.js';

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
        h('ul', { className: 'programme-matieres' }, matieres.map((m) => h('li', {},
          h('a', { className: 'programme-matiere', href: lienProgramme(m.categorie), style: styleLigne(m.categorie) },
            h('strong', {}, m.categorie),
            m.soutenir && h('span', { className: 'cartouche-type' }, TEXTES_PROGRAMME.soutenir),
            h('span', { className: 'doux programme-resume' }, texteResume(m.resume))))))]
      : h('p', { className: 'doux' }, TEXTES_PROGRAMME.vide));
  scrollTo(0, 0); // l'écran s'ouvre en haut, pas à la hauteur où était l'accueil
}

// Une rangée d'attendu, un bouton : toucher l'attendu ouvre sa Leçon d'attendu, ou la crée (#281).
function rangeeAttendu(a, { h, station, insecables, toucher }) {
  return h('button', { type: 'button', className: 'programme-attendu', onclick: () => toucher(a) },
    station(a.objectif ?? {}, { ariaHidden: 'true' }),
    h('span', { className: 'programme-attendu-texte' }, insecables(a.texte), h('small', {}, LIBELLES_ETAT_ATTENDU[a.etat])));
}

// Toucher un attendu (#281) : sa Leçon d'attendu s'ouvre directement ; sans elle, `ouvrirAttendu` (public/app.js) pose
// « Tu en sais déjà… » puis la crée. Pendant ce temps, aucune autre rangée ne répond : jamais deux Leçons d'un toucher.
const toucherAttendu = (ouvrirAttendu) => async (a) => {
  if (a.lecon) { location.hash = `#/lecon/${a.lecon}`; return; }
  const rangees = [...document.querySelectorAll('button.programme-attendu')];
  rangees.forEach((b) => (b.disabled = true));
  try {
    await ouvrirAttendu(a);
  } finally {
    rangees.forEach((b) => (b.disabled = false));
  }
};

// Sections « Vu en classe » (#283) et « Choisi pour toi » (#284) : rendues seulement si elles ont des attendus.
const sectionAttendus = (titre, attendus, outils) => attendus?.length > 0 && outils.h('section', { className: 'programme-theme' },
  outils.h('h3', {}, titre), outils.h('ul', { className: 'programme-attendus' }, attendus.map((a) => outils.h('li', {}, rangeeAttendu(a, outils)))));

async function vueMatiere(profil, categorie, avecOuvrir) {
  const toucher = toucherAttendu(avecOuvrir.ouvrirAttendu);
  const outils = { ...avecOuvrir, toucher: (a) => toucher({ ...a, categorie }) }; // la carte d'attente prend sa couleur
  const { h, api, montrer, styleLigne } = outils;
  const p = await api(`eleves/${profil.slug}/programme/${encodeURIComponent(categorie)}`);
  montrer(
    h('a', { className: 'retour-accueil', href: lienProgramme() }, TEXTES_PROGRAMME.retourMatieres),
    h('div', { className: 'programme', style: styleLigne(p.categorie) },
      h('h2', {}, p.categorie),
      h('p', { className: 'doux programme-resume' }, texteResume(p.resume)),
      sectionAttendus(TEXTES_PROGRAMME.vuEnClasse, p.vuEnClasse, outils),
      sectionAttendus(TEXTES_PROGRAMME.choisis, p.choisis, outils),
      p.themes.map((t) => sectionAttendus(t.theme, t.attendus, outils))));
  scrollTo(0, 0);
}
