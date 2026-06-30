-- ════════════════════════════════════════════════════════════════════════════
-- Résiliation d'abonnement : suivi de l'annulation programmée (fin de période).
-- Quand un utilisateur résilie, Stripe garde l'abonnement actif jusqu'à la fin
-- de la période en cours (ou de l'essai) avec `cancel_at_period_end = true` ;
-- on reflète ce drapeau localement pour l'afficher sans dépendre du webhook.
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE;
