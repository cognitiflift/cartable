# Les recommandations de l'accueil sont calculées par l'appli, sans tour du prof

L'accueil empilait des encarts indépendants (contrôle proche, Leçons suggérées après une Lacune, Bilans), chacun avec sa règle, et aucun ne disait quoi faire en premier. L'Élève triait seul entre son contrôle, ses Leçons en cours et ses matières en difficulté. Un seul encadré, « Ton prof te recommande », montre maintenant 3 recommandations au plus, choisies et rangées.

Qui les choisit : **l'appli**, pas le prof, dans l'esprit des ADR 0002, 0003 et 0006.

- Les recommandations sortent de règles fixes sur des données déjà enregistrées (Leçons lues, suggestions nées d'une Lacune, Matières à soutenir, date du jour) : cibles, convergence, rangs, marge, sélection (`lib/recommandations.js`, fonctions pures).
- **Aucun tour du prof, aucun token.** L'affichage est instantané, prêt sans attente, et le calcul est refait à chaque affichage de l'accueil (puis figé pour la journée par le volet 2). L'action recommandée ouvre ensuite la Leçon (Continuer) ou sa Révision, qui ont leur propre coût.
- Chaque règle se teste : un test par source, par rang, par règle de sélection et pour la convergence.
- Les seuils (fenêtre de contrôle de 10 jours, marge d'1 jour, 2 Objectifs par séance, rappel visé de 80 % au contrôle, 3 recommandations au plus, et ceux de la Vue parent, de l'Interro décrite et du recalage) vivent avec les seuils de veille (`lib/veille.js`) comme hypothèses à mesurer, sans cadre scientifique.
- **Sans note ni reproche.** Une raison tirée d'une évaluation (Lacune, Bulletin, Matière à soutenir) n'est jamais dite à l'Élève. Le calcul garde toutes les raisons à part (pour la Vue parent) ; la route de l'Élève n'envoie que celles qui viennent de la classe ou de lui (« C'est pour mercredi »).
- Les Questions jamais répondues n'entrent pas dans la prévision de rappel au jour du contrôle : sans journal il n'y a rien à prévoir, et leurs Objectifs pas atteints comptent déjà en séances.

Raison : un tour du prof pour trier des données que l'appli a déjà serait lent, coûteux (quota) et non reproductible, alors que le tri est une affaire de règles : comme les Révisions du jour et « Pour allumer Acquis », il doit être déterministe et testable. Le prof garde l'enseignement.

Options écartées : demander au prof de choisir et de formuler les recommandations (attente, tokens, résultat qui varie d'un affichage à l'autre) ; garder un encart par source, chacun avec sa règle (l'Élève continue de trier seul) ; une note de priorité montrée à l'Élève (contraire à « sans note ni reproche »).

## Second volet : la liste est figée dans la journée (#341)

Recalculée à chaque affichage, la liste bougerait sous les yeux de l'Élève : une recommandation cochée disparaîtrait au profit d'une autre, et la mesure (« a-t-il fait ce qu'on lui a conseillé ? ») n'aurait pas de point fixe. Un **journal du jour** (`recommandations.json`, Espace personnel, écrit un à un comme les autres fichiers) fige donc la liste au premier affichage du jour local de l'Élève.

- **Entrée.** Une nouvelle candidate n'entre en cours de journée que si son rang est strictement meilleur que celui de la plus faible recommandation non faite : elle la remplace et porte « Nouveau » jusqu'au lendemain. À rang égal, elle attend le lendemain. Une place libre ne s'ouvre qu'à un besoin de rang 1 ou de rang meilleur que la plus faible.
- **Faite.** Compté depuis l'apparition : un quiz de page réussi (80 % ou plus, hors Pré-test) pour Continuer et pour un contrôle ; une Page de leçon terminée (un score de page, hors Pré-test et Point) pour une Lacune ou une notion vue au Point ; une Révision de la Leçon **finie** (au moins une réponse depuis l'apparition et plus aucune Question à rejouer aujourd'hui) pour un contrôle, et non la première réponse. Le ✓ reste jusqu'au lendemain. Tout fait : « Tout ce que je t'ai conseillé est fait ✓ », la liste ne se remplit pas, seul un besoin de rang 1 peut encore entrer, à la place d'un ✓ (3 au plus, sans exception).
- **Disparu autrement** (soutien décoché, Leçon archivée ou supprimée, date retirée) : la recommandation part sans bruit, sans reproche.
- **Lassitude et expiration.** Affichée 3 jours sans être faite, une recommandation ne passe plus qu'un jour sur deux, sauf au rang 1 ; elle expire 14 jours après sa première apparition et ne revient que sur un nouveau signal (nouvelle date de contrôle, nouvelle Lacune). Seuils dans `lib/veille.js`, hypothèses à mesurer.
- **Historique.** Le journal garde 14 jours de fiches `{ cible, jours affichés, issue }` (issue : faite, disparue, expirée ; la Vue parent dit « plus d'actualité » pour une disparue, « ignorée » seulement pour une expirée, et la mesure « part faite » laisse de côté les disparues) : la source de l'historique que lit #342.
- **Mesure.** Événements « recommandation affichée » (une fois par jour et par cible) et « recommandation faite » (une fois), idempotents grâce au journal.

Raison : la stabilité dans la journée rend la liste lisible et la mesure possible ; l'entrée par un rang strictement meilleur laisse passer l'urgence (un contrôle qui se rapproche) sans faire danser la liste pour un simple départage. La route de lecture écrit donc le journal ; le calcul, lui, reste pur (`lib/recommandations.js`).

Options écartées : recalculer à chaque affichage (liste mouvante, pas de ✓ possible) ; figer sans jamais laisser entrer une urgence (un contrôle ajouté à 9 h attendrait demain) ; faire entrer toute candidate dans une place libre (la liste se remplit de rang 3, contre « mieux vaut rien que du remplissage »).
