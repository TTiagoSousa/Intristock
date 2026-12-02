#!/usr/bin/env bash
# Backup do IntriStock em /var/backups/intristock (só root). Corre pelo cron todos os
# dias às 03:30 (/etc/cron.d/intristock-backup); pode correr-se à mão.
#
#   intristock-<data>.sql.gz           a base de dados (pg_dump)
#   intristock-config-<data>.tar.gz    /etc/intristock e /etc/garage.toml: a ENCRYPTION_KEY,
#                                      os segredos JWT, as chaves do S3 — sem eles o dump
#                                      não chega para repor a app
#   intristock-garage-<data>.tar       os documentos (faturas, comprovativos): um snapshot
#                                      dos metadados do Garage e os blocos
#
# Guardam-se BACKUP_KEEP_DAYS dias (14) e os documentos BACKUP_GARAGE_KEEP_DAYS (3), que
# são maiores. Com BACKUP_COPY_DIR (uma pasta fora do disco da VM: NFS, SMB, um disco
# montado) cada backup diário é copiado também para lá. Com BACKUP_COPY_PASSPHRASE_FILE
# (um ficheiro só do root com uma frase), a configuração vai para lá cifrada
# (intristock-config-<data>.tar.gz.gpg, gpg --symmetric AES256); sem ele vai em claro e o
# backup avisa (no log e no backup.json). Estão todos no /etc/intristock/backup.env
# (intristock-config).
#
# Com um rótulo (backup.sh pre-v1.4.0 — o que o update.sh faz antes das migrações) só a
# base de dados e a configuração, sem cópia externa.
#
# Antes de cada parte vê-se o espaço livre (df), e o dump só fica com o nome final
# depois do gzip -t.
#
# Uma falha sai com erro e fica escrita no log do cron (/var/log/intristock-backup.log),
# no journal (journalctl -t intristock-backup) e em /var/lib/intristock-state/backup.json.
# O backup.json guarda também o último backup diário bom (lastOkAt): o backend avisa os
# admins quando passa de 26 h.
#
# Repor a base de dados (para a app, guarda um dump da base atual e repõe numa base nova;
# se falhar, fica a de antes):
#   intristock-restore /var/backups/intristock/<ficheiro>.sql.gz
# Repor a configuração:  tar -xzf <ficheiro>-config-….tar.gz -C /
#   (a cópia cifrada: gpg -d <ficheiro>-config-….tar.gz.gpg | tar -xz -C /)
# Repor os documentos (com o Garage parado: systemctl stop garage):
#   tar -xf <ficheiro>-garage-….tar -C /var/lib/garage
#   o snapshot dos metadados fica em meta/snapshots/<data>: copia-o por cima de
#   meta/db.sqlite e chown -R garage:garage /var/lib/garage
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

require_root

LABEL="${1:-}"
STAMP="${BACKUP_STAMP:-$(date +%Y%m%d-%H%M%S)}"
SAFE_LABEL="$(printf '%s' "$LABEL" | tr -c 'A-Za-z0-9._-' '_')"
PREFIX="${SAFE_LABEL:+$SAFE_LABEL-}"

setting() { # setting CHAVE OMISSÃO — do backup.env, ou a omissão
  local value=""
  [ -f "$BACKUP_ENV" ] && value="$(env_value "$BACKUP_ENV" "$1")"
  printf '%s' "${value:-$2}"
}
KEEP_DAYS="${KEEP_DAYS:-$(setting BACKUP_KEEP_DAYS 14)}"
GARAGE_KEEP_DAYS="${GARAGE_KEEP_DAYS:-$(setting BACKUP_GARAGE_KEEP_DAYS 3)}"
COPY_DIR="$(setting BACKUP_COPY_DIR "")"
COPY_PASSPHRASE_FILE="$(setting BACKUP_COPY_PASSPHRASE_FILE "")"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] || die "BACKUP_KEEP_DAYS tem de ser um número de dias (está '$KEEP_DAYS')."
[[ "$GARAGE_KEEP_DAYS" =~ ^[0-9]+$ ]] || die "BACKUP_GARAGE_KEEP_DAYS tem de ser um número de dias (está '$GARAGE_KEEP_DAYS')."

CURRENT=""
FILES=()
WARNING=""

# O último backup diário que correu bem, do backup.json anterior (um backup com rótulo ou
# que falha não o muda)
previous_ok_at() {
  [ -f "$STATE_DIR/backup.json" ] || return 0
  grep -o '"lastOkAt":"[^"]*"' "$STATE_DIR/backup.json" 2>/dev/null | head -1 | cut -d'"' -f4 || true
}

