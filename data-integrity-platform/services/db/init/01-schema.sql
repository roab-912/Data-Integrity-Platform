-- Table des écritures (append-only : pas d'UPDATE ni DELETE exposés)
CREATE TABLE entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL,
    data_hash CHAR(66) NOT NULL,
    sequence_number BIGSERIAL UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    first_anchor_l2_id UUID DEFAULT NULL,
    latest_anchor_l2_id UUID DEFAULT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'anchored_l2', 'anchored_l1')),
    tags TEXT[] NOT NULL DEFAULT '{}'
);

CREATE INDEX idx_entries_client_id ON entries(client_id);
CREATE INDEX idx_entries_status ON entries(status);
CREATE INDEX idx_entries_created_at ON entries(created_at);
CREATE INDEX idx_entries_sequence ON entries(sequence_number);
CREATE INDEX idx_entries_latest_anchor_l2 ON entries(latest_anchor_l2_id);
CREATE INDEX idx_entries_first_anchor_l2 ON entries(first_anchor_l2_id);
CREATE INDEX idx_entries_tags ON entries USING GIN(tags);

-- ── Ancrages L2 (horaire) ──────────────────────────────────────
-- Feuilles = data_hash des entries
CREATE TABLE anchors_l2 (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chain VARCHAR(50) NOT NULL DEFAULT 'local',
    tx_hash VARCHAR(66),
    merkle_root CHAR(66) NOT NULL,
    tree_size INT NOT NULL,
    tree_config JSONB NOT NULL,
    anchored_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'failed')),
    l1_anchor_id UUID DEFAULT NULL
);

CREATE INDEX idx_anchors_l2_status ON anchors_l2(status);
CREATE INDEX idx_anchors_l2_l1_anchor ON anchors_l2(l1_anchor_id);

-- Table pivot L2 : écriture <-> ancrage L2
CREATE TABLE anchor_l2_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anchor_id UUID NOT NULL REFERENCES anchors_l2(id),
    entry_id UUID NOT NULL REFERENCES entries(id),
    leaf_index INT NOT NULL,
    merkle_path JSONB NOT NULL,
    UNIQUE(anchor_id, entry_id)
);

CREATE INDEX idx_anchor_l2_entries_entry ON anchor_l2_entries(entry_id);

-- ── Ancrages L1 (journalier, Ethereum mainnet) ────────────────
-- Feuilles = merkle_root des anchors_l2
CREATE TABLE anchors_l1 (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chain VARCHAR(50) NOT NULL DEFAULT 'ethereum',
    tx_hash VARCHAR(66),
    merkle_root CHAR(66) NOT NULL,
    tree_size INT NOT NULL,
    tree_config JSONB NOT NULL,
    anchored_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'failed'))
);

-- Table pivot L1 : ancrage L1 <-> ancrages L2
CREATE TABLE anchor_l1_l2 (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anchor_l1_id UUID NOT NULL REFERENCES anchors_l1(id),
    anchor_l2_id UUID NOT NULL REFERENCES anchors_l2(id),
    leaf_index INT NOT NULL,
    merkle_path JSONB NOT NULL,
    UNIQUE(anchor_l1_id, anchor_l2_id)
);

CREATE INDEX idx_anchor_l1_l2_l2 ON anchor_l1_l2(anchor_l2_id);

-- FK : anchors_l2.l1_anchor_id -> anchors_l1.id
ALTER TABLE anchors_l2
    ADD CONSTRAINT fk_anchors_l2_l1_anchor
    FOREIGN KEY (l1_anchor_id) REFERENCES anchors_l1(id);

-- ── Fichiers de preuve ─────────────────────────────────────────
CREATE TABLE proof_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anchor_type VARCHAR(2) NOT NULL CHECK (anchor_type IN ('l2', 'l1')),
    anchor_id UUID NOT NULL,
    file_path TEXT NOT NULL,
    file_hash CHAR(66) NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proof_files_anchor ON proof_files(anchor_type, anchor_id);

-- ── Trigger append-only sur entries ────────────────────────────
CREATE OR REPLACE FUNCTION prevent_mutation() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE interdit sur table append-only: %', TG_TABLE_NAME;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF NEW.payload IS DISTINCT FROM OLD.payload
           OR NEW.data_hash IS DISTINCT FROM OLD.data_hash
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.sequence_number IS DISTINCT FROM OLD.sequence_number
           OR NEW.tags IS DISTINCT FROM OLD.tags THEN
            RAISE EXCEPTION 'Modification des données interdite sur table append-only';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER entries_append_only
    BEFORE UPDATE OR DELETE ON entries
    FOR EACH ROW EXECUTE FUNCTION prevent_mutation();
