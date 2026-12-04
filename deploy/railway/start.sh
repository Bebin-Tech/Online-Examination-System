#!/bin/sh
set -eu
umask 077
case "${RUN_WORKERS:-}" in
    true|false) ;;
    *) echo 'RUN_WORKERS must be true or false.' >&2; exit 1 ;;
esac
case "${PORT:-}" in
    ''|*[!0-9]*) echo 'Invalid listening port.' >&2; exit 1 ;;
esac
if [ "$PORT" -lt 1024 ] || [ "$PORT" -gt 65535 ]; then
    echo 'Listening port must be between 1024 and 65535.' >&2; exit 1
fi
if [ "${STORAGE_PATH:-}" != '/data' ] || [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" != '/data' ]; then
    echo 'Attach the persistent application volume at /data before starting.' >&2; exit 1
fi
install -d -m 700 -o www-data -g www-data /data /data/logs /data/mail /data/mail-queue /data/pdf
php -r 'try { require "/srv/commerce/backend/vendor/autoload.php"; new App\Config\Config("/srv/commerce/backend"); } catch (Throwable $e) { fwrite(STDERR, "Production configuration is invalid.\n"); exit(1); }'
# mod_php must use exactly one prefork MPM, including on hosts that restore cached Apache config.
a2dismod mpm_event mpm_worker
a2enmod mpm_prefork
apache2ctl -t
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/commerce.conf
