#!/usr/bin/env bash
# Os backups pedidos na app (Definições → Backups, só o admin). Corre como root, pela unit
# intristock-backup-task.path, quando a app escreve $BACKUP_TASKS_DIR/request:
#
#   action=create|restore|delete
#   id=<uuid do pedido>
#   name=intristock-backup-<data>.tar.gpg     (restore e delete: um dos backups da lista)
#   upload=<uuid>                             (restore: um ficheiro carregado na app)
#   by=<quem pediu>
#   passphrase=<a frase, em base64>           (create e restore)
#
# create  a instalação toda num ficheiro cifrado com a frase (gpg --symmetric, AES256):
#         a base de dados (os registos, as empresas, as transações, as ligações às APIs
#         com as definições delas e as chaves, cifradas), a configuração (/etc/intristock
#         e /etc/garage.toml: a ENCRYPTION_KEY que abre essas chaves) e os documentos (o
#         Garage). Fica em $EXPORTS_DIR, com um .json ao lado (a versão, a data, quem).
#         As velas do ClickHouse não vão: vêm outra vez das corretoras.
# restore repõe um desses ficheiros (desta instalação ou de outra): guarda antes a base e
#         a configuração (backup.sh pre-restore) e os documentos (*.before-restore), para a
#         app, repõe a base, os segredos (a ENCRYPTION_KEY, os JWT e as chaves do S3; a
#         password da base, os endereços e o resto da configuração desta VM ficam) e os
#         documentos, aplica as migrações (um backup de uma versão anterior) e arranca. Se
#         alguma coisa falha, volta tudo ao que estava. Um backup de uma versão mais nova
#         do que a instalada recusa-se.
# delete  apaga um backup da lista.
#
# O estado vai para $STATE_DIR/backup-task.json e o output para backup-task.log (a app lê
# os dois). Usa o lock das atualizações: um backup e uma atualização nunca correm juntos.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

require_root
export LANG=C.UTF-8 LC_ALL=C.UTF-8

REQUEST="$BACKUP_TASKS_DIR/request"
TASK_STATUS="$STATE_DIR/backup-task.json"
TASK_LOG="$STATE_DIR/backup-task.log"
LOCK_FILE="$STATE_DIR/update.lock"
NAME_RE='^intristock-backup-[0-9]{8}-[0-9]{6}\.tar\.gpg$'
ID_RE='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
MANIFEST_FORMAT=1

# O pedido já foi tratado (a unit .path pode disparar outra vez)
[ -e "$REQUEST" ] || [ -L "$REQUEST" ] || exit 0

# Lê-se como a app: um link para um ficheiro do sistema não se abre
raw="$(as_app head -c 8192 "$REQUEST" 2>/dev/null || true)"
rm -f "$REQUEST"

ACTION="" TASK_ID="" NAME="" UPLOAD="" BY="" PASS_B64=""
while IFS= read -r line; do
  case "$line" in
    action=*) ACTION="${line#action=}" ;;
    id=*) TASK_ID="${line#id=}" ;;
    name=*) NAME="${line#name=}" ;;
    upload=*) UPLOAD="${line#upload=}" ;;
    by=*) BY="${line#by=}" ;;
    passphrase=*) PASS_B64="${line#passphrase=}" ;;
  esac
done <<< "$raw"
unset raw
PASSPHRASE="$(printf '%s' "$PASS_B64" | base64 -d 2>/dev/null || true)"
unset PASS_B64

STARTED_AT="$(date -Is)"
STEP="start"
RESULT_FILE=""
DONE=""
WORK=""
GNUPG=""

# task_status ESTADO PASSO MENSAGEM — escrito de uma vez; a app lê-o de 2 em 2 s
task_status() {
  local finished=null
  case "$1" in success|failed) finished="$(json_str "$(date -Is)")" ;; esac
  printf '{"id":%s,"action":%s,"state":%s,"step":%s,"message":%s,"file":%s,"by":%s,"startedAt":%s,"finishedAt":%s}\n' \
    "$(json_str "$TASK_ID")" "$(json_str "$ACTION")" "$(json_str "$1")" "$(json_str "$2")" "$(json_str "$3")" \
    "$([ -n "$RESULT_FILE" ] && json_str "$RESULT_FILE" || printf null)" "$(json_str "$BY")" \
    "$(json_str "$STARTED_AT")" "$finished" > "$TASK_STATUS.tmp"
  chown root:"$APP_USER" "$TASK_STATUS.tmp"
  chmod 640 "$TASK_STATUS.tmp"
  mv -f "$TASK_STATUS.tmp" "$TASK_STATUS"
}
step() { STEP="$1"; msg "$2"; task_status running "$1" "$2"; }
fail() { task_status failed "$STEP" "$1"; DONE=1; die "$1"; }

