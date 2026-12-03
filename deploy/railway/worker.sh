#!/bin/sh
set -eu
umask 077
next_prune=0
while true; do
    php /srv/commerce/backend/bin/finalize-expired-attempts.php 100 || true
    php /srv/commerce/backend/bin/dispatch-reset-mail.php 10 || true
    now=$(date +%s)
    if [ "$now" -ge "$next_prune" ]; then
        php /srv/commerce/backend/bin/prune-security-state.php 1000 || true
        next_prune=$((now + 86400))
    fi
    sleep 60
done
