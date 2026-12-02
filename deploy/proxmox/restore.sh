#!/usr/bin/env bash
# intristock-restore — repõe a base de dados a partir de um dump do backup.sh.
#
# Uso (dentro da VM, como root):
#   intristock-restore /var/backups/intristock/intristock-<data>.sql.gz
#   intristock-restore --yes <dump>      # sem perguntar (scripts)
#
# O que faz: vê se o dump está inteiro (gzip -t), guarda um dump da base atual
# (intristock-pre-restore-<data>.sql.gz, para voltar atrás), para o backend e os workers,
# repõe numa base nova com o mesmo nome (restore_db do lib.sh, com ON_ERROR_STOP: o
# primeiro erro pára tudo e a base de antes volta) e arranca outra vez os serviços.
#
# A configuração e os documentos repõem-se à mão (ver deploy/proxmox/README.md, Backups).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

usage() { die "Uso: intristock-restore [--yes] <ficheiro.sql.gz>  (os dumps estão em $BACKUP_DIR)"; }

YES=""
DUMP=""
for arg in "$@"; do
  case "$arg" in
    -y|--yes) YES=1 ;;
    -h|--help) usage ;;
    -*) usage ;;
    *) [ -z "$DUMP" ] || usage; DUMP="$arg" ;;
  esac
done
[ -n "$DUMP" ] || usage

require_root
export LANG=C.UTF-8 LC_ALL=C.UTF-8

[ -f "$DUMP" ] && [ -s "$DUMP" ] || die "O dump $DUMP não existe ou está vazio."
DUMP="$(readlink -f "$DUMP")"
msg "A verificar o $DUMP (gzip -t)…"
gzip -t "$DUMP" || die "O $DUMP está estragado (gzip -t falhou): não se repõe."

if [ -z "$YES" ]; then
  [ -t 0 ] || die "Sem terminal para confirmar: usa --yes."
  printf 'A base %s vai ser substituída pelo %s.\nA app fica parada durante a reposição. Continuar? [s/N] ' "$DB_NAME" "$DUMP"
  read -r answer
  [[ "$answer" =~ ^[sSyY]$ ]] || die "Cancelado."
fi

# Um dump da base como está agora: se o que se repôs não era o que se queria, volta-se a
# ele com este mesmo comando
SAFETY="$(backup_db_file pre-restore "$(date +%Y%m%d-%H%M%S)")"
msg "A guardar a base atual em $SAFETY…"
dump_db "$SAFETY" || die "Não consegui guardar a base atual — nada foi mudado."

# Os serviços que estavam a correr voltam a arrancar no fim, corra bem ou mal
running=()
for unit in "$SERVICE" "${PYTHON_APPS[@]/#/${SERVICE}-}"; do
  systemctl is-active --quiet "$unit" 2>/dev/null && running+=("$unit")
done
restart_running() {
  local unit
  for unit in "${running[@]}"; do systemctl start "$unit" || warn "O $unit não arrancou: journalctl -u $unit -n 100"; done
}

msg "A parar a app…"
stop_app

rc=0
restore_db "$DUMP" || rc=$?
restart_running
if [ "${#running[@]}" -gt 0 ] && [[ " ${running[*]} " == *" $SERVICE "* ]]; then
  wait_backend || warn "O backend não respondeu depois da reposição."
fi

if [ "$rc" -ne 0 ]; then
  die "A reposição falhou: a base ficou como estava. O dump de antes está em $SAFETY."
fi
msg "Reposto. A base de antes da reposição ficou em $SAFETY (apaga-o quando já não fizer falta)."
