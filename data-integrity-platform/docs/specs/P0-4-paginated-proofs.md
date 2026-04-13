# P0-4 — Pagination des fichiers de preuves

## Contexte

La route `GET /api/v1/entries/proofs/by-client/:client_id` retourne actuellement toutes les ecritures et leur arbre de Merkle en une seule reponse JSON. Pour des clients avec plusieurs centaines de milliers d'ecritures (objectif : 1 million de transactions sur un an), le fichier de preuve depasse facilement 50 Mo, ce qui pose des problemes de memoire, de timeout et de transport HTTP.

## Objectif

Permettre la recuperation paginee des preuves par client, avec filtrage par date, pour que chaque reponse reste de taille raisonnable (< 5 Mo) tout en conservant la verifiabilite cryptographique de chaque page.

## Specification

### Parametres de requete

| Parametre | Type | Defaut | Description |
|-----------|------|--------|-------------|
| `limit` | integer | 50 | Nombre max d'ecritures par page (1-200) |
| `cursor` | string | - | Curseur opaque pour la page suivante |
| `from` | string (ISO 8601) | - | Date de debut (inclusive), filtre sur `entries.created_at` |
| `to` | string (ISO 8601) | - | Date de fin (inclusive), filtre sur `entries.created_at` |

### Format de reponse

```json
{
  "data": {
    "client_id": "acme-corp",
    "algorithm": "sha256",
    "generated_at": "2026-04-13T10:00:00Z",
    "pagination": {
      "limit": 50,
      "next_cursor": "eyJpZCI6IjEyMyIsImNyZWF0ZWRfYXQiOiIyMDI2LTA0LTEzIn0=",
      "has_more": true
    },
    "filter": {
      "from": "2026-01-01T00:00:00Z",
      "to": "2026-03-31T23:59:59Z"
    },
    "entries": [
      {
        "id": "uuid",
        "client_id": "acme-corp",
        "data_hash": "sha256:abc...",
        "tags": ["financier", "urgent"],
        "created_at": "2026-01-15T08:30:00Z"
      }
    ],
    "merkle_tree": {
      "root": "sha256:...",
      "leaves": ["sha256:..."],
      "proof_nodes": [["sha256:...", "sha256:..."]]
    }
  }
}
```

### Curseur

Le curseur est un token opaque encode en base64 contenant `{ id, created_at }` de la derniere ecriture de la page courante. Le tri est par `created_at ASC, id ASC` pour garantir un ordre stable et deterministe.

### Arbre de Merkle par page

Chaque page contient son propre arbre de Merkle construit uniquement a partir des ecritures de cette page. Cela permet de verifier l'integrite de chaque page independamment.

> **Note** : L'arbre de Merkle de la page ne remplace pas l'arbre global du client. Pour une verification complete de toutes les ecritures, il faut iterer toutes les pages. Un futur developpement pourra ajouter un endpoint pour obtenir la racine Merkle globale sans telecharger toutes les ecritures.

### Filtrage par date

- `from` et `to` filtrent sur `entries.created_at`
- Les deux bornes sont inclusives
- Si seul `from` est fourni : toutes les ecritures depuis cette date
- Si seul `to` est fourni : toutes les ecritures jusqu'a cette date
- Format attendu : ISO 8601 (`2026-01-01T00:00:00Z`)
- Validation : retourner 400 si le format est invalide ou si `from > to`

## Changements requis

### 1. `services/api/src/services/entry.service.ts`

- Ajouter `from?: string` et `to?: string` a `ListEntriesParams`
- Modifier la requete SQL pour ajouter `AND created_at >= $N` / `AND created_at <= $N` si fournis

### 2. `services/api/src/routes/entries.ts`

- Modifier le handler `GET /proofs/by-client/:client_id`
- Parser et valider `limit`, `cursor`, `from`, `to` depuis `req.query`
- Appeler `entryService.listEntries()` avec les nouveaux parametres
- Construire l'arbre de Merkle uniquement pour les ecritures de la page
- Encoder le curseur de la prochaine page
- Retourner le format de reponse pagine

### 3. `services/api/src/openapi.ts`

- Ajouter les parametres `limit`, `cursor`, `from`, `to` a la documentation de la route
- Mettre a jour le schema de reponse avec le bloc `pagination` et `filter`
- Ajouter les reponses 400 pour parametres invalides

## Breaking change

- Le format de reponse change : les ecritures sont maintenant dans `data.entries` avec un bloc `pagination`
- La limite par defaut passe de 200 a 50 ecritures
- Les clients existants doivent adapter leur code pour iterer les pages

## Ordre d'implementation

1. Ajouter `from`/`to` au service d'ecritures (SQL + params)
2. Implementer la logique de curseur (encodage/decodage)
3. Modifier le handler de route avec pagination
4. Mettre a jour le Swagger
5. Tests d'integration (pagination, filtres de date, curseur invalide)
