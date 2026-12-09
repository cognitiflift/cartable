// Étape du tour de Leçon que l'Élève attend (#330) : 'ecrit' puis 'relit', absente sans tour. Chaque tour a son jeton :
// si deux tours du même Élève se chevauchent, le premier fini ne change ni n'efface l'étape de l'autre.
export function creerEtapesDuTour() {
  const parEleve = new Map(); // slug → { jeton, etape }
  return {
    commencer(slug) {
      const jeton = Symbol('tour');
      parEleve.set(slug, { jeton, etape: 'ecrit' });
      const siMien = (fn) => { if (parEleve.get(slug)?.jeton === jeton) fn(parEleve.get(slug)); };
      return {
        relit: () => siMien((e) => { e.etape = 'relit'; }),
        fin: () => siMien(() => parEleve.delete(slug)),
      };
    },
    de: (slug) => parEleve.get(slug)?.etape ?? null,
  };
}
