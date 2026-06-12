-- RFC 3161 Qualified Timestamps (eIDAS)
CREATE TABLE rfc3161_timestamps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anchor_type VARCHAR(2) NOT NULL CHECK (anchor_type IN ('l2', 'l1')),
    anchor_id UUID NOT NULL,
    tsa_url TEXT NOT NULL,
    hash_algorithm VARCHAR(10) NOT NULL DEFAULT 'sha-256',
    hashed_message CHAR(66) NOT NULL,
    token BYTEA NOT NULL,
    token_base64 TEXT NOT NULL,
    tsa_timestamp TIMESTAMPTZ NOT NULL,
    tsa_serial_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_rfc3161_anchor UNIQUE(anchor_type, anchor_id)
);

CREATE INDEX idx_rfc3161_anchor ON rfc3161_timestamps(anchor_type, anchor_id);
