-- ════════════════════════════════════════════════════════════════════════════
-- Quota mensuel de génération de preuves, calqué sur le quota d'écritures
-- (voir 10-api-key-quota.sql). Idempotent : ré-exécutable sur une base existante
-- comme sur une base fraîche.
-- ════════════════════════════════════════════════════════════════════════════

-- Limite mensuelle de preuves par clé API (NULL/sur-mesure -> plafond très haut).
ALTER TABLE api_keys
  ADD COLUMN IF NOT EXISTS monthly_proof_limit INT NOT NULL DEFAULT 1000;

-- Compteur de preuves générées par client × mois.
ALTER TABLE api_key_usage
  ADD COLUMN IF NOT EXISTS proof_count INT NOT NULL DEFAULT 0 CHECK (proof_count >= 0);

-- Backfill : aligne les clés existantes sur le plan courant de leur abonné.
-- monthly_proof_limit NULL côté plan (« sur mesure ») -> plafond très haut pour
-- garder la comparaison entière simple dans le service de quota.
UPDATE api_keys k
SET monthly_proof_limit = COALESCE(p.monthly_proof_limit, 1000000)
FROM users u
LEFT JOIN LATERAL (
  SELECT plan_id FROM subscriptions
  WHERE user_id = u.id
  ORDER BY updated_at DESC
  LIMIT 1
) s ON TRUE
LEFT JOIN plans p ON p.id = s.plan_id
WHERE k.client_id = u.client_id
  AND s.plan_id IS NOT NULL;
