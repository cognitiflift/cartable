// Temps actif vu de l'écran (#243) : sur une Page de leçon, un quiz ou une Révision du jour, chaque geste de l'Élève
// (toucher, touche, défilement, réponse) note son instant. Les instants partent au serveur par paquets, qui en tire le
// temps actif par jour local en ignorant les pauses de plus de 2 minutes (lib/temps-actif.js). Le dernier geste d'un
// paquet ouvre le suivant : rien n'est compté deux fois. Un onglet caché envoie son paquet ; un onglet laissé ouvert
// sans geste n'envoie rien. `envoyer(instants)` reçoit le paquet ; `maintenant()` donne l'heure (ms).

export const ENVOI_MS = 60_000;
const EVENEMENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

export function suiviTempsActif({ envoyer, maintenant = () => Date.now() }) {
  let instants = [];
  const geste = () => instants.push(maintenant());
  const vider = () => {
    if (instants.length < 2) return;
    const paquet = instants;
    instants = [paquet.at(-1)];
    envoyer(paquet);
  };
  const cibles = new Set();
  const ecouter = (cible) => {
    if (!cible || cibles.has(cible)) return;
    cibles.add(cible);
    for (const e of EVENEMENTS) cible.addEventListener(e, geste, { passive: true, capture: true });
    cible.addEventListener('scroll', geste, { passive: true, capture: true });
  };
  const siCache = () => { if (document.visibilityState === 'hidden') vider(); };
  ecouter(document);
  document.addEventListener('visibilitychange', siCache);
  const minuterie = setInterval(vider, ENVOI_MS);
  return {
    geste,
    // Page de leçon dans son iframe (même origine) : ses gestes comptent aussi, à chaque chargement.
    suivreCadre(iframe) {
      const brancher = () => { try { ecouter(iframe.contentWindow?.document); } catch { /* autre origine : ignorée */ } };
      iframe.addEventListener('load', brancher);
      brancher();
    },
    arreter() {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', siCache);
      for (const c of cibles) {
        for (const e of [...EVENEMENTS, 'scroll']) c.removeEventListener(e, geste, { capture: true });
      }
      vider();
    },
  };
}
