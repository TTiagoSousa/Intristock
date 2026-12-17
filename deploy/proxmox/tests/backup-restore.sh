#!/usr/bin/env bash
# O dump do backup.sh volta a repor-se: dump_db → intristock-restore (restore.sh, que usa
# o restore_db do lib.sh), contra um PostgreSQL local como o da VM (no CI, o do runner).
# Corre como root; usa uma base e um role próprios (intristock_ci), que apaga no fim.
#
#   sudo bash deploy/proxmox/tests/backup-restore.sh
set -euo pipefail

export DB_NAME="${DB_NAME:-intristock_ci}" DB_USER="${DB_USER:-intristock_ci}"
SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
PROXMOX_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=../lib.sh
. "$PROXMOX_DIR/lib.sh"

require_root

WORK="$(mktemp -d)"
FAILED=""
pg() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qtAX "$@"; }
check() { # check DESCRIÇÃO ESPERADO OBTIDO
  if [ "$2" = "$3" ]; then
    msg "ok: $1"
  else
    warn "FALHOU: $1 (esperado '$2', veio '$3')"
    FAILED=1
  fi
}
cleanup() {
  pg -c "DROP DATABASE IF EXISTS \"$DB_NAME\";" >/dev/null 2>&1 || true
  pg -c "DROP DATABASE IF EXISTS \"${DB_NAME}_before_restore\";" >/dev/null 2>&1 || true
  pg -c "DROP ROLE IF EXISTS \"$DB_USER\";" >/dev/null 2>&1 || true
  rm -f "$BACKUP_DIR"/intristock-pre-restore-*.sql.gz
  rm -rf "$WORK"
}
trap cleanup EXIT

# --- uma base com dados, do role da app, como na VM -------------------------------------
# (o que tenha ficado de uma corrida anterior sai primeiro)
pg -c "DROP DATABASE IF EXISTS \"$DB_NAME\";" >/dev/null
pg -c "DROP ROLE IF EXISTS \"$DB_USER\";" >/dev/null
pg -c "CREATE ROLE \"$DB_USER\" LOGIN;"
pg -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$DB_USER\";"
pg -d "$DB_NAME" <<SQL
CREATE TABLE "Item" (id serial PRIMARY KEY, name text NOT NULL UNIQUE, note text);
ALTER TABLE "Item" OWNER TO "$DB_USER";
INSERT INTO "Item" (name, note) VALUES ('a', 'çã €'), ('b', NULL), ('c', 'linha
com quebra');
SQL

# --- dump_db ----------------------------------------------------------------------------
dump="$WORK/intristock-ci.sql.gz"
dump_db "$dump"
check "o dump existe e passa no gzip -t" 0 "$( [ -s "$dump" ] && gzip -t "$dump"; echo $? )"
check "não fica o .tmp" "" "$(ls "$dump.tmp" 2>/dev/null || true)"

# --- depois do dump a base muda; o restore volta ao que estava ---------------------------
pg -d "$DB_NAME" -c "INSERT INTO \"Item\" (name) VALUES ('depois'); DELETE FROM \"Item\" WHERE name = 'a';"
bash "$PROXMOX_DIR/restore.sh" --yes "$dump"
check "as linhas do dump" "a,b,c" "$(pg -d "$DB_NAME" -c "SELECT string_agg(name, ',' ORDER BY name) FROM \"Item\"")"
check "o texto com acentos" "çã €" "$(pg -d "$DB_NAME" -c "SELECT note FROM \"Item\" WHERE name = 'a'")"
check "o dono da tabela é o role da app" "$DB_USER" "$(pg -d "$DB_NAME" -c "SELECT tableowner FROM pg_tables WHERE tablename = 'Item'")"
check "a sequência continua" "4" "$(pg -d "$DB_NAME" -c "SELECT nextval('\"Item_id_seq\"')")"
check "não fica a base de lado" "" "$(pg -c "SELECT datname FROM pg_database WHERE datname = '${DB_NAME}_before_restore'")"
check "ficou o dump de antes da reposição" 1 "$(find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-pre-restore-*.sql.gz' | wc -l)"

# --- um dump com um erro a meio: o ON_ERROR_STOP pára e a base de antes volta ------------
bad="$WORK/bad.sql.gz"
{ gunzip -c "$dump"; printf 'INSERT INTO "Item" (name) VALUES (%s);\nISTO NAO E SQL;\n' "'x'"; } | gzip > "$bad"
rc=0
bash "$PROXMOX_DIR/restore.sh" --yes "$bad" || rc=$?
check "o restore de um dump com erro falha" 1 "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check "a base ficou como estava" "a,b,c" "$(pg -d "$DB_NAME" -c "SELECT string_agg(name, ',' ORDER BY name) FROM \"Item\"")"

# --- um dump cortado (gzip -t falha): recusado antes de mexer em alguma coisa ------------
cut="$WORK/cut.sql.gz"
head -c "$(( $(stat -c %s "$dump") / 2 ))" "$dump" > "$cut"
safety_before="$(find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-pre-restore-*.sql.gz' | wc -l)"
sleep 1 # o dump de segurança tem a hora ao segundo no nome: um novo não se confundia
rc=0
bash "$PROXMOX_DIR/restore.sh" --yes "$cut" || rc=$?
check "um dump cortado é recusado" 1 "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check "sem novo dump de segurança" "$safety_before" "$(find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-pre-restore-*.sql.gz' | wc -l)"
check "a base continua inteira" "a,b,c" "$(pg -d "$DB_NAME" -c "SELECT string_agg(name, ',' ORDER BY name) FROM \"Item\"")"

[ -z "$FAILED" ] || die "O backup e a reposição não bateram (ver acima)."
msg "dump_db e intristock-restore: tudo certo."