# O pedido tem de ser um destes, senão nem se começa
[[ "$TASK_ID" =~ $ID_RE ]] || { TASK_ID=""; ACTION="${ACTION:0:16}"; task_status failed request "Pedido de backup inválido."; exit 1; }
case "$ACTION" in create|restore|delete) ;; *) task_status failed request "Pedido de backup inválido."; exit 1 ;; esac
BY="${BY:0:120}"

# O output vai também para o log que a app mostra (um por pedido)
: > "$TASK_LOG"
chown root:"$APP_USER" "$TASK_LOG"
chmod 640 "$TASK_LOG"
exec > >(tee -a "$TASK_LOG") 2>&1

exec 9>"$LOCK_FILE"
flock -n 9 || { task_status failed lock "Há uma atualização ou outro backup a correr: tenta daqui a pouco."; exit 1; }

on_exit() {
  local rc=$?
  [ -n "$WORK" ] && rm -rf "$WORK"
  [ -n "$GNUPG" ] && rm -rf "$GNUPG"
  rm -f "$EXPORTS_DIR"/.*.part 2>/dev/null || true
  if [ "$rc" -ne 0 ] && [ -z "$DONE" ]; then
    task_status failed "$STEP" "O backup falhou no passo «$STEP» (código $rc). Vê o registo." || true
  fi
}
trap on_exit EXIT

install_id() { sha256sum /etc/machine-id 2>/dev/null | cut -c1-16; }
installed_version() { rgit describe --tags --abbrev=0 --match 'v*' HEAD 2>/dev/null || true; }
manifest_value() { grep -o "\"$2\":\"[^\"]*\"" "$1" 2>/dev/null | head -1 | cut -d'"' -f4; }

# gpg com uma pasta própria e vazia (não toca no /root/.gnupg); a frase entra pelo fd 3
gpg_run() {
  [ -n "$GNUPG" ] || GNUPG="$(mktemp -d)"
  gpg --homedir "$GNUPG" --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<< "$PASSPHRASE"
}

new_work_dir() {
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  WORK="$(mktemp -d "$BACKUP_DIR/task-XXXXXX")"
  chmod 700 "$WORK"
}

