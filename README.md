# API des exercices Clean Architecture

API REST Node.js et TypeScript pour les exercices du cours : réservations de médiathèque et service Commandes. Les données sont conservées dans `data/mediatheque.json`, créé automatiquement au premier démarrage. Aucun serveur de base de données n'est nécessaire.

## Démarrer

```bash
npm install
npm run dev
```

Le serveur écoute sur `http://localhost:3000`. Ouvrez `http://localhost:3000/` pour utiliser le formulaire de réservation, ou `http://localhost:3000/api/health` pour vérifier l'état du serveur. Le dossier `data` et le fichier JSON vide sont créés au démarrage, dans le dossier du projet. Le chemin absolu s'affiche dans la console du serveur. Vous pouvez choisir le port et le fichier de données dans `.env` :

```dotenv
PORT=3000
DATA_FILE=data/mediatheque.json
```

## Réservations

- `POST /api/reservations` : réserver un document. Les étudiants ont un plafond de 5 réservations actives, les enseignants de 10. Les demandes concurrentes sont sérialisées pour éviter de dépasser le plafond.
- `GET /api/reservations?userId=U1` : consulter les réservations et le nombre actif d'un usager.
- `POST /api/reservations/:id/cancel` : annuler une réservation active.

Exemple :

```json
{
  "userId": "U1",
  "documentId": "D9",
  "profile": "student"
}
```

En cas de quota atteint, l'API renvoie `409` et ne crée pas de réservation. Pour les exercices, le profil est fourni dans la requête ; un vrai portail devrait le déterminer côté serveur après authentification.

## Commandes

- `POST /api/orders` : créer une commande avec au moins une ligne.
- `GET /api/orders/:id` : retrouver une commande par son identifiant ; une commande inconnue renvoie `404`.
- `POST /api/orders/:id/pay` : passer de `created` à `paid`.
- `POST /api/orders/:id/ship` : passer de `paid` à `shipped`.
- `POST /api/orders/:id/cancel` : annuler une commande `created` ou `paid`. Une commande expédiée ne peut pas être annulée (`409`).

Exemple de création :

```json
{
  "customerId": "C42",
  "lines": [
    { "productId": "P1", "quantity": 2, "unitPriceCents": 800 }
  ]
}
```

Le total est calculé par le domaine et renvoyé en centimes (`totalCents`). Il n'est jamais fourni par le client.

## Architecture

- `src/domain` : entités, transitions et règles métier, sans dépendance HTTP.
- `src/application` : cas d'usage et contrats des dépôts.
- `src/infrastructure/persistence` : adapter de persistance JSON.
- `src/presentation/http` : routes et réponses REST.
- `public` : interface HTML/CSS/JavaScript sans framework.

Le dépôt JSON conserve les deux modules dans le même fichier et écrit les changements de façon atomique. Supprimez `data/mediatheque.json` pour repartir d'un état vide.

Compiler et lancer la version compilée :

```bash
npm run build
npm start
```
