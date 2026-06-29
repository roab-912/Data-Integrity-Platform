-- ════════════════════════════════════════════════════════════════════════════
-- Repositionnement tarifaire « entreprise » + facturation annuelle.
--
--   • Ajout des colonnes annuelles (price_cents_annual, stripe_price_id_annual).
--   • Nouveau catalogue : Business / Pro / Enterprise (sur devis).
--   • Annuel = -20 % (= mensuel x 12 x 0,8).
--   • Plans 'free' et 'starter' désactivés (l'offre d'entrée est un essai 14 j
--     du plan Business, géré à l'inscription — pas de plan gratuit permanent).
--   • stripe_price_id (mensuel/annuel) à renseigner depuis le dashboard Stripe.
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE plans ADD COLUMN IF NOT EXISTS price_cents_annual    INT;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS stripe_price_id_annual VARCHAR(255);

INSERT INTO plans
    (id, name, monthly_write_limit, monthly_proof_limit, price_cents, price_cents_annual, currency, sort_order, features, is_active) VALUES
    ('business',  'Business',     3000,   100,   29000,   278400, 'eur', 1,
        '{"proofs": true, "support": "email", "rfc3161": true, "anchoring": "l2_l1"}', TRUE),
    ('pro',       'Pro',         20000,   500,   69000,   662400, 'eur', 2,
        '{"proofs": true, "support": "priority", "sso": true, "rfc3161": true, "anchoring": "l2_l1", "retention": "extended"}', TRUE),
    ('enterprise','Enterprise', 1000000, NULL,       0,     NULL, 'eur', 3,
        '{"proofs": true, "support": "dedicated", "sla": true, "sso": true, "contact": true, "anchoring": "mainnet_dedicated"}', TRUE)
ON CONFLICT (id) DO UPDATE SET
    name                   = EXCLUDED.name,
    monthly_write_limit    = EXCLUDED.monthly_write_limit,
    monthly_proof_limit    = EXCLUDED.monthly_proof_limit,
    price_cents            = EXCLUDED.price_cents,
    price_cents_annual     = EXCLUDED.price_cents_annual,
    sort_order             = EXCLUDED.sort_order,
    features               = EXCLUDED.features,
    is_active              = EXCLUDED.is_active;

-- Offres historiques retirées du catalogue public (lignes conservées pour les FK
-- des abonnements passés).
UPDATE plans SET is_active = FALSE WHERE id IN ('free', 'starter');
