#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════════════
# Création des produits & prix Stripe à partir du catalogue en base, puis
# réécriture des `stripe_price_id` / `stripe_price_id_annual` dans la table plans.
#
# La BASE est la source de vérité des montants : le script lit price_cents et
# price_cents_annual pour chaque plan payant, crée les prix Stripe correspondants
# (mensuel + annuel) et renseigne les identifiants en base. Aucun montant n'est
# codé en dur ici — modifiez la grille en base (migration), pas ce script.
#
# Idempotent : chaque prix porte un `lookup_key` stable (ex. business_monthly) et
# est (re)créé avec transfer_lookup_key=true, de sorte qu'une nouvelle exécution
# fait toujours pointer la base vers le prix au montant courant. Les produits
# sont réutilisés via metadata[plan_id] (Search API).
#
# Mode TEST par défaut : refuse une clé `sk_live_…` sauf --live (à éviter).
#
# Prérequis : curl, jq, et la stack docker compose démarrée (service db).
#
# Usage (depuis n'importe où) :
#   bash services/db/maintenance/seed-stripe.sh            # mode test
#   STRIPE_SECRET_KEY=sk_test_xxx bash services/db/maintenance/seed-stripe.sh
#   bash services/db/maintenance/seed-stripe.sh --live     # force le mode LIVE
#
# Variables : DB_SERVICE (def: db), DB_USER (def: integrity), DB_NAME (def: integrity).
#             STRIPE_SECRET_KEY (sinon lue depuis le .env de la plateforme).
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLATFORM_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)"   # services/db/maintenance -> racine
ENV_FILE="$PLATFORM_DIR/.env"

DB_SERVICE="${DB_SERVICE:-db}"
DB_USER="${DB_USER:-integrity}"
DB_NAME="${DB_NAME:-integrity}"

ALLOW_LIVE=0
[ "${1:-}" = "--live" ] && ALLOW_LIVE=1

cd "$PLATFORM_DIR"

# ── Dépendances ──────────────────────────────────────────────────────────────
for bin in curl jq; do
  command -v "$bin" >/dev/null 2>&1 || { echo "✗ '$bin' est requis mais introuvable."; exit 1; }
done

# ── Clé Stripe (env, sinon .env) ─────────────────────────────────────────────
if [ -z "${STRIPE_SECRET_KEY:-}" ] && [ -f "$ENV_FILE" ]; then
  STRIPE_SECRET_KEY="$(grep -E '^STRIPE_SECRET_KEY=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)"
fi
if [ -z "${STRIPE_SECRET_KEY:-}" ]; then
  echo "✗ STRIPE_SECRET_KEY introuvable (ni en variable d'env, ni dans $ENV_FILE)."
  exit 1
fi

case "$STRIPE_SECRET_KEY" in
  sk_test_*|rk_test_*) echo "→ Clé Stripe en mode TEST détectée." ;;
  sk_live_*|rk_live_*)
    if [ "$ALLOW_LIVE" -ne 1 ]; then
      echo "✗ Clé LIVE détectée — refus par sécurité. Relancez avec --live pour forcer."
      exit 1
    fi
    echo "⚠️  Clé LIVE — création de prix RÉELS (--live)." ;;
  *) echo "✗ Format de clé Stripe inattendu (attendu sk_test_… / sk_live_…)."; exit 1 ;;
esac

# ── Helpers Stripe (curl + jq) ───────────────────────────────────────────────
STRIPE_API="https://api.stripe.com/v1"

# Échoue avec un message lisible si la réponse Stripe contient une erreur.
stripe_check() {
  local resp="$1"
  local msg
  msg="$(echo "$resp" | jq -r '.error.message // empty')"
  if [ -n "$msg" ]; then echo "✗ Erreur Stripe : $msg" >&2; exit 1; fi
}