# ======================================================================================
# create
# ======================================================================================
do_create() {
  [ "${#PASSPHRASE}" -ge 12 ] || fail "A frase tem de ter pelo menos 12 caracteres."
  local stamp name out snap="" garage=false db_bytes garage_bytes=0 keep
  stamp="$(date +%Y%m%d-%H%M%S)"
  name="intristock-backup-${stamp}.tar.gpg"
  out="$EXPORTS_DIR/$name"
  prepare_backup_dirs
  new_work_dir

  step space "A ver o espaço livre…"
  db_bytes="$(db_dump_bytes)"
  if [ -d "$GARAGE_DIR/data" ]; then
    garage_bytes="$(du -sb "$GARAGE_DIR/data" "$GARAGE_DIR/meta" 2>/dev/null | awk '{s += $1} END {print s + 0}')"
  fi
  # O dump fica no $BACKUP_DIR enquanto se faz o ficheiro; o ficheiro cifrado leva-o e
  # os documentos (sem comprimir)
  require_free_space "$EXPORTS_DIR" "$(( db_bytes * 2 + garage_bytes + 200 * 1024 * 1024 ))" "o backup" \
    || fail "Falta espaço no disco para o backup (a base e os documentos)."

  step database "A copiar a base de dados…"
  dump_db "$WORK/database.sql.gz" || fail "Não consegui copiar a base de dados (pg_dump)."

  step config "A copiar a configuração…"
  local config_paths=(etc/intristock)
  [ -f "$GARAGE_CONFIG" ] && config_paths+=("${GARAGE_CONFIG#/}")
  tar -czf "$WORK/config.tar.gz" -C / "${config_paths[@]}"

  local garage_paths=()
  if [ -d "$GARAGE_DIR/data" ]; then
    step documents "A preparar os documentos…"
    snap="$(garage_meta_snapshot)"
    [ -n "$snap" ] || fail "O Garage não fez o snapshot dos documentos: vê se está a correr (systemctl status garage)."
    garage=true
    # O nó (node_key, o layout…) e o snapshot da base dos metadados, mais os blocos
    while IFS= read -r file; do garage_paths+=("meta/$file"); done \
      < <(find "$GARAGE_DIR/meta" -maxdepth 1 -type f ! -name 'db.sqlite*' -printf '%f\n')
    garage_paths+=("meta/snapshots/$snap" data)
  fi

  printf '{"format":%s,"version":%s,"createdAt":%s,"by":%s,"install":%s,"garage":%s}\n' \
    "$MANIFEST_FORMAT" "$(json_str "$(installed_version)")" "$(json_str "$(date -Is)")" \
    "$(json_str "$BY")" "$(json_str "$(install_id)")" "$garage" > "$WORK/manifest.json"

  step encrypt "A juntar e a cifrar tudo…"
  local rc_tar rc_gpg tar_garage=()
  [ "${#garage_paths[@]}" -gt 0 ] && tar_garage=(-C "$GARAGE_DIR" "${garage_paths[@]}")
  set +o pipefail
  # Os documentos vão direto do Garage para o ficheiro (sem uma cópia pelo meio)
  tar -c --warning=no-file-changed -C "$WORK" manifest.json database.sql.gz config.tar.gz \
      "${tar_garage[@]}" \
    | gpg_run --symmetric --cipher-algo AES256 --compress-algo none -o "$EXPORTS_DIR/.$name.part"
  rc_tar="${PIPESTATUS[0]}" rc_gpg="${PIPESTATUS[1]}"
  set -o pipefail
  # tar 1 = um ficheiro mudou enquanto se lia (o Garage está a correr): fica bom
  [ "$rc_tar" -le 1 ] && [ "$rc_gpg" -eq 0 ] || fail "Não consegui fazer o ficheiro do backup (tar $rc_tar, gpg $rc_gpg)."

  step verify "A verificar o ficheiro…"
  set +o pipefail
  gpg_run --decrypt "$EXPORTS_DIR/.$name.part" | tar -t > /dev/null
  rc_gpg="${PIPESTATUS[0]}" rc_tar="${PIPESTATUS[1]}"
  set -o pipefail
  [ "$rc_gpg" -eq 0 ] && [ "$rc_tar" -eq 0 ] || fail "O ficheiro do backup não abre (gpg $rc_gpg, tar $rc_tar)."

  chown root:"$APP_USER" "$EXPORTS_DIR/.$name.part"
  chmod 640 "$EXPORTS_DIR/.$name.part"
  mv -f "$EXPORTS_DIR/.$name.part" "$out"
  # O que a lista mostra (o manifesto vai cifrado lá dentro)
  printf '{"name":%s,"format":%s,"version":%s,"createdAt":%s,"by":%s,"install":%s,"garage":%s,"size":%s}\n' \
    "$(json_str "$name")" "$MANIFEST_FORMAT" "$(json_str "$(installed_version)")" "$(json_str "$(date -Is)")" \
    "$(json_str "$BY")" "$(json_str "$(install_id)")" "$garage" "$(stat -c %s "$out")" > "$out.json"
  chown root:"$APP_USER" "$out.json"
  chmod 640 "$out.json"
  RESULT_FILE="$name"

  # Os mais antigos saem (BACKUP_EXPORT_KEEP, por omissão 5)
  keep="$( [ -f "$BACKUP_ENV" ] && env_value "$BACKUP_ENV" BACKUP_EXPORT_KEEP || true)"
  [[ "$keep" =~ ^[0-9]+$ ]] && [ "$keep" -ge 1 ] || keep=5
  find "$EXPORTS_DIR" -maxdepth 1 -name 'intristock-backup-*.tar.gpg' -printf '%f\n' | sort -r | awk -v k="$keep" 'NR > k' \
    | while read -r old; do rm -f "$EXPORTS_DIR/$old" "$EXPORTS_DIR/$old.json"; done

  DONE=1
  task_status success "done" "Backup feito: $name ($(du -h "$out" | cut -f1))."
  msg "Backup em $out."
}

