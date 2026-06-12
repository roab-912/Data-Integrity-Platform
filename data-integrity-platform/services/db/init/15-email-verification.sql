-- ════════════════════════════════════════════════════════════════════════════
-- Vérification & changement d'adresse e-mail
-- (RGPD art. 5.1.d « exactitude » + art. 16 « rectification »).
-- Idempotent. La colonne users.email_verified_at existe déjà (11-saas.sql).
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS email_verifications (
  token       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email       CITEXT NOT NULL,                 -- adresse à vérifier (supporte un changement)
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_email_verifications_expires ON email_verifications(expires_at);
