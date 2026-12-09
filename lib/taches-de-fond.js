// Tâches de fond (Types de tâche hors Séance, lib/tache.js) : ce que chacune répétait à la main autour de lancerAgent.
// `lancer` est le lanceur de claude (lancerAgent en production, un faux en mémoire dans les tests) ; `journal` reçoit
// les erreurs. Les files, relances et essais restent propres à chaque tâche.
export function creerTachesDeFond({ lancer, journal = console.error }) {
  // Un tour de l'agent : son Coût va à `coutVers`, réussi ou raté (un tour raté a pu coûter, `erreur.cout`).
  async function tour({ coutVers, ...options }) {
    let reponse;
    try {
      reponse = await lancer(options);
    } catch (e) {
      if (e.cout) await coutVers(e.cout).catch((ec) => journal(`Coût d'un tour ${options.tache} : ${ec.message}`));
      throw e;
    }
    await coutVers(reponse.cout);
    return reponse;
  }

  // Une seule tâche à la fois par Type de tâche et par Élève. `travail` tourne en arrière-plan : l'appelant ne l'attend
  // pas ; son erreur va au journal sous `libelle`. `valeur` (facultative) se lit pendant qu'elle travaille (les
  // Propositions précédentes, les semaines à préparer…). `fin` est appelée une fois l'Élève libéré. Faux si une
  // tâche du même Type travaille déjà pour cet Élève.
  const enCours = new Map(); // `${type}/${slug}` → valeur
  const cle = (type, slug) => `${type}/${slug}`;
  function demarrer(type, slug, travail, { libelle = `${type} de ${slug}`, valeur, fin } = {}) {
    const k = cle(type, slug);
    if (enCours.has(k)) return false;
    enCours.set(k, valeur);
    (async () => travail())()
      .catch((e) => journal(`${libelle} : ${e.message}`))
      .finally(() => {
        enCours.delete(k);
        fin?.();
      });
    return true;
  }
  const travaille = (type, slug) => enCours.has(cle(type, slug));
  const valeur = (type, slug) => enCours.get(cle(type, slug));

  return { tour, demarrer, travaille, valeur };
}
