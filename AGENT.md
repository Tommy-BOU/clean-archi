# Repères pour les agents

## Projet

Backoffice pour un réseau de médiathèques avec API REST Node.js/TypeScript et interface HTML/CSS/JavaScript sans framework. Les exercices couvrent aussi les commandes.

## Commandes

- `npm install` : installer les dépendances.
- `docker compose up -d mongodb` : démarrer MongoDB localement.
- `npm run dev` : démarrer en mode développement.
- `npm run build` : compiler TypeScript dans `dist/`.
- `npm start` : démarrer la version compilée.
- `npm run test:unit` : tests unitaires sans base.
- `npm run test:integration` : tests des dépôts MongoDB.
- `npm run test:e2e` : parcours HTTP de bout en bout.
- `npm test` : campagne complète (MongoDB doit être actif pour l'intégration et l'E2E).

L'API écoute sur le port `3000` par défaut. `PORT` permet de le modifier. La persistance active est MongoDB ; `MONGODB_URI` et `MONGODB_DATABASE` configurent la connexion (défauts : `mongodb://127.0.0.1:27017` et `mediatheque`). Au premier démarrage d'une base vide, `DATA_FILE` (défaut `data/mediatheque.json`) est importé s'il existe. Le JSON n'est pas réécrit et sert de sauvegarde. Le catalogue factice est inséré s'il manque des titres.

## Architecture

- `src/domain` : entités et règles métier ; ne pas y importer Express ni la persistance.
- `src/application` : cas d'usage et interfaces de dépôt ; les dépendances pointent vers le domaine.
- `src/infrastructure/persistence` : dépôts MongoDB, import du JSON historique et données de catalogue.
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
- `GET /api/libraries` et `GET /api/books?libraryId=...` : réseau et catalogue avec stock local ; connexion requise.
- `/api/reservations` : réservation par titre et médiathèque, consultation personnelle et annulation ; membre connecté requis.
- `/api/loans` : consultation des emprunts du membre ; aucun retour par le membre.
- `/api/admin/inventory` : gestion des stocks par médiathèque ; admin requis.
- `/api/admin/loans` : remise physique, liste des emprunts, validation du retour et liste des retards ; admin requis.
- `/api/admin` : gestion des livres, comptes, réservations et rôles ; admin requis.
- `/api/orders` : exercices de création, consultation et transition d'état des commandes.

## Données et front

Les données MongoDB actives sont réparties entre `books`, `users`, `sessions`, `reservations`, `orders`, `libraries`, `inventory` et `loans`. La migration JSON n'est lancée que pour une base vide et conserve le fichier source. Ne pas ajouter de données personnelles, mots de passe ou secrets au dépôt. Les disponibilités sont calculées par médiathèque à partir des exemplaires, réservations actives et emprunts actifs. Une réservation en attente ne peut être retirée que par son bénéficiaire ; un admin seul valide le retour. Les emprunts ont une échéance de 21 jours et les emprunts actifs échus sont signalés aux admins.

Les couvertures Open Library sont des URLs distantes stockées dans les livres. Garder une photo Unsplash de repli dans le front en cas de couverture absente ou inaccessible.

Garder le front en JavaScript natif, appeler l'API sur la même origine et insérer les données utilisateur dans le DOM avec des propriétés textuelles plutôt qu'avec `innerHTML`.

La console admin n'affiche pas les vues personnelles du membre. Elle utilise `/api/admin/books`, `/api/admin/users`, `/api/admin/reservations`, `/api/admin/inventory` et `/api/admin/loans`. La création d'un compte dans l'admin le laisse toujours au rôle `member`; seul le endpoint de rôle admin peut attribuer le privilège. Les tests unitaires sont dans `tests/unit` et doivent précéder les changements des règles métier.