# O resultado do último backup, para quem o quiser mostrar (a app lê-o: backup_failed e,
# pelo lastOkAt, backup_stale)
backup_status() { # backup_status ok|failed MENSAGEM
  [ -d "$STATE_DIR" ] || return 0
  local list="" f now last_ok
  now="$(date -Is)"
  last_ok="$(previous_ok_at)"
  if [ "$1" = ok ] && [ -z "$LABEL" ]; then last_ok="$now"; fi
  for f in "${FILES[@]}"; do list+="${list:+,}$(json_str "$f")"; done
  printf '{"state":%s,"label":%s,"at":%s,"lastOkAt":%s,"message":%s,"warning":%s,"files":[%s]}\n' \
    "$(json_str "$1")" "$(json_str "$LABEL")" "$(json_str "$now")" \
    "$([ -n "$last_ok" ] && json_str "$last_ok" || printf null)" "$(json_str "$2")" \
    "$([ -n "$WARNING" ] && json_str "$WARNING" || printf null)" "$list" \
    > "$STATE_DIR/backup.json.tmp"
  chown root:"$APP_USER" "$STATE_DIR/backup.json.tmp" 2>/dev/null || true
  chmod 640 "$STATE_DIR/backup.json.tmp"
  mv -f "$STATE_DIR/backup.json.tmp" "$STATE_DIR/backup.json"
}