# Réutilise (ou crée) le produit du plan, repéré par metadata[plan_id]. Renvoie l'id produit.
ensure_product() {
  local plan_id="$1" name="$2" resp existing
  existing="$(curl -s -G "$STRIPE_API/products/search" -u "$STRIPE_SECRET_KEY:" \
    --data-urlencode "query=active:'true' AND metadata['plan_id']:'$plan_id'")"
  stripe_check "$existing"
  local id
  id="$(echo "$existing" | jq -r '.data[0].id // empty')"
  if [ -n "$id" ]; then echo "$id"; return; fi
  resp="$(curl -s "$STRIPE_API/products" -u "$STRIPE_SECRET_KEY:" \
    -d "name=$name" -d "metadata[plan_id]=$plan_id")"
  stripe_check "$resp"
  echo "$resp" | jq -r '.id'
}

# (Re)crée un prix récurrent et renvoie son id. transfer_lookup_key garde le
# lookup_key sur le prix au montant courant à chaque exécution.
create_price() {
  local product="$1" amount="$2" interval="$3" currency="$4" lookup="$5" resp
  resp="$(curl -s "$STRIPE_API/prices" -u "$STRIPE_SECRET_KEY:" \
    -d "product=$product" \
    -d "unit_amount=$amount" \
    -d "currency=$currency" \
    -d "recurring[interval]=$interval" \
    -d "lookup_key=$lookup" \
    -d "transfer_lookup_key=true")"
  stripe_check "$resp"
  echo "$resp" | jq -r '.id'
}

psql_q() {
  docker compose exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" -tAc "$1"
}

# ── Plans payants en self-serve (exclut Enterprise « sur devis ») ────────────
PLANS="$(psql_q "SELECT id FROM plans WHERE is_active AND price_cents > 0 AND COALESCE((features->>'contact')::boolean, false) = false ORDER BY sort_order;")"
[ -n "$PLANS" ] || { echo "✗ Aucun plan payant self-serve trouvé en base."; exit 1; }

echo "→ Plans à provisionner : $(echo "$PLANS" | tr '\n' ' ')"
echo

for plan in $PLANS; do
  name="$(psql_q "SELECT name FROM plans WHERE id='$plan';")"
  currency="$(psql_q "SELECT COALESCE(currency,'eur') FROM plans WHERE id='$plan';")"
  amount_month="$(psql_q "SELECT price_cents FROM plans WHERE id='$plan';")"
  amount_annual="$(psql_q "SELECT COALESCE(price_cents_annual::text,'') FROM plans WHERE id='$plan';")"

  echo "── $name ($plan) ──"
  product="$(ensure_product "$plan" "$name")"
  echo "   produit : $product"

  price_month="$(create_price "$product" "$amount_month" "month" "$currency" "${plan}_monthly")"
  echo "   prix mensuel ($((amount_month / 100)) $currency) : $price_month"

  set_sql="stripe_price_id='$price_month'"
  if [ -n "$amount_annual" ]; then
    price_annual="$(create_price "$product" "$amount_annual" "year" "$currency" "${plan}_annual")"
    echo "   prix annuel  ($((amount_annual / 100)) $currency) : $price_annual"
    set_sql="$set_sql, stripe_price_id_annual='$price_annual'"
  else
    echo "   (pas de tarif annuel en base — ignoré)"
  fi

  psql_q "UPDATE plans SET $set_sql WHERE id='$plan';" >/dev/null
  echo "   ✓ identifiants écrits en base"
  echo
done

echo "✓ Terminé. Vérification :"
docker compose exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" \
  -c "SELECT id, stripe_price_id, stripe_price_id_annual FROM plans WHERE stripe_price_id IS NOT NULL ORDER BY sort_order;"

echo
echo "Rappels :"
echo "  • Le conteneur web doit avoir STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET /"
echo "    STRIPE_PUBLISHABLE_KEY dans son environnement — recréez-le après config :"
echo "      docker compose up -d --force-recreate web"
echo "  • En local, relayez les webhooks :"
echo "      stripe listen --forward-to localhost:3002/api/stripe/webhook"
echo "  • Carte de test : 4242 4242 4242 4242 (date future, CVC quelconque)."
