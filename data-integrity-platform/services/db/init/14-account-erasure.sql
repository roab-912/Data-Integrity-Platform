-- ════════════════════════════════════════════════════════════════════════════
-- Suppression / anonymisation de compte (droit à l'effacement).
-- On efface le clair (payload, tags des écritures + preuves) mais on CONSERVE les
-- empreintes (data_hash) et la structure Merkle pour pouvoir reconstruire les arbres.
-- Idempotent : ré-exécutable sur base fraîche comme existante.
-- ════════════════════════════════════════════════════════════════════════════

-- Trace de suppression (le compte est anonymisé, pas physiquement supprimé).
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Le trigger append-only interdisait toute modification de payload/tags. On
-- l'assouplit pour autoriser l'EFFACEMENT du clair, tout en gardant immuables les
-- colonnes critiques pour l'intégrité (hash, propriétaire, horodatage, séquence).
-- DELETE reste interdit : les feuilles doivent subsister pour les arbres de Merkle.
CREATE OR REPLACE FUNCTION prevent_mutation() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE interdit sur table append-only: %', TG_TABLE_NAME;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF NEW.data_hash IS DISTINCT FROM OLD.data_hash
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.sequence_number IS DISTINCT FROM OLD.sequence_number THEN
            RAISE EXCEPTION 'Modification des champs d''intégrité interdite sur table append-only';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
