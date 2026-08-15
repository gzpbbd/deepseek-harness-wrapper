#!/bin/bash
# Deploy systemd services for dsh-web and dsh-wrapper on the server.
# SUDO_PW env holds the sudo password (never hardcode it); leave empty for
# passwordless sudo setups.
PW="${SUDO_PW:-}"

pkill -f '[d]sh web' 2>/dev/null || true
pkill -f 'server/[d]ist/main.js' 2>/dev/null || true
sleep 2
echo "=== PORTS BEFORE ==="
ss -tlnp 2>/dev/null | grep -E ':3080|:8011' || echo PORTS_FREE

if [ -n "$PW" ]; then
  SUDO="echo $PW | sudo -S -p ''"
else
  SUDO="sudo"
fi

eval "$SUDO cp ~/deploy-tmp/dsh-web.service ~/deploy-tmp/dsh-wrapper.service /etc/systemd/system/"
eval "$SUDO chmod 600 /etc/systemd/system/dsh-wrapper.service"
eval "$SUDO systemctl daemon-reload"
eval "$SUDO systemctl enable --now dsh-web dsh-wrapper"
sleep 10

echo "=== STATUS ==="
eval "$SUDO systemctl is-active dsh-web dsh-wrapper"
echo "=== PORTS AFTER ==="
ss -tlnp 2>/dev/null | grep -E ':3080|:8011'