# ======================================================================================
# restore
# ======================================================================================
PRE_DUMP=""
ENV_BEFORE=""
GARAGE_TOML_BEFORE=""
GARAGE_MOVED=""
RUNNING_BEFORE=""

rollback_restore() {
  warn "A voltar ao que estava antes da reposição…"
  stop_app
  if [ -n "$PRE_DUMP" ] && [ -f "$PRE_DUMP" ]; then
    restore_db "$PRE_DUMP" || warn "A base de antes não voltou: repõe-na com intristock-restore $PRE_DUMP"
  fi
  [ -n "$ENV_BEFORE" ] && [ -f "$ENV_BEFORE" ] && cat "$ENV_BEFORE" > "$BACKEND_ENV"
  if [ -n "$GARAGE_TOML_BEFORE" ] && [ -f "$GARAGE_TOML_BEFORE" ]; then
    cat "$GARAGE_TOML_BEFORE" > "$GARAGE_CONFIG"
  fi
  if [ -n "$GARAGE_MOVED" ]; then
    systemctl stop garage 2>/dev/null || true
    rm -rf "$GARAGE_DIR/meta" "$GARAGE_DIR/data"
    mv "$GARAGE_DIR/meta.before-restore" "$GARAGE_DIR/meta"
    mv "$GARAGE_DIR/data.before-restore" "$GARAGE_DIR/data"
    chown -R garage:garage "$GARAGE_DIR"
  fi
  systemctl start garage 2>/dev/null || true
  [ -n "$RUNNING_BEFORE" ] && { restart_backend || true; }
}

# O que corre a seguir já mexeu na instalação: uma falha volta tudo atrás
restore_step() { # restore_step FUNÇÃO MENSAGEM-DE-ERRO
  "$1" && return 0
  rollback_restore
  fail "$2 Ficou tudo como estava."
}

read_source() {
  if [ -n "$UPLOAD" ]; then
    as_app cat "$BACKUP_TASKS_DIR/uploads/$UPLOAD.tar.gpg"
  else
    cat "$EXPORTS_DIR/$NAME"
  fi
}

restore_garage() {
  local snapdir snapfile
  systemctl stop garage || return 1
  rm -rf "$GARAGE_DIR/meta.before-restore" "$GARAGE_DIR/data.before-restore"
  mkdir -p "$GARAGE_DIR/meta" "$GARAGE_DIR/data" || return 1
  mv "$GARAGE_DIR/meta" "$GARAGE_DIR/meta.before-restore" || return 1
  GARAGE_MOVED=1
  # O rollback volta a pôr os dois: o data tem de estar do lado de lá também
  mv "$GARAGE_DIR/data" "$GARAGE_DIR/data.before-restore" || { mkdir -p "$GARAGE_DIR/data.before-restore"; return 1; }
  mkdir -p "$GARAGE_DIR/meta" || return 1
  find "$WORK/meta" -maxdepth 1 -type f -exec cp -p {} "$GARAGE_DIR/meta/" \; || return 1
  snapdir="$(find "$WORK/meta/snapshots" -mindepth 1 -maxdepth 1 -type d | head -1)"
  [ -n "$snapdir" ] || { warn "O backup não tem o snapshot dos metadados do Garage."; return 1; }
  snapfile="$snapdir/db.sqlite"
  [ -f "$snapfile" ] || snapfile="$(find "$snapdir" -maxdepth 1 -type f | head -1)"
  [ -n "$snapfile" ] && [ -f "$snapfile" ] || { warn "O snapshot do Garage está vazio."; return 1; }
  cp "$snapfile" "$GARAGE_DIR/meta/db.sqlite" || return 1
  mv "$WORK/data" "$GARAGE_DIR/data" || return 1
  if [ -f "$WORK/config/${GARAGE_CONFIG#/}" ]; then
    cat "$WORK/config/${GARAGE_CONFIG#/}" > "$GARAGE_CONFIG"
    chown root:garage "$GARAGE_CONFIG"
    chmod 640 "$GARAGE_CONFIG"
  fi
  chown -R garage:garage "$GARAGE_DIR" || return 1
  systemctl start garage || return 1
  for _ in $(seq 1 30); do
    garage status >/dev/null 2>&1 && return 0
    sleep 1
  done
  warn "O Garage não arrancou com os documentos do backup."
  return 1
}

