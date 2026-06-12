-- ════════════════════════════════════════════════════════════════════════════
-- Mise à jour du catalogue de plans : ajoute la limite mensuelle de preuves et
-- redéfinit les volumes. Plan 'enterprise' = « contactez-nous » (features.contact).
-- Idempotent : ré-exécutable sur une base existante comme sur une fraîche.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE plans ADD COLUMN IF NOT EXISTS monthly_proof_limit INT;  -- NULL = sur mesure

INSERT INTO plans (id, name, monthly_write_limit, monthly_proof_limit, price_cents, currency, sort_order, features, is_active) VALUES
    ('free',       'Free',             50,      1,      0, 'eur', 0, '{"proofs": true, "support": "community"}', TRUE),
    ('starter',    'Starter',        1000,     10,   2900, 'eur', 1, '{"proofs": true, "support": "email"}',     TRUE),
    ('pro',        'Pro',           10000,    100,   9900, 'eur', 2, '{"proofs": true, "support": "priority"}',  TRUE),
    ('enterprise', 'Enterprise',  1000000,   NULL,      0, 'eur', 3, '{"proofs": true, "support": "dedicated", "sla": true, "contact": true}', TRUE)
ON CONFLICT (id) DO UPDATE SET
    name                = EXCLUDED.name,
    monthly_write_limit = EXCLUDED.monthly_write_limit,
    monthly_proof_limit = EXCLUDED.monthly_proof_limit,
    price_cents         = EXCLUDED.price_cents,
    sort_order          = EXCLUDED.sort_order,
    features            = EXCLUDED.features,
    is_active           = EXCLUDED.is_active;
