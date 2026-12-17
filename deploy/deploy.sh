#!/usr/bin/env bash
# Deploy do whatsapp-ai-agent-engine no homesrv (systemd --user).
# Preserva .env; reseta somente código versionado.
set -euo pipefail

export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

APP_DIR="/home/igordev/apps/whatsapp-ai-agent-engine"
SERVICE="whatsapp-ai-agent-engine"
BRANCH="master"
WAIT_TOTAL_S=45
WAIT_STEP_S=3
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:4100/health}"

cd "$APP_DIR"

OLD_COMMIT="$(git rev-parse HEAD 2>/dev/null || echo '')"

echo "==> [engine] fetch origin e checkout ${BRANCH}"
git fetch origin --quiet
git checkout -q "${BRANCH}"
git reset --hard -q "origin/${BRANCH}"

COMMIT="$(git rev-parse HEAD)"
VERSION="$(node -p "require('./package.json').version")"
echo "==> [engine] commit ${COMMIT:0:7} (v${VERSION})"

echo "==> [engine] npm ci"
npm ci --omit=dev --no-audit --no-fund

echo "==> [engine] restart ${SERVICE}"
systemctl --user set-environment APP_COMMIT="${COMMIT}" 2>/dev/null || true
systemctl --user restart "${SERVICE}"

echo "==> [engine] healthcheck em ${HEALTH_URL}"
elapsed=0
while [ "$elapsed" -lt "$WAIT_TOTAL_S" ]; do
  sleep "$WAIT_STEP_S"
  elapsed=$((elapsed + WAIT_STEP_S))

  if ! systemctl --user is-active --quiet "${SERVICE}"; then
    echo "    serviço inativo, aguardando..."
    continue
  fi

  if ! corpo="$(curl -sf "${HEALTH_URL}" 2>/dev/null)"; then
    echo "    aguardando /health responder..."
    continue
  fi

  no_ar="$(printf '%s' "$corpo" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{process.stdout.write(String(JSON.parse(d).versao||""))}catch{process.stdout.write("")}})')"
  if [ "$no_ar" = "$VERSION" ]; then
    echo "==> [engine] OK: v${VERSION} (${COMMIT:0:7}) no ar."
    exit 0
  fi
done

echo "!! [engine] healthcheck falhou — rollback"
if [ -n "$OLD_COMMIT" ] && [ "$OLD_COMMIT" != "$COMMIT" ]; then
  git reset --hard -q "$OLD_COMMIT"
  npm ci --omit=dev --no-audit --no-fund
  systemctl --user restart "${SERVICE}"
  echo "!! [engine] rollback para ${OLD_COMMIT:0:7} concluído."
fi
exit 1
