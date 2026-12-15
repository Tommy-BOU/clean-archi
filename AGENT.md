# Repères pour les agents

## Projet

Portail de médiathèque avec API REST Node.js/TypeScript et interface HTML/CSS/JavaScript sans framework. Les exercices couvrent les réservations et les commandes.

## Commandes

- `npm install` : installer les dépendances.
- `npm run dev` : démarrer en mode développement.
- `npm run build` : compiler TypeScript dans `dist/`.
- `npm start` : démarrer la version compilée.

L'API écoute sur le port `3000` par défaut. `PORT` permet de le modifier. `DATA_FILE` configure le chemin du fichier JSON ; le défaut est `data/mediatheque.json`, relatif à la racine du projet. Le dossier et le fichier sont créés au démarrage. Le catalogue factice est ajouté si sa liste est vide.

## Architecture

- `src/domain` : entités et règles métier ; ne pas y importer Express ni la persistance.
- `src/application` : cas d'usage et interfaces de dépôt ; les dépendances pointent vers le domaine.
- `src/infrastructure/persistence` : dépôts JSON et données de catalogue.
- `src/infrastructure/security` : fonctions de dérivation et vérification des mots de passe.
- `src/presentation/http` : application Express, routes, sessions et contrôle d'accès HTTP.
- `public` : front autonome sans dépendance de build, servi par Express à `/`.

Garder les règles métier dans Domain, les coordonner dans Application, et laisser Infrastructure implémenter les ports définis par Application. Injecter les dépôts lors de la composition dans `src/main.ts`.

## Authentification et rôles

- L'inscription accepte un profil `student` ou `teacher`, mais ne lit jamais un rôle depuis le corps de la requête.
- Seul un admin connecté peut attribuer le rôle `admin` via `/api/admin`.
- Le premier admin doit être configuré avec `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD` dans `.env`.
- Les mots de passe sont dérivés avec scrypt et des sels aléatoires ; les sessions ne stockent que le hachage du jeton.
- Les identifiants et profils de réservation proviennent de la session côté serveur, pas des données soumises par le navigateur.

## Routes

- `GET /` : interface de connexion, inscription, catalogue et réservations.
- `/api/auth` : inscription, connexion, déconnexion et compte courant.
- `GET /api/books` : catalogue ; connexion requise.
- `/api/reservations` : réservation par titre, consultation personnelle et annulation ; connexion requise.
- `/api/admin` : gestion de comptes et de rôles ; admin requis.
- `/api/orders` : exercices de création, consultation et transition d'état des commandes.

## Données et front

Le fichier de données est ignoré par Git. Ne pas ajouter de données personnelles, mots de passe ou secrets au dépôt. Le dépôt JSON sérialise ses opérations et écrit les changements via un fichier temporaire avant remplacement du fichier principal.

Les couvertures Open Library sont des URLs distantes stockées dans les livres. Garder une photo Unsplash de repli dans le front en cas de couverture absente ou inaccessible.

Garder le front en JavaScript natif, appeler l'API sur la même origine et insérer les données utilisateur dans le DOM avec des propriétés textuelles plutôt qu'avec `innerHTML`.
