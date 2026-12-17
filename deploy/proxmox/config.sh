#!/usr/bin/env bash
# intristock-config — a configuração do backend, do frontend e dos backups num só sítio.
#
#   intristock-config              menu: ↑/↓ escolhe, Enter edita, "Guardar" aplica
#   intristock-config backend      abre o backend.env inteiro no nano
#   intristock-config frontend     abre o frontend.env inteiro no nano
#   intristock-config backup       abre o backup.env inteiro no nano (cópia externa, dias)
#
# O backend só lê o ambiente ao arrancar: guardar reinicia-o. O frontend só o lê no
# build: guardar volta a compilar e a publicar o site. O backup.env conta no próximo
# backup.
#
# A base de dados, os segredos JWT e a ENCRYPTION_KEY não aparecem no menu: mudá-los
# por engano tirava toda a gente da sessão ou deixava as chaves das APIs ilegíveis.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"

require_root
[ -f "$BACKEND_ENV" ] || die "Falta $BACKEND_ENV — corre primeiro o install.sh."
export LANG=C.UTF-8 LC_ALL=C.UTF-8 PATH="/usr/local/bin:$PATH"
ensure_backup_env

ok() { printf '\033[1;32m ✓\033[0m %s\n' "$*"; }

file_of() {
  case "$1" in
    frontend) echo "$FRONTEND_ENV" ;;
    backup) echo "$BACKUP_ENV" ;;
    *) echo "$BACKEND_ENV" ;;
  esac
}

apply_frontend() {
  msg "O frontend só lê a configuração no build — a compilar e a publicar…"
  build_frontend && publish_frontend && ok "Frontend publicado com a configuração nova."
}

# --- modo ficheiro inteiro -------------------------------------------------------------

raw_edit() { # raw_edit backend|frontend|backup
  local which="$1" file
  file="$(file_of "$which")"
  cp -p "$file" "$file.bak"
  ${EDITOR:-nano} "$file"
  if cmp -s "$file" "$file.bak"; then msg "Sem alterações."; exit 0; fi

  if [ "$which" = backend ] && [ "$(env_value "$file" ENCRYPTION_KEY)" != "$(env_value "$file.bak" ENCRYPTION_KEY)" ]; then
    cp -p "$file.bak" "$file"
    die "A ENCRYPTION_KEY não pode mudar — o ficheiro anterior foi reposto. As chaves das APIs guardadas deixavam de abrir."
  fi

  case "$which" in
    frontend) apply_frontend ;;
    backup) ok "Guardado: conta no próximo backup." ;;
    *) restart_backend && ok "Configuração aplicada, backend reiniciado." ;;
  esac
  exit 0
}

case "${1:-}" in
  backend|--raw) raw_edit backend ;;
  frontend) raw_edit frontend ;;
  backup) raw_edit backup ;;
esac
command -v whiptail >/dev/null || raw_edit backend

# --- o que aparece no menu -------------------------------------------------------------

# FICHEIRO|CHAVE|descrição|tipo — tipo: url, secret, path (pasta), file, number ou text
SETTINGS=(
  "backend|FRONTEND_URL|Endereço por onde se abre a app, ex. https://intristock.exemplo.pt (CORS).|url"
  "backend|TZ|Fuso horário do servidor, ex. Europe/Lisbon.|text"
  "backend|S3_ENDPOINT|Storage dos documentos. Por omissão o Garage desta VM: http://127.0.0.1:3900|url"
  "backend|S3_BUCKET|Bucket dos documentos.|text"
  "backend|S3_REGION|Região do storage (no Garage: garage).|text"
  "backend|S3_ACCESS_KEY|Chave de acesso ao storage.|text"
  "backend|S3_SECRET_KEY|Segredo do storage.|secret"
  "frontend|VITE_API_URL|Onde o site chama a API. Por omissão /api (o nginx desta VM).|text"
  "backup|BACKUP_COPY_DIR|Cópia de cada backup diário para fora do disco da VM: uma pasta já montada (NFS, SMB, um disco), ex. /mnt/backups. Em branco, só em /var/backups/intristock.|path"
  "backup|BACKUP_COPY_PASSPHRASE_FILE|Ficheiro (só root, chmod 600) com a frase que cifra a configuração copiada para o BACKUP_COPY_DIR (leva a ENCRYPTION_KEY). Em branco, vai em claro e o backup avisa.|file"
  "backup|BACKUP_KEEP_DAYS|Dias que se guardam os backups da base de dados e da configuração (em branco: 14).|number"
  "backup|BACKUP_GARAGE_KEEP_DAYS|Dias que se guardam os backups dos documentos, que são maiores (em branco: 3).|number"
)


