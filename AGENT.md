# Repères pour les agents

## Projet

API REST Node.js et TypeScript pour les exercices de Clean Architecture : réservations de médiathèque et commandes. Le front de réservation est servi par Express et utilise du HTML, du CSS et du JavaScript natif.

## Commandes

- `npm install` : installer les dépendances.
- `npm run dev` : démarrer le serveur en mode développement.
- `npm run build` : compiler TypeScript dans `dist/`.
- `npm start` : démarrer la version compilée.

L'API écoute sur le port `3000` par défaut. `PORT` permet de le modifier. `DATA_FILE` configure le chemin du fichier JSON ; par défaut, les données sont dans `data/mediatheque.json`, relatif à la racine du projet. Le dossier et le fichier sont créés au démarrage.

## Architecture

- `src/domain` : entités et règles métier. Ne pas y importer Express ni la persistance.
- `src/application` : cas d'usage et interfaces des dépôts. Les dépendances pointent vers le domaine.
- `src/infrastructure/persistence` : implémentations des dépôts. La persistance actuelle utilise un fichier JSON.
- `src/presentation/http` : application Express, routes et validation des entrées HTTP.
- `public` : interface HTML/CSS/JavaScript sans framework, servie à `/`.

Garder les règles métier dans Domain, les coordonner dans Application, et laisser Infrastructure implémenter les ports définis par Application. Injecter les dépôts lors de la composition dans `src/main.ts`.

## Routes principales

- `GET /` : interface de réservation.
- `GET /api/health` : état du serveur.
- `/api/reservations` : créer, consulter et annuler des réservations.
- `/api/orders` : créer, consulter et faire évoluer le statut des commandes.

Les profils de réservation (`student` et `teacher`) sont transmis dans la requête pour les exercices. Il n'y a pas d'authentification dans ce projet.

## Persistance

Le fichier de données est ignoré par Git. Ne pas ajouter de données personnelles ou de secrets au dépôt. Le dépôt JSON sérialise ses opérations et écrit les changements via un fichier temporaire avant remplacement du fichier principal.

## Front

Garder le front autonome et sans dépendance de build. Appeler l'API sur la même origine, utiliser `fetch`, et insérer les données utilisateur dans le DOM avec des propriétés textuelles plutôt qu'avec `innerHTML`.
