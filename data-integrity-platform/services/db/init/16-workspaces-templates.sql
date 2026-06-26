-- ════════════════════════════════════════════════════════════════════════════
-- Workspaces utilisateurs + modèles d'écriture (templates).
-- Additif uniquement — n'altère pas le cœur d'intégrité.
-- La BFF (service web) est la seule à écrire dans ces tables.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Workspace choisi par l'utilisateur (modifiable dans Paramètres) ──
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS workspace VARCHAR(30)
        CHECK (workspace IN ('rh_finance', 'it_cyber'));

-- ── Modèles d'écriture personnels ───────────────────────────────
-- `fields` est un tableau JSON de définitions de champs :
--   [{ "name", "label"?, "type": "text"|"number"|"array", "fields"?: [sous-champs] }]
-- Accessible uniquement à son créateur (filtré par user_id côté BFF).
CREATE TABLE IF NOT EXISTS entry_templates (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       VARCHAR(80) NOT NULL,
    fields     JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entry_templates_user ON entry_templates(user_id);
