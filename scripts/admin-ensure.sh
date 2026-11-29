#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Fútbol Digibyte Perú — Alta, Recuperación Idempotente y Respaldo Super Admin
# Uso:
#   ./scripts/admin-ensure.sh           -> Crea o recupera la cuenta SUPER_ADMIN
#   ./scripts/admin-ensure.sh --backup  -> Respalda tablas críticas en backups/
# ==============================================================================

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${REPO_ROOT}/backend/.env"
BACKUP_DIR="${REPO_ROOT}/backups"
MODE="${1:-ensure}"

if [[ "${MODE}" != "ensure" && "${MODE}" != "--backup" && "${MODE}" != "-h" && "${MODE}" != "--help" ]]; then
  echo "[ERROR] Opción no reconocida: ${MODE}" >&2
  echo "Uso: ./scripts/admin-ensure.sh [--backup]" >&2
  exit 1
fi

if [[ "${MODE}" == "-h" || "${MODE}" == "--help" ]]; then
  echo "Uso:"
  echo "  ./scripts/admin-ensure.sh           Crea o restaura la cuenta SUPER_ADMIN desde backend/.env"
  echo "  ./scripts/admin-ensure.sh --backup  Genera volcado SQL de tablas críticas en backups/"
  exit 0
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] No se encontró ${ENV_FILE}. Configura primero el entorno local." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "[ERROR] DATABASE_URL no está definida en backend/.env" >&2
  exit 1
fi

check_postgres() {
  if command -v pg_isready >/dev/null 2>&1; then
    pg_isready -d "${DATABASE_URL}" -t 2 >/dev/null 2>&1
    return $?
  fi

  local host_port host port
  host_port="$(printf '%s' "${DATABASE_URL}" | sed -E 's|^[^@]+@([^/?]+).*|\1|')"
  host="${host_port%%:*}"
  port="${host_port##*:}"
  if [[ -z "${host}" || "${host}" == "${port}" ]]; then
    port="5432"
  fi
  timeout 2 bash -c "</dev/tcp/${host}/${port}" >/dev/null 2>&1
}

if ! check_postgres; then
  echo "[AVISO] PostgreSQL no responde actualmente en DATABASE_URL (timeout 2s)." >&2
  echo "        Inicia la base de datos local y vuelve a ejecutar ./scripts/admin-ensure.sh" >&2
  exit 2
fi

if [[ "${MODE}" == "--backup" ]]; then
  if ! command -v pg_dump >/dev/null 2>&1; then
    echo "[ERROR] pg_dump no está instalado en el sistema para generar el respaldo." >&2
    exit 1
  fi

  mkdir -p "${BACKUP_DIR}"
  TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
  BACKUP_FILE="${BACKUP_DIR}/admin-backup-${TIMESTAMP}.sql"
  umask 077

  PGCONNECT_TIMEOUT=3 pg_dump "${DATABASE_URL}" \
    --no-owner \
    --no-privileges \
    --table=public.usuarios \
    --table=public.planes_suscripcion \
    --table=public.complejos \
    --table=public.suscripciones_historial \
    > "${BACKUP_FILE}"

  echo "[OK] Respaldo crítico generado en: ${BACKUP_FILE}"
  exit 0
fi

if [[ -z "${BOOTSTRAP_ADMIN_EMAIL:-}" || -z "${BOOTSTRAP_ADMIN_PASSWORD:-}" || -z "${BOOTSTRAP_ADMIN_NOMBRE:-}" ]]; then
  echo "[ERROR] Define BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD y BOOTSTRAP_ADMIN_NOMBRE en backend/.env" >&2
  exit 1
fi

cd "${REPO_ROOT}/backend"
PGCONNECT_TIMEOUT=3 go run ./cmd/api -seed-admin
echo "[OK] Cuenta SUPER_ADMIN verificada/recuperada correctamente."
