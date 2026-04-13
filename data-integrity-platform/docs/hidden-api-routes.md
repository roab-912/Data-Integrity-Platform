# Routes API cachees du Swagger

Routes fonctionnelles mais non visibles dans la documentation Swagger (`/docs/api`).
Toutes ces routes necessitent la cle admin (`X-API-Key`).

## Entries

| Methode | Route | Description |
|---------|-------|-------------|
| GET | `/api/v1/entries/{id}` | Detail d'une ecriture par UUID |

## Anchors L2

| Methode | Route | Description |
|---------|-------|-------------|
| GET | `/api/v1/anchors/l2` | Lister les ancrages L2 (pagine) |
| GET | `/api/v1/anchors/l2/{id}` | Detail d'un ancrage L2 par UUID |
| GET | `/api/v1/anchors/l2/{id}/proof` | Telecharger le fichier de preuve L2 |

## Anchors L1

| Methode | Route | Description |
|---------|-------|-------------|
| GET | `/api/v1/anchors/l1` | Lister les ancrages L1 (pagine) |
| GET | `/api/v1/anchors/l1/{id}` | Detail d'un ancrage L1 par UUID |
| GET | `/api/v1/anchors/l1/{id}/proof` | Telecharger le fichier de preuve L1 |