declare -A CURRENT=() PENDING=()
for entry in "${SETTINGS[@]}"; do
  IFS='|' read -r where key _ _ <<<"$entry"
  CURRENT[$key]="$(env_value "$(file_of "$where")" "$key")"
done

value_of() { if [ -n "${PENDING[$1]+x}" ]; then printf '%s' "${PENDING[$1]}"; else printf '%s' "${CURRENT[$1]}"; fi; }

shown() { # como um valor aparece na lista
  local value="$1" kind="$2"
  if [ -z "$value" ]; then echo "(vazio)"; return; fi
  if [ "$kind" = secret ]; then
    if [ "${#value}" -gt 10 ]; then echo "${value:0:4}…${value: -4}"; else echo "(definido)"; fi
    return
  fi
  if [ "${#value}" -gt 50 ]; then echo "${value:0:47}…"; else echo "$value"; fi
}

BACKTITLE="IntriStock · configuração"
wt() { whiptail --backtitle "$BACKTITLE" "$@" 3>&1 1>&2 2>&3; }
TERM_COLS="$(tput cols 2>/dev/null || echo 80)"
TERM_ROWS="$(tput lines 2>/dev/null || echo 24)"
W=$(( TERM_COLS - 4 < 96 ? TERM_COLS - 4 : 96 ))
H() { local h="$1" max=$(( TERM_ROWS - 3 )); [ "$h" -le "$max" ] || h="$max"; echo "$h"; }

