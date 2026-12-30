#!/bin/bash
# Instalação do portal no KVM (rodar como root no servidor).
# Uso: bash install-portal.sh /caminho/portal.tar.gz
# Idempotente: não apaga banco/.env existentes. Não toca no sistema.
set -euo pipefail
TARBALL="${1:?informe o tarball do portal}"
APP=/opt/portal-grupo-reis
DATA=/var/lib/portal-grupo-reis
id portal-grupo-reis >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin portal-grupo-reis
mkdir -p "$APP" "$DATA/uploads" /var/backups/portal-grupo-reis
tar -xzf "$TARBALL" -C "$APP"
if [ ! -f "$APP/.env" ]; then
  TOKEN="$(openssl rand -hex 24)"
  cat > "$APP/.env" <<EOF
PORT=8080
NODE_ENV=production
SITE_URL=https://portalreidoimovel.com.br
INSTALL_TOKEN=$TOKEN
DATA_DIR=$DATA
UPLOADS_DIR=$DATA/uploads
TRUST_PROXY=1
EOF
  chmod 600 "$APP/.env"
  echo "INSTALL_TOKEN gerado e guardado só em $APP/.env (root)"
fi
chown -R portal-grupo-reis:portal-grupo-reis "$DATA"
# Código legível só pelo usuário do serviço (tar pode vir 2770 root:nogroup)
chown -R root:portal-grupo-reis "$APP"
find "$APP" -type d -exec chmod 750 {} +
find "$APP" -type f -exec chmod 640 {} +
chown root:root "$APP/.env"; chmod 600 "$APP/.env"
# systemd
cp "$APP/deploy/portal-grupo-reis.service.template" /etc/systemd/system/portal-grupo-reis.service
# backup diário (timer)
cp "$APP/deploy/backup-portal.sh" /usr/local/bin/backup-portal.sh
chmod +x /usr/local/bin/backup-portal.sh
cat > /etc/systemd/system/portal-backup.service <<'EOF'
[Unit]
Description=Backup do portal Grupo Reis
[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup-portal.sh
EOF
cat > /etc/systemd/system/portal-backup.timer <<'EOF'
[Unit]
Description=Backup diário do portal Grupo Reis
[Timer]
OnCalendar=daily
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now portal-grupo-reis portal-backup.timer
systemctl restart portal-grupo-reis
# Nginx vhost próprio (backup + teste antes do reload)
if [ ! -f /etc/nginx/sites-available/portalreidoimovel.com.br ]; then
  cp -a /etc/nginx/sites-enabled "/etc/nginx/sites-enabled.bak-$(date +%F-%H%M%S)" 2>/dev/null || true
  cp "$APP/deploy/nginx-portal.conf.template" /etc/nginx/sites-available/portalreidoimovel.com.br
  ln -sf /etc/nginx/sites-available/portalreidoimovel.com.br /etc/nginx/sites-enabled/
fi
nginx -t
systemctl reload nginx
sleep 2
curl -fsS -o /dev/null -w "portal local HTTP %{http_code}\n" http://127.0.0.1:8080/
curl -s -o /dev/null -w "sistema HTTP %{http_code}\n" https://sistema.gruporeisimobiliario.com.br/ || true
echo "OK. HTTPS: certbot --nginx -d portalreidoimovel.com.br -d www.portalreidoimovel.com.br (após DNS apontar p/ este servidor)"
