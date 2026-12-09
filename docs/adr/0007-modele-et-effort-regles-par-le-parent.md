# Modèle et effort réglés par le parent, Opus low par défaut

Depuis le passage du prof à Opus 5.5, les Pages de leçon sont meilleures mais l'Élève attend trop : environ 105 s par Page de leçon et 130 s par carte de ligne en Opus effort medium. L'ADR 0005 faisait dépendre le Modèle des Pages du Profil (Sonnet ou Haiku pour la plupart) et figeait le reste dans une table du code. Un banc sur le NAS (appels réels reproduisant `lancerAgent`) a mesuré :

| Réglage | Page de leçon | Carte |
| --- | --- | --- |
| Opus medium | 105 s | 130 s |
| Opus low | 43-60 s | 23 s |
| Sonnet medium | 77 s | 39 s |
| Sonnet low | 49 s | 24 s |
| Haiku medium | 89 s | 78 s |
| Haiku low | 83 s | 38 s |

Haiku n'est pas plus rapide, et Opus low est aussi bon qu'Opus medium à l'œil du parent, sauf sur les schémas et la forme des quiz (traités par la relecture du prof, hors de cet ADR).

## Décision

- **La table de `lib/modele.js` devient la table des réglages conseillés** : Opus `low` pour les 11 appels, sauf les Propositions en Haiku `low`. Le marqueur « Modèle du Profil » disparaît.
- **Le Modèle de secours reste dérivé du Modèle principal** (Opus vers Sonnet, Sonnet vers Haiku, Haiku vers Sonnet).
- **Le Modèle quitte le Profil** : plus de champ dans le formulaire ni dans la validation. Un `modele` déjà écrit dans un `profil.json` reste tel quel, sans effet et sans migration. La config ne renvoie plus `modeleDefaut`.
- **Le parent règle le Modèle et l'effort par appel** dans un écran de Réglages commun à tous les Élèves, parce que le quota de l'abonnement est commun (ADR 0001) ; les appels qu'il n'a pas changés suivent le conseil de l'appli.
- **Stockage (#327)** : un fichier global `reglages.json` dans le dossier des données, à côté des Espaces personnels. Il ne contient que les tâches changées (`{ "page": { "modele": "sonnet", "effort": "medium" } }`) : un réglage égal au conseil en est retiré, et revenir aux conseils le vide. Fichier absent ou illisible, tâche absente ou entrée invalide (tâche inconnue, Modèle hors Haiku, Sonnet, Opus, effort hors low, medium, high) : le conseil s'applique. La liste des Élèves ne lit que les dossiers, pour que ce fichier voisin ne la casse pas.
- **Résolution** : `modeleDeLaTache(tache, reglages)` prend le réglage du parent s'il est valide, sinon le conseil ; le secours se dérive du Modèle retenu. `lancerAgent` relit le fichier à chaque appel (le serveur branche la lecture au démarrage) : un changement vaut dès l'appel suivant, sans redémarrage.
- **API** : `GET /api/reglages` (par tâche : clé, groupe `attend` ou `arriere-plan`, libellé, phrase de rôle, réglage conseillé, réglage effectif, changé ; plus les Modèles et efforts permis), `PUT /api/reglages/:tache` avec `{ modele, effort }` (400 sur une valeur ou une tâche invalide), `DELETE /api/reglages`. Chacune renvoie l'état à jour. L'écran `#/reglages` s'ouvre depuis « Qui es-tu ? », sans mot de passe, comme la Vue parent.

## Conséquences

- Les Pages de leçon, les Variantes, les cartes, le Bulletin, l'Emploi du temps et le Point passent à Opus : plus de qualité, pour un quota consommé plus vite sur Sonnet et Haiku, à arbitrer par le parent dans les Réglages.
- Un Élève existant réglé sur Haiku ou Sonnet suit désormais les réglages conseillés, sans manipulation.
- Un quiz mal formé est corrigé avant que l'Élève voie la page (#328) : à la fin d'un tour de page, Page préparée comprise, l'appli relance une seule fois la même session du prof, avec la même tâche donc le même Modèle et le même effort ; le Coût de la relance compte avec le tour. Le reste de la forme (schémas, longueurs, images) reste signalé au tour suivant.
- L'étape du tour est visible (#330) : le serveur garde en mémoire, par Élève, l'étape du tour de Leçon qu'il attend (`ecrit`, puis `relit` pendant la relance de correction), servie par `GET /api/eleves/:slug/tour` (`{ etape }` ou `null`). Les attentes d'une Page de leçon l'interrogent toutes les 3 s et titrent « Ton prof relit sa copie… » à l'étape `relit`. La relance d'une Page préparée ne touche pas l'étape.
