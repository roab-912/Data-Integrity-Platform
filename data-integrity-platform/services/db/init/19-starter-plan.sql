-- ════════════════════════════════════════════════════════════════════════════
-- Offre d'entrée « Starter » + réorganisation du catalogue self-serve.
--
--   • Starter : 49 €/mois (annuel -20 %), peu d'écritures et 1 preuve — pensé
--     pour tester la plateforme à moindre coût.
--   • Trois choix self-serve dans la grille : Starter / Business / Pro.
--   • Enterprise (sur devis + on-premise) reste en dehors de la grille, présenté
--     dans une section dédiée en dessous.
--   • Réécrit les sort_order pour ordonner Starter (1) → Business (2) → Pro (3)
--     → Enterprise (4).
--   • stripe_price_id (mensuel/annuel) renseignés par seed-stripe.sh.
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

INSERT INTO plans
    (id, name, monthly_write_limit, monthly_proof_limit, price_cents, price_cents_annual, currency, sort_order, features, is_active) VALUES
    ('starter', 'Starter', 500, 1, 4900, 47040, 'eur', 1,
        '{"proofs": true, "support": "email", "rfc3161": true, "anchoring": "l2_l1"}', TRUE)
ON CONFLICT (id) DO UPDATE SET
    name                   = EXCLUDED.name,
    monthly_write_limit    = EXCLUDED.monthly_write_limit,
    monthly_proof_limit    = EXCLUDED.monthly_proof_limit,
    price_cents            = EXCLUDED.price_cents,
    price_cents_annual     = EXCLUDED.price_cents_annual,
    currency               = EXCLUDED.currency,
    sort_order             = EXCLUDED.sort_order,
    features               = EXCLUDED.features,
    is_active              = EXCLUDED.is_active;

-- Réordonne les plans existants après l'insertion de Starter.
UPDATE plans SET sort_order = 2 WHERE id = 'business';
UPDATE plans SET sort_order = 3 WHERE id = 'pro';
UPDATE plans SET sort_order = 4 WHERE id = 'enterprise';
