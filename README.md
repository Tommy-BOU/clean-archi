# Portail des médiathèques

API REST Node.js et TypeScript pour les exercices de Clean Architecture, avec un front HTML/CSS/JavaScript sans framework. Les comptes, sessions, réservations, commandes et livres sont conservés dans MongoDB.

## Démarrer

```bash
npm install
docker compose up -d mongodb
npm run dev
```

Le portail est accessible sur `http://localhost:3000/`, l'état du serveur sur `/api/health`. MongoDB doit être démarré localement ou accessible via `MONGODB_URI`. Le catalogue factice est ajouté au démarrage si nécessaire.

Configurez `MONGODB_URI` et `MONGODB_DATABASE` dans `.env` si besoin. Au premier démarrage, si la base cible est vide et que `data/mediatheque.json` existe, son contenu (livres, comptes, sessions, réservations et commandes) est importé automatiquement. Le fichier source est conservé comme sauvegarde ; il n'est plus utilisé comme stockage actif. Les anciennes sessions continuent de fonctionner après l'import.

## Premier administrateur

L'inscription publique crée uniquement des comptes `member`. Le profil d'usage (`student` ou `teacher`) est choisi à l'inscription ; il fixe le quota de réservation. Il n'y a pas de champ de rôle dans le formulaire.

Pour créer le premier administrateur, renseignez ces variables dans votre fichier `.env` avant de démarrer le serveur :

```dotenv
BOOTSTRAP_ADMIN_EMAIL=admin@votre-reseau.fr
BOOTSTRAP_ADMIN_PASSWORD=choisissez-un-secret-aleatoire-de-16-caracteres-minimum
BOOTSTRAP_ADMIN_NAME=Administrateur du réseau
```

Si aucun administrateur n'existe, le compte configuré est créé avec le rôle `admin` (ou promu si cette adresse correspond déjà à un membre). Une fois un administrateur présent, ce mécanisme ne promeut plus aucun autre compte. Laissez le secret dans `.env`, qui est ignoré par Git.

Depuis l'espace admin, un administrateur connecté peut attribuer ou retirer le rôle admin à un membre. Le dernier administrateur ne peut pas se retirer son propre rôle. Les admins choisissent aussi un profil étudiant ou enseignant à la création de leur compte, et conservent le quota correspondant.

## Inscription et connexion

- `POST /api/auth/register` : créer un compte avec `name`, `email`, `password` et `profile` (`student` ou `teacher`). Mot de passe : 10 caractères minimum. La connexion est ouverte automatiquement après l'inscription.
- `POST /api/auth/login` : ouvrir une session.
- `POST /api/auth/logout` : fermer la session.
- `GET /api/auth/me` : récupérer le compte connecté.

Les sessions sont conservées dans MongoDB et le navigateur reçoit un cookie `HttpOnly`, `SameSite=Lax`, valable 30 jours. Les mots de passe ne sont pas enregistrés en clair.

## Livres et réservations

- `GET /api/books` : consulter le catalogue (connexion requise).
- `GET /api/reservations` : consulter ses propres réservations (connexion requise).
- `POST /api/reservations` : réserver un livre du catalogue par son titre avec `{ "bookTitle": "Le Petit Prince" }` (connexion requise).
- `POST /api/reservations/:id/cancel` : annuler une de ses réservations (connexion requise).
- `/api/admin/books` : CRUD du catalogue (admin requis). Les titres normalisés sont uniques ; un livre avec une réservation active ne peut pas être supprimé.
- `/api/admin/users` : CRUD des comptes (admin requis). La création admin produit un membre ; l'attribution du rôle admin reste une action séparée. Le dernier admin ne peut pas être supprimé.
- `/api/admin/users/:id/role` : attribuer `admin` ou `member` (admin requis).
- `/api/admin/reservations` : CRUD de toutes les réservations (admin requis), avec application du profil, du quota et de la disponibilité du membre et du livre ciblés.

L'interface admin présente uniquement la console de gestion des livres, des utilisateurs et des réservations ; les vues personnelles de catalogue et de réservation sont réservées aux membres.

L'identité et le profil proviennent de la session côté serveur ; le client ne peut pas réserver pour un autre usager ni choisir son quota. Les étudiants ont un plafond de 5 réservations actives et les enseignants de 10. Chaque titre du catalogue ne peut avoir qu'une réservation active à la fois ; une annulation le rend de nouveau disponible. Les tentatives sur un titre déjà réservé ou au-delà du quota renvoient `409` sans enregistrer la réservation.

Les livres, comptes, sessions, réservations et commandes sont stockés dans les collections MongoDB `books`, `users`, `sessions`, `reservations` et `orders`. Des index uniques protègent les identifiants, les adresses e-mail, les jetons de session et la réservation active d'un même livre.

Les cartes utilisent les couvertures Open Library lorsqu'elles existent ; si une couverture manque ou ne peut pas être chargée, elles affichent une photo de livre Unsplash en repli.

Le catalogue peut être filtré par genre, trié par genre ou par titre, et les livres déjà réservés peuvent être masqués. Chaque carte indique aussi si le membre connecté a déjà réservé le livre, même si cette réservation a ensuite été annulée. Le catalogue contient 112 livres de démonstration et s'affiche par pages de 12 titres.

## Architecture

- `src/domain` : entités et règles métier, sans dépendance HTTP.
- `src/application` : cas d'usage et interfaces de dépôt.
- `src/infrastructure/persistence` : dépôts MongoDB et catalogue de démonstration ; l'ancien adaptateur JSON reste disponible pour référence.
- `src/presentation/http` : routes, authentification HTTP et autorisations.
- `public` : interface HTML/CSS/JavaScript.

Compiler et lancer la version compilée :

```bash
npm run build
npm start
```

## Tests

La campagne est organisée en trois niveaux :

- `npm run test:unit` : règles métier et cas d'usage, sans MongoDB.
- `npm run test:integration` : dépôts MongoDB, index d'unicité et import du fichier JSON.
- `npm run test:e2e` : parcours HTTP complet d'un membre à travers l'inscription, la connexion, le catalogue et les réservations.
- `npm test` : toute la campagne.

MongoDB doit être démarré pour les tests d'intégration et de parcours. Ils utilisent `MONGODB_TEST_URI` ou, par défaut, `mongodb://127.0.0.1:27017`. Chaque exécution crée une base au nom aléatoire `mediatheque_test_*` et la supprime ensuite ; elle ne touche pas à la base de développement `mediatheque`. Pour viser une instance séparée, définissez `MONGODB_TEST_URI` avant de lancer les tests.
