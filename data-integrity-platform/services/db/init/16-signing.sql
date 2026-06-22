-- 16-signing.sql
-- P0-3: Signing keys history for proof signature verification and key rotation

CREATE TABLE IF NOT EXISTS signing_keys_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    algorithm VARCHAR(20) NOT NULL,
    public_key_pem TEXT NOT NULL,
    fingerprint VARCHAR(100) NOT NULL UNIQUE,
    active_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    active_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signing_keys_fingerprint ON signing_keys_history(fingerprint);
CREATE INDEX IF NOT EXISTS idx_signing_keys_active ON signing_keys_history(active_from, active_until);
