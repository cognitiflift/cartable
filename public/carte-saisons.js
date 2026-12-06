// Les Saisons d'une carte de ligne à l'écran (spec #302, ticket #306), sans DOM : ce que chaque Saison ajoute à la carte,
// la feuille gravée de la Saison 3, les particules de repli de la Saison 2 et les textes. Le serveur dit ce qui est gagné
// (`saison`, `saisonVue`, `saisonADecouvrir` sur la carte de ligne, voir lib/saisons.js) ; l'Élève ne voit jamais de date
// ni de décompte de jours.
//   Saison 1 : l'Acquisition (la carte telle quelle). Saison 2 : l'ajout de la Version active, sous le héros (ou, sans ajout,
//   des particules de lumière qui montent du bas). Saison 3 : une feuille holographique gravée par l'appli, qui suit le tracé de
//   la ligne. Saison 4 : un liseré doré qui court sur le cadre et un astre au-dessus du héros. Le cadre garde la couleur
//   de la Catégorie.

export const SAISON_MAX = 4;
const borne = (n) => Math.max(1, Math.min(SAISON_MAX, Number.isInteger(n) ? n : 1));

// Saison que la carte montre : celle dont l'Élève a vu la cérémonie (`saisonVue`), sauf si l'appelant en donne une (la
// cérémonie d'une Saison, la Vue parent).
export const saisonMontree = (c, jusqua) => borne(jusqua ?? c.saisonVue ?? 1);

// Ce que la carte montre pour la Saison `saison` : les ajouts, du plus ancien au plus récent, chacun avec la Saison qui l'a
// apporté (la cérémonie ne fait pousser que le dernier).
export function ajoutsDeSaison(c, saison) {
  const s = borne(saison);
  return [
    s >= 2 && { saison: 2, type: c.ajout ? 'ajout' : 'particules' },
    s >= 3 && { saison: 3, type: 'grave' },
    s >= 4 && { saison: 4, type: 'lisere' },
    s >= 4 && { saison: 4, type: 'astre' },
  ].filter(Boolean);
}

// Une suite pseudo-aléatoire stable (la même carte donne les mêmes particules à chaque dessin).
const graine = (texte) => {
  let h = 2166136261;
  for (const ch of String(texte)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
};

// Les particules de lumière de la Saison 2 sans ajout : [{ gauche, bas, delai, taille, opacite }], en pourcentages et secondes.
export function particulesDeLumiere(cle, n = 14) {
  const alea = graine(cle);
  return Array.from({ length: n }, () => ({
    gauche: Math.round(alea() * 96 + 2), bas: Math.round(alea() * 40), delai: -Math.round(alea() * 70) / 10,
    taille: Math.round((.18 + alea() * .2) * 100) / 100, opacite: Math.round((.35 + alea() * .5) * 100) / 100,
  }));
}

// Les stations du tracé de la feuille gravée : une par Objectif, du bas à gauche vers le haut à droite, en zigzag doux
// (viewBox 0 0 200 280). Une station au moins, huit au plus (la pastille ne grossit plus au-delà).
export function stationsGravees(objectifs) {
  const n = Math.max(1, Math.min(8, objectifs ?? 1));
  if (n === 1) return [[100, 140]];
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [Math.round(30 + 142 * t + (i % 2 ? 12 : -6)), Math.round(238 - 194 * t + (i % 2 ? -8 : 6))];
  });
}

// Le motif de la feuille gravée, en SVG : la ligne de la Leçon avec ses stations (tracé épais, pastilles) sur des motifs de
// fond (alvéoles, arcs). Il sert de masque à la feuille holographique : seule sa forme compte, sa couleur n'est jamais lue.
export function motifGrave(objectifs) {
  const pts = stationsGravees(objectifs);
  let s = '<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 200 280\' preserveAspectRatio=\'none\'>';
  for (let y = 0; y < 300; y += 17) {
    for (let x = (y / 17) % 2 ? 0 : 10; x < 210; x += 20) {
      const sommets = [0, 1, 2, 3, 4, 5].map((k) => `${(x + 6 * Math.cos(k * Math.PI / 3)).toFixed(1)},${(y + 6 * Math.sin(k * Math.PI / 3)).toFixed(1)}`).join(' ');
      s += `<polygon points='${sommets}' fill='none' stroke='currentColor' stroke-width='.6' opacity='.55'/>`;
    }
  }
  for (let r = 20; r < 220; r += 22) s += `<circle cx='100' cy='300' r='${r}' fill='none' stroke='currentColor' stroke-width='.8' opacity='.5'/>`;
  if (pts.length > 1) s += `<polyline points='${pts.map((p) => p.join(',')).join(' ')}' fill='none' stroke='currentColor' stroke-width='7' stroke-linejoin='round' stroke-linecap='round'/>`;
  pts.forEach(([x, y], i) => { s += `<circle cx='${x}' cy='${y}' r='${i === pts.length - 1 ? 9 : 6}' fill='currentColor'/>`; });
  return `${s}</svg>`;
}

// Le même motif, prêt pour `mask-image`.
export const urlMotifGrave = (objectifs) => `url("data:image/svg+xml,${encodeURIComponent(motifGrave(objectifs))}")`;

// L'astre de la Saison 4 : une étoile à huit branches, au-dessus du héros (viewBox 0 0 40 40).
export const ASTRE = '<svg viewBox=\'0 0 40 40\' xmlns=\'http://www.w3.org/2000/svg\' aria-hidden=\'true\'><path class=\'astre-rayons\' d=\'M20 1 L23.5 16.5 L39 20 L23.5 23.5 L20 39 L16.5 23.5 L1 20 L16.5 16.5 Z\'/><circle class=\'astre-coeur\' cx=\'20\' cy=\'20\' r=\'5.5\'/></svg>';

// Textes : la carte dit son nombre de Saisons, jamais une date ni un nombre de jours.
export const TEXTES_SAISONS = {
  nouveau: 'Nouveau',
  libelle: (saison) => (saison > 1 ? `Saison ${saison} sur ${SAISON_MAX}.` : ''),
  aDecouvrir: 'Une nouvelle Saison t’attend : touche la carte pour la découvrir.',
  carteGagnee: (titre) => `La carte « ${titre} » a gagné une Saison. Touche pour la découvrir.`,
  dialogue: (titre, saison) => `Saison ${saison} de la carte : ${titre}`,
};
