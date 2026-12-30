#!/bin/bash
# Backup diário do banco + uploads do portal (manter 14 dias).
set -euo pipefail
DEST=/var/backups/portal-grupo-reis
mkdir -p "$DEST"
tar -czf "$DEST/portal-$(date +%F).tar.gz" -C /var/lib portal-grupo-reis
find "$DEST" -name 'portal-*.tar.gz' -mtime +14 -delete
