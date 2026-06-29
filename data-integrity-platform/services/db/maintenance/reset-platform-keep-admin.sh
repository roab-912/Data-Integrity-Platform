#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════════════
# Reset de la plateforme en conservant uniquement le(s) compte(s) administrateur,
# écritures et preuves de l'admin INCLUSES dans la suppression.
#
# Étapes :
#   1. Sauvegarde complète de la base (pg_dump horodaté).
#   2. Exécution de reset-platform-keep-admin.sql (transaction, rollback si erreur).
#   3. Suppression des fichiers de preuve sur disque (/data/proofs/client/*).
#
# Usage (depuis n'importe où) :
#   bash services/db/maintenance/reset-platform-keep-admin.sh         # demande confirmation
#   bash services/db/maintenance/reset-platform-keep-admin.sh --yes   # sans confirmation
#
# Variables : DB_SERVICE (def: db), ANCHORING_SERVICE (def: anchoring),
#             DB_USER (def: integrity), DB_NAME (def: integrity).
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLATFORM_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)"   # services/db/maintenance -> racine
SQL_FILE="$SCRIPT_DIR/reset-platform-keep-admin.sql"
BACKUP_DIR="$SCRIPT_DIR/backups"

DB_SERVICE="${DB_SERVICE:-db}"
ANCHORING_SERVICE="${ANCHORING_SERVICE:-anchoring}"
DB_USER="${DB_USER:-integrity}"
DB_NAME="${DB_NAME:-integrity}"

cd "$PLATFORM_DIR"

# ── Confirmation (sauf --yes / -y) ───────────────────────────────────────────
if [ "${1:-}" != "--yes" ] && [ "${1:-}" != "-y" ]; then
  echo "⚠️  RESET DESTRUCTIF de la plateforme :"
  echo "    • comptes NON-admin supprimés (+ abonnements/sessions/clés)"
  echo "    • TOUTES les écritures et preuves supprimées (admin inclus)"
  echo "    • seuls les comptes administrateur sont conservés (login intact)"
  printf "Tapez 'oui' pour continuer : "
  read -r ans
  [ "$ans" = "oui" ] || { echo "Annulé."; exit 1; }
fi

# ── 1) Sauvegarde ────────────────────────────────────────────────────────────
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/backup-$STAMP.sql"
echo "→ Sauvegarde de la base dans $BACKUP_FILE …"
docker compose exec -T "$DB_SERVICE" pg_dump -U "$DB_USER" -d "$DB_NAME" > "$BACKUP_FILE"
echo "  ✓ Sauvegarde OK ($(wc -c < "$BACKUP_FILE") octets)"

# ── 2) Reset SQL (transaction) ───────────────────────────────────────────────
echo "→ Exécution du reset SQL …"
docker compose exec -T "$DB_SERVICE" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 < "$SQL_FILE"

# ── 3) Fichiers de preuve sur disque ─────────────────────────────────────────
echo "→ Suppression des fichiers de preuve (/data/proofs/client/*) …"
docker compose exec -T "$ANCHORING_SERVICE" sh -c 'rm -rf /data/proofs/client/* 2>/dev/null || true; echo "  ✓ fichiers de preuve nettoyés"'

echo "✓ Reset terminé. Sauvegarde conservée : $BACKUP_FILE"
echo "  (restauration éventuelle : docker compose exec -T $DB_SERVICE psql -U $DB_USER -d $DB_NAME < \"$BACKUP_FILE\")"
