# P3-10 : Retention et archivage des donnees

## Contexte

Actuellement, toutes les entrees et preuves sont conservees indefiniment. Pour un deploiement on-premise et surtout pour le futur SaaS, il faut :
- Respecter le RGPD (droit a l'effacement, minimisation des donnees)
- Gerer la croissance du stockage (la table `entries` est append-only)
- Permettre l'export des preuves avant purge (portabilite)

## Objectif

Implementer une politique de retention configurable qui permet de purger les donnees tout en preservant l'integrite cryptographique de la chaine de preuves.

## Contraintes

### Paradoxe append-only vs. droit a l'effacement

La table `entries` est append-only avec un trigger qui empeche les DELETE. C'est volontaire : cela garantit que les donnees ne sont pas alterees. Mais le RGPD impose le droit a l'effacement.

**Solution** : distinguer les donnees personnelles (payload) de la preuve d'existence (data_hash). On peut supprimer le payload tout en conservant le hash, ce qui preserve l'integrite de l'arbre de Merkle.

### Etats d'une entree

```
pending -> anchored_l2 -> anchored_l1 -> archived -> purged
```

- `archived` : le payload est exporte, l'entree est conservee avec son hash
- `purged` : le payload est efface (remplace par `null`), seul le hash reste

## Modele de donnees

### Table `retention_policies`

```sql
CREATE TABLE retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL UNIQUE,
    retain_payload_days INT NOT NULL DEFAULT 365,
    retain_proof_files_days INT NOT NULL DEFAULT 3650,
    auto_archive BOOLEAN NOT NULL DEFAULT FALSE,
    auto_purge BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Modification de la table `entries`

```sql
-- Ajouter le statut 'archived' et 'purged'
ALTER TABLE entries DROP CONSTRAINT entries_status_check;
ALTER TABLE entries ADD CONSTRAINT entries_status_check
    CHECK (status IN ('pending', 'anchored_l2', 'anchored_l1', 'archived', 'purged'));

-- Modifier le trigger pour permettre la purge du payload
CREATE OR REPLACE FUNCTION prevent_mutation() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE interdit sur table append-only: %', TG_TABLE_NAME;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        -- Autoriser uniquement les transitions de statut et la purge du payload
        IF NEW.data_hash IS DISTINCT FROM OLD.data_hash
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.sequence_number IS DISTINCT FROM OLD.sequence_number
           OR NEW.tags IS DISTINCT FROM OLD.tags THEN
            RAISE EXCEPTION 'Modification des donnees interdite sur table append-only';
        END IF;
        -- Payload peut etre mis a NULL (purge) mais pas modifie
        IF NEW.payload IS DISTINCT FROM OLD.payload AND NEW.payload IS NOT NULL THEN
            RAISE EXCEPTION 'Modification du payload interdite (seule la purge a NULL est autorisee)';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

## Processus d'archivage

### Export avant purge

Avant de purger le payload d'une entree, un export est genere :

```json
{
  "type": "entry_archive",
  "exported_at": "2027-04-08T00:00:00Z",
  "entry": {
    "id": "uuid",
    "client_id": "acme-corp",
    "payload": { ... },
    "data_hash": "0x...",
    "created_at": "2026-04-08T14:30:00Z",
    "tags": ["invoice"]
  },
  "anchors": {
    "l2": { "id": "uuid", "merkle_root": "0x...", "anchored_at": "..." },
    "l1": { "id": "uuid", "merkle_root": "0x...", "anchored_at": "..." }
  },
  "proof": { ... }
}
```

L'export est stocke dans le volume de preuves (`/data/proofs/archives/`).

### Purge du payload

```typescript
async function purgeEntries(olderThanDays: number, clientId: string): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - olderThanDays);

  const result = await pool.query(
    `UPDATE entries
     SET payload = NULL, status = 'purged'
     WHERE client_id = $1
       AND status IN ('anchored_l1', 'archived')
       AND created_at < $2
       AND payload IS NOT NULL`,
    [clientId, cutoff],
  );

  return result.rowCount || 0;
}
```

### Purge des fichiers de preuve

Les fichiers de preuve JSON sur le disque peuvent etre supprimes apres la duree de retention configuree. Les metadonnees dans `proof_files` sont conservees (file_hash pour la tracabilite).

## API

```
POST /api/v1/admin/retention-policies              -- Configurer une politique (admin)
GET  /api/v1/admin/retention-policies               -- Lister les politiques (admin)
POST /api/v1/admin/retention/archive/:client_id     -- Lancer un archivage (admin)
POST /api/v1/admin/retention/purge/:client_id       -- Lancer une purge (admin)
GET  /api/v1/admin/retention/status                 -- Statut des purges (admin)
```

### Export RGPD

```
GET /api/v1/entries/export?client_id=acme&format=json  -- Export toutes les entrees (scope: read)
```

Genere un fichier JSON ou CSV avec toutes les entrees du client, incluant les preuves.

## Cron de retention

Un cron dans le service anchoring execute les politiques automatiquement :

```json
{
  "retention": {
    "cron": {
      "enabled": false,
      "schedule": "0 2 * * 0",
      "comment": "Tous les dimanches a 2h du matin"
    }
  }
}
```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `RETENTION_DEFAULT_PAYLOAD_DAYS` | Retention par defaut du payload (jours) | `365` |
| `RETENTION_DEFAULT_PROOF_DAYS` | Retention des fichiers de preuve (jours) | `3650` |
| `RETENTION_AUTO_PURGE` | Purge automatique | `false` |

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/services/retention.service.ts` | **Nouveau** -- archivage + purge |
| `services/anchoring/src/index.ts` | Cron retention |
| `services/api/src/routes/admin.ts` | Routes retention + export RGPD |
| `services/db/init/08-retention.sql` | **Nouveau** -- table + trigger modifie |
| `services/anchoring/anchoring.config.json` | Section retention |