on_exit() {
  local rc=$?
  rm -f "$BACKUP_DIR"/*.tmp 2>/dev/null || true
  [ "$rc" -ne 0 ] || return 0
  local text="O backup do IntriStock${LABEL:+ ($LABEL)} falhou em: ${CURRENT:-início} (código $rc). Vê /var/log/intristock-backup.log."
  printf '\033[1;31mxx\033[0m %s\n' "$text" >&2
  logger -t intristock-backup -p user.err "$text" 2>/dev/null || true
  backup_status failed "$text" || true
}
trap on_exit EXIT

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# --- base de dados ---------------------------------------------------------------------
CURRENT="base de dados"
db_file="$(backup_db_file "$LABEL" "$STAMP")"
# dump_db vê o espaço livre antes e o gzip -t depois
dump_db "$db_file"
FILES+=("$db_file")

# --- configuração ----------------------------------------------------------------------
CURRENT="configuração"
config_file="$BACKUP_DIR/intristock-config-${PREFIX}${STAMP}.tar.gz"
config_paths=(etc/intristock)
[ -f "$GARAGE_CONFIG" ] && config_paths+=("${GARAGE_CONFIG#/}")
tar -czf "$config_file.tmp" -C / "${config_paths[@]}"
chmod 600 "$config_file.tmp"
mv -f "$config_file.tmp" "$config_file"
FILES+=("$config_file")

# --- documentos (Garage) — só no backup diário ----------------------------------------
# Um snapshot dos metadados (o sqlite do Garage não se copia a meio de uma escrita) e os
# blocos tal como estão: são imutáveis, e um que apareça depois do snapshot só sobra.
garage_backup() {
  local out="$BACKUP_DIR/intristock-garage-${STAMP}.tar" snaps="$GARAGE_DIR/meta/snapshots" snap="" rc=0
  if garage meta snapshot >/dev/null 2>&1; then
    snap="$(find "$snaps" -mindepth 1 -maxdepth 1 -printf '%T@ %f\n' 2>/dev/null | sort -rn | awk 'NR==1 {print $2}' || true)"
  fi
  if [ -n "$snap" ]; then
    tar -cf "$out.tmp" --warning=no-file-changed -C "$GARAGE_DIR" "meta/snapshots/$snap" data || rc=$?
    # O Garage pode não apagar os snapshots pedidos à mão: ficam os dois mais recentes
    find "$snaps" -mindepth 1 -maxdepth 1 -printf '%T@ %f\n' | sort -rn | awk 'NR>2 {print $2}' \
      | while read -r old; do rm -rf "${snaps:?}/$old"; done || true
  else
    warn "O Garage não fez o snapshot dos metadados — vai a pasta meta como está (pode não ficar consistente)."
    tar -cf "$out.tmp" --warning=no-file-changed -C "$GARAGE_DIR" meta data || rc=$?
  fi
  # 1 = um ficheiro mudou enquanto se lia (o Garage está a correr): o tar fica bom
  [ "$rc" -le 1 ] || return "$rc"
  chmod 600 "$out.tmp"
  mv -f "$out.tmp" "$out"
  FILES+=("$out")
}

if [ -z "$LABEL" ] && [ -d "$GARAGE_DIR/data" ]; then
  CURRENT="documentos (Garage)"
  # O tar não é comprimido: o tamanho dos blocos e dos metadados, mais 100 MB de folga
  garage_bytes="$(du -sb "$GARAGE_DIR/data" "$GARAGE_DIR/meta" 2>/dev/null | awk '{s += $1} END {print s + 0}')"
  require_free_space "$BACKUP_DIR" "$(( garage_bytes + 100 * 1024 * 1024 ))" "a cópia dos documentos" \
    || die "Falta espaço em $BACKUP_DIR para a cópia dos documentos."
  garage_backup
fi

# --- limpeza ---------------------------------------------------------------------------
CURRENT="limpeza dos antigos"
find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-config-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'intristock-garage-*.tar' -mtime +"$GARAGE_KEEP_DAYS" -delete

# --- cópia externa ---------------------------------------------------------------------
if [ -z "$LABEL" ] && [ -n "$COPY_DIR" ]; then
  CURRENT="cópia para $COPY_DIR"
  # Uma pasta que não existe é quase sempre um disco que não montou: falha, para se ver
  [ -d "$COPY_DIR" ] && [ -w "$COPY_DIR" ] \
    || die "A pasta da cópia externa ($COPY_DIR) não existe ou não se pode escrever — o disco está montado?"
  # Uma frase escolhida mas que não se lê é um erro (não se copia em claro sem querer)
  if [ -n "$COPY_PASSPHRASE_FILE" ]; then
    [ -f "$COPY_PASSPHRASE_FILE" ] && [ -s "$COPY_PASSPHRASE_FILE" ] \
      || die "O BACKUP_COPY_PASSPHRASE_FILE ($COPY_PASSPHRASE_FILE) não existe ou está vazio."
    if [ -n "$(find "$COPY_PASSPHRASE_FILE" -perm /077 2>/dev/null)" ]; then
      warn "O $COPY_PASSPHRASE_FILE pode ser lido por outros utilizadores: chmod 600 $COPY_PASSPHRASE_FILE"
    fi
  else
    WARNING="A configuração (ENCRYPTION_KEY, segredos JWT, chaves do S3) foi copiada em claro para $COPY_DIR: põe uma frase no BACKUP_COPY_PASSPHRASE_FILE (intristock-config backup) para a cifrar."
    warn "$WARNING"
    logger -t intristock-backup -p user.warning "$WARNING" 2>/dev/null || true
  fi
  copy_bytes=0
  for f in "${FILES[@]}"; do copy_bytes=$(( copy_bytes + $(stat -c %s "$f") )); done
  require_free_space "$COPY_DIR" "$(( copy_bytes + 50 * 1024 * 1024 ))" "a cópia externa" \
    || die "Falta espaço em $COPY_DIR para a cópia externa."
  for f in "${FILES[@]}"; do
    name="$(basename "$f")"
    if [ "$f" = "$config_file" ] && [ -n "$COPY_PASSPHRASE_FILE" ]; then
      # gpg com uma pasta própria e vazia: não toca no /root/.gnupg
      gnupg="$(mktemp -d)"
      gpg --homedir "$gnupg" --batch --yes --quiet --pinentry-mode loopback \
        --passphrase-file "$COPY_PASSPHRASE_FILE" --symmetric --cipher-algo AES256 \
        -o "$COPY_DIR/.$name.gpg.part" "$f" || { rm -rf "$gnupg"; die "Não consegui cifrar a configuração (gpg)."; }
      rm -rf "$gnupg"
      mv -f "$COPY_DIR/.$name.gpg.part" "$COPY_DIR/$name.gpg"
      continue
    fi
    cp "$f" "$COPY_DIR/.$name.part"
    mv -f "$COPY_DIR/.$name.part" "$COPY_DIR/$name"
  done
  find "$COPY_DIR" -maxdepth 1 \( -name 'intristock-*.sql.gz' -o -name 'intristock-config-*.tar.gz' -o -name 'intristock-config-*.tar.gz.gpg' \) -mtime +"$KEEP_DAYS" -delete
  find "$COPY_DIR" -maxdepth 1 -name 'intristock-garage-*.tar' -mtime +"$GARAGE_KEEP_DAYS" -delete
  msg "Cópia em $COPY_DIR."
fi

CURRENT=""
for f in "${FILES[@]}"; do msg "Backup: $f ($(du -h "$f" | cut -f1))"; done
backup_status ok "Backup feito${LABEL:+ ($LABEL)}: ${#FILES[@]} ficheiro(s).${WARNING:+ Aviso: $WARNING}"
