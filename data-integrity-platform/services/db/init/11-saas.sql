-- ════════════════════════════════════════════════════════════════════════════
-- Couche SaaS : utilisateurs, abonnements, paiement.
-- Additif uniquement — n'altère aucune table du cœur d'intégrité.
-- La BFF (service web) est la seule à écrire dans ces tables.
-- ════════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS citext;

-- ── Plans d'abonnement (catalogue) ──────────────────────────────
CREATE TABLE plans (
    id                  VARCHAR(50) PRIMARY KEY,            -- 'free','starter','pro','enterprise'
    name                VARCHAR(100) NOT NULL,
    monthly_write_limit INT NOT NULL,                       -- alimente api_keys.monthly_write_limit
    price_cents         INT NOT NULL DEFAULT 0,
    currency            CHAR(3) NOT NULL DEFAULT 'eur',
    stripe_price_id     VARCHAR(255),                       -- NULL pour 'free'
    features            JSONB NOT NULL DEFAULT '{}',
    sort_order          INT NOT NULL DEFAULT 0,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE
);

-- ── Utilisateurs (auth email / mot de passe) ────────────────────
CREATE TABLE users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             CITEXT UNIQUE NOT NULL,               -- insensible à la casse
    password_hash     TEXT NOT NULL,                        -- scrypt (cf. services/web/src/lib/password.ts)
    role              VARCHAR(20) NOT NULL DEFAULT 'user'
                        CHECK (role IN ('user', 'admin')),
    client_id         VARCHAR(255) UNIQUE,                  -- identité côté API d'intégrité
    email_verified_at TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_client_id ON users(client_id);

-- ── Lien chiffré user -> clé API client ─────────────────────────
-- La BFF déchiffre cette clé pour appeler l'API au nom de l'utilisateur.
CREATE TABLE user_api_credentials (
    user_id     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    client_id   VARCHAR(255) NOT NULL,
    api_key_enc TEXT NOT NULL,                              -- dip_... chiffré (AES-256-GCM)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Abonnements ─────────────────────────────────────────────────
CREATE TABLE subscriptions (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id                VARCHAR(50) NOT NULL REFERENCES plans(id),
    status                 VARCHAR(30) NOT NULL              -- active,past_due,canceled,trialing,incomplete
                             CHECK (status IN ('active', 'past_due', 'canceled', 'trialing', 'incomplete')),
    stripe_customer_id     VARCHAR(255),
    stripe_subscription_id VARCHAR(255) UNIQUE,
    current_period_end     TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_stripe_customer ON subscriptions(stripe_customer_id);

-- Un seul abonnement « courant » par utilisateur (les abos terminés passent en 'canceled').
CREATE UNIQUE INDEX uq_subscriptions_active_user
    ON subscriptions(user_id)
    WHERE status IN ('active', 'trialing', 'past_due');

-- ── Sessions (auth maison, cookie httpOnly) ─────────────────────
CREATE TABLE sessions (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

-- ── Idempotence des webhooks Stripe ─────────────────────────────
CREATE TABLE stripe_events (
    id           VARCHAR(255) PRIMARY KEY,                  -- event.id Stripe
    type         VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Catalogue de plans par défaut ───────────────────────────────
-- stripe_price_id à renseigner depuis le dashboard Stripe (laissé NULL ici).
INSERT INTO plans (id, name, monthly_write_limit, price_cents, currency, sort_order, features) VALUES
    ('free',       'Free',          100,       0,    'eur', 0, '{"proofs": true, "support": "community"}'),
    ('starter',    'Starter',     10000,    2900,    'eur', 1, '{"proofs": true, "support": "email"}'),
    ('pro',        'Pro',        100000,    9900,    'eur', 2, '{"proofs": true, "support": "priority"}'),
    ('enterprise', 'Enterprise', 1000000,  49900,    'eur', 3, '{"proofs": true, "support": "dedicated", "sla": true}');