restore_secrets() {
  local bundle_env="$WORK/config/${BACKEND_ENV#/}" key value keys=(ENCRYPTION_KEY)
  [ -f "$bundle_env" ] || { warn "O backup não tem o backend.env."; return 1; }
  [ -n "$(env_value "$bundle_env" ENCRYPTION_KEY)" ] || { warn "O backup não tem a ENCRYPTION_KEY."; return 1; }
  while IFS= read -r key; do keys+=("$key"); done < <(grep -o '^JWT_[A-Z0-9_]*' "$bundle_env" || true)
  # As chaves do S3 só com os documentos do backup (são as do Garage dele)
  [ "$HAS_GARAGE" = true ] && keys+=(S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY)
  for key in "${keys[@]}"; do
    value="$(env_value "$bundle_env" "$key")"
    [ -n "$value" ] && set_env_value "$BACKEND_ENV" "$key" "$value"
  done
  return 0
}

restore_database() { restore_db "$WORK/database.sql.gz"; }

# Um backup de outra instalação: o ClickHouse daqui não tem as velas de lá. Os meses
# saem da lista e o downloader volta a buscá-los quando uma simulação os pedir.
forget_candles() {
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qtAc 'DELETE FROM "MarketDataMonth";' -d "$DB_NAME" >/dev/null
}

start_app() { restart_backend; }

HAS_GARAGE=false

