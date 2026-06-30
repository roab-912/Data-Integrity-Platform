-- ════════════════════════════════════════════════════════════════════════════
-- Périodicité de facturation par abonnement (mensuel / annuel).
--
--   • Permet au tableau de bord admin de calculer un MRR correct : un abonnement
--     annuel contribue pour price_cents_annual / 12 (soit −20 % vs le mensuel),
--     pas pour le prix mensuel plein.
--   • Renseigné par le webhook Stripe depuis l'intervalle du prix souscrit.
--   • Les lignes existantes sont supposées mensuelles (défaut 'month').
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS billing_interval VARCHAR(10) NOT NULL DEFAULT 'month';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_billing_interval_check'
  ) THEN
    ALTER TABLE subscriptions
      ADD CONSTRAINT subscriptions_billing_interval_check
      CHECK (billing_interval IN ('month', 'year'));
  END IF;
END$$;