valid_url() { [[ "$1" =~ ^https?://[^/[:space:]]+(/[^[:space:]]*)?$ ]]; }

stage() { # stage CHAVE VALOR — guarda a alteração, ou esquece-a se voltou ao valor gravado
  if [ "$2" = "${CURRENT[$1]}" ]; then unset "PENDING[$1]"; else PENDING[$1]="$2"; fi
}

edit_setting() { # edit_setting CHAVE descrição tipo
  local key="$1" text="$2" kind="$3" value rc
  while :; do
    rc=0
    value="$(wt --title "$key" --inputbox "$text\n\nEm branco limpa o valor. Cola com o botão direito do rato." \
      "$(H 12)" "$W" "$(value_of "$key")")" || rc=$?
    [ "$rc" -eq 0 ] || return 0
    value="$(printf '%s' "$value" | tr -d '\r' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')"
    if [[ "$value" == *'"'* ]]; then
      wt --title "Valor inválido" --msgbox "Os valores não podem ter aspas." "$(H 8)" "$W" || true
      continue
    fi
    if [ "$kind" = url ] && [ -n "$value" ]; then
      value="${value%/}"
      if ! valid_url "$value"; then
        wt --title "Valor inválido" --msgbox "Usa um endereço completo com http:// ou https://" "$(H 8)" "$W" || true
        continue
      fi
    fi
    if [ "$kind" = path ] && [ -n "$value" ]; then
      value="${value%/}"
      if [[ "$value" != /* ]] || [[ "$value" =~ [[:space:]] ]]; then
        wt --title "Valor inválido" --msgbox "Usa um caminho completo, sem espaços, ex. /mnt/backups" "$(H 8)" "$W" || true
        continue
      fi
      if [ ! -d "$value" ]; then
        wt --title "Pasta por montar?" --msgbox "A pasta $value não existe agora. Fica gravada, mas o backup falha (e avisa) enquanto não existir." "$(H 9)" "$W" || true
      fi
    fi
    if [ "$kind" = file ] && [ -n "$value" ]; then
      if [[ "$value" != /* ]] || [[ "$value" =~ [[:space:]] ]]; then
        wt --title "Valor inválido" --msgbox "Usa um caminho completo, sem espaços, ex. /etc/intristock/backup-passphrase" "$(H 8)" "$W" || true
        continue
      fi
      if [ ! -s "$value" ]; then
        wt --title "Ficheiro em falta" --msgbox "O ficheiro $value não existe ou está vazio. Fica gravado, mas o backup com cópia externa falha (e avisa) enquanto não existir." "$(H 9)" "$W" || true
      fi
    fi
    if [ "$kind" = number ] && [ -n "$value" ] && ! [[ "$value" =~ ^[0-9]+$ ]]; then
      wt --title "Valor inválido" --msgbox "Um número de dias, ex. 14" "$(H 8)" "$W" || true
      continue
    fi
    break
  done
  stage "$key" "$value"
}

save_and_apply() {
  local key where backend_changed="" frontend_changed="" summary=""
  cp -p "$BACKEND_ENV" "$BACKEND_ENV.bak"
  cp -p "$FRONTEND_ENV" "$FRONTEND_ENV.bak"
  cp -p "$BACKUP_ENV" "$BACKUP_ENV.bak"
  for entry in "${SETTINGS[@]}"; do
    IFS='|' read -r where key _ _ <<<"$entry"
    [ -n "${PENDING[$key]+x}" ] || continue
    set_env_value "$(file_of "$where")" "$key" "${PENDING[$key]}"
    summary+="  • $key\n"
    case "$where" in
      frontend) frontend_changed=1 ;;
      backup) ;;
      *) backend_changed=1 ;;
    esac
  done
  chown root:"$APP_USER" "$BACKEND_ENV"; chmod 640 "$BACKEND_ENV"
  chmod 644 "$FRONTEND_ENV"
  chown root:root "$BACKUP_ENV"; chmod 600 "$BACKUP_ENV"

  clear 2>/dev/null || true
  ok "Guardado (cópia anterior em .bak):"
  printf '%b' "$summary"
  [ -z "$frontend_changed" ] || apply_frontend
  if [ -n "$backend_changed" ]; then restart_backend && ok "Backend reiniciado — a configuração nova está ativa."; fi
}

choice=""
while :; do
  items=()
  for entry in "${SETTINGS[@]}"; do
    IFS='|' read -r where key _ kind <<<"$entry"
    mark=" "; [ -n "${PENDING[$key]+x}" ] && mark="*"
    items+=("$key" "$mark [$where] $(shown "$(value_of "$key")" "$kind")")
  done
  pending=${#PENDING[@]}
  save_label="  Guardar e aplicar"
  [ "$pending" -eq 0 ] || save_label="  Guardar as $pending alteração(ões) e aplicar"
  items+=("Guardar" "$save_label" \
          "Backend" "  Editar o backend.env inteiro no nano" \
          "Frontend" "  Editar o frontend.env inteiro no nano" \
          "Backups" "  Editar o backup.env inteiro no nano" \
          "Sair" "  Sair sem guardar")

  rc=0
  choice="$(wt --title "Configuração do IntriStock" --ok-button "Escolher" --cancel-button "Sair" \
    --default-item "$choice" \
    --menu "↑/↓ mover · Enter editar · as alteradas ficam com *" \
    "$(H 25)" "$W" "$(H 16)" "${items[@]}")" || rc=$?
  [ "$rc" -eq 0 ] || choice="Sair"

  case "$choice" in
    Guardar)
      if [ "$pending" -eq 0 ]; then
        wt --title "Nada para guardar" --msgbox "Não mudaste nenhum valor." "$(H 8)" "$W" || true
      else
        save_and_apply
        exit 0
      fi ;;
    Sair)
      if [ "$pending" -gt 0 ] && ! wt --title "Alterações por guardar" --defaultno \
          --yesno "$pending alteração(ões) por guardar. Sair na mesma?" "$(H 8)" "$W"; then
        choice=""
        continue
      fi
      clear 2>/dev/null || true
      msg "Nada guardado."
      exit 0 ;;
    Backend) clear 2>/dev/null || true; raw_edit backend ;;
    Frontend) clear 2>/dev/null || true; raw_edit frontend ;;
    Backups) clear 2>/dev/null || true; raw_edit backup ;;
    *)
      for entry in "${SETTINGS[@]}"; do
        IFS='|' read -r where key text kind <<<"$entry"
        if [ "$key" = "$choice" ]; then edit_setting "$key" "$text" "$kind"; break; fi
      done ;;
  esac
done