do_restore() {
  local size version installed origin created
  if [ -n "$UPLOAD" ]; then
    [[ "$UPLOAD" =~ $ID_RE ]] || fail "Pedido de backup inválido."
    as_app test -f "$BACKUP_TASKS_DIR/uploads/$UPLOAD.tar.gpg" || fail "O ficheiro carregado já não existe: carrega-o outra vez."
    size="$(as_app stat -c %s "$BACKUP_TASKS_DIR/uploads/$UPLOAD.tar.gpg")"
  else
    [[ "$NAME" =~ $NAME_RE ]] || fail "Pedido de backup inválido."
    [ -f "$EXPORTS_DIR/$NAME" ] || fail "O backup $NAME já não existe."
    size="$(stat -c %s "$EXPORTS_DIR/$NAME")"
  fi
  [ -n "$PASSPHRASE" ] || fail "Falta a frase do backup."
  new_work_dir

  step space "A ver o espaço livre…"
  # O ficheiro aberto, mais a base e a configuração de agora
  require_free_space "$BACKUP_DIR" "$(( size + $(db_dump_bytes) + 200 * 1024 * 1024 ))" "abrir o backup" \
    || fail "Falta espaço no disco para abrir o backup."

  step decrypt "A abrir o backup…"
  local rc_src rc_gpg rc_tar
  set +o pipefail
  read_source | gpg_run --decrypt | tar -x --no-same-owner -C "$WORK"
  rc_src="${PIPESTATUS[0]}" rc_gpg="${PIPESTATUS[1]}" rc_tar="${PIPESTATUS[2]}"
  set -o pipefail
  [ "$rc_gpg" -eq 0 ] || fail "A frase não abre este backup (ou o ficheiro está estragado)."
  [ "$rc_src" -eq 0 ] && [ "$rc_tar" -eq 0 ] || fail "O backup está estragado (não se lê até ao fim)."

  step check "A verificar o backup…"
  # Nada de links: o que se copia a seguir tem de ser o que vinha no ficheiro
  [ -z "$(find "$WORK" -type l -print -quit)" ] || fail "O backup tem links simbólicos: não se repõe."
  [ -f "$WORK/manifest.json" ] && [ -f "$WORK/database.sql.gz" ] && [ -f "$WORK/config.tar.gz" ] \
    || fail "Isto não é um backup do IntriStock (falta o manifesto, a base ou a configuração)."
  [ "$(grep -o '"format":[0-9]*' "$WORK/manifest.json" | cut -d: -f2)" = "$MANIFEST_FORMAT" ] \
    || fail "O formato deste backup não se conhece nesta versão."
  version="$(manifest_value "$WORK/manifest.json" version)"
  installed="$(installed_version)"
  created="$(manifest_value "$WORK/manifest.json" createdAt)"
  origin="$(manifest_value "$WORK/manifest.json" install)"
  if [ -n "$version" ] && [ -n "$installed" ] && [ "$version" != "$installed" ] \
      && [ "$(printf '%s\n%s\n' "$version" "$installed" | sort -V | tail -1)" = "$version" ]; then
    fail "O backup é da $version, mais nova do que a instalada ($installed): atualiza primeiro."
  fi
  gzip -t "$WORK/database.sql.gz" || fail "A base de dados do backup está estragada."
  mkdir -p "$WORK/config"
  tar -xzf "$WORK/config.tar.gz" --no-same-owner -C "$WORK/config"
  [ -z "$(find "$WORK/config" -type l -print -quit)" ] || fail "A configuração do backup tem links simbólicos: não se repõe."
  grep -q '"garage":true' "$WORK/manifest.json" && HAS_GARAGE=true
  if [ "$HAS_GARAGE" = true ] && { [ ! -d "$WORK/data" ] || [ ! -d "$WORK/meta" ]; }; then
    fail "O backup diz que tem os documentos mas não os tem."
  fi

  step safety "A guardar o estado de agora…"
  local stamp
  stamp="$(date +%Y%m%d-%H%M%S)"
  BACKUP_STAMP="$stamp" bash "$SCRIPT_DIR/backup.sh" pre-restore || fail "Não consegui guardar a base e a configuração de agora: nada foi mudado."
  PRE_DUMP="$(backup_db_file pre-restore "$stamp")"
  ENV_BEFORE="$WORK/backend.env.before"
  cp -p "$BACKEND_ENV" "$ENV_BEFORE"
  if [ -f "$GARAGE_CONFIG" ]; then
    GARAGE_TOML_BEFORE="$WORK/garage.toml.before"
    cp -p "$GARAGE_CONFIG" "$GARAGE_TOML_BEFORE"
  fi

  step stop "A parar a app…"
  systemctl is-active --quiet "$SERVICE" && RUNNING_BEFORE=1
  stop_app

  step database "A repor a base de dados…"
  restore_step restore_database "A base de dados do backup não entrou."

  step config "A repor as chaves…"
  restore_step restore_secrets "As chaves do backup não entraram."

  if [ "$HAS_GARAGE" = true ]; then
    step documents "A repor os documentos…"
    restore_step restore_garage "Os documentos do backup não entraram."
  fi

  step migrate "A aplicar as migrações…"
  restore_step migrate_db "As migrações falharam na base do backup."

  if [ -n "$origin" ] && [ "$origin" != "$(install_id)" ]; then
    step candles "A preparar as velas (o backup é de outra instalação)…"
    restore_step forget_candles "Não consegui limpar a lista das velas."
  fi

  step start "A arrancar a app…"
  restore_step start_app "A app não arrancou com o backup."

  [ -n "$UPLOAD" ] && as_app rm -f "$BACKUP_TASKS_DIR/uploads/$UPLOAD.tar.gpg"
  DONE=1
  task_status success "done" "Reposto o backup de ${created:-data desconhecida}${version:+ ($version)}. Os documentos de antes ficaram em $GARAGE_DIR/*.before-restore e a base em $PRE_DUMP."
  msg "Reposto. A base de antes ficou em $PRE_DUMP."
}

# ======================================================================================
# delete
# ======================================================================================
do_delete() {
  step delete "A apagar o backup…"
  [[ "$NAME" =~ $NAME_RE ]] || fail "Pedido de backup inválido."
  rm -f "$EXPORTS_DIR/$NAME" "$EXPORTS_DIR/$NAME.json"
  DONE=1
  task_status success "done" "Backup apagado: $NAME."
}

task_status running start "A começar…"
case "$ACTION" in
  create) do_create ;;
  restore) do_restore ;;
  delete) do_delete ;;
esac
