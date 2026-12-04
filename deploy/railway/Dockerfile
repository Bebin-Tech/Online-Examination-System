FROM composer:2.11.3 AS composer
FROM php:8.2.36-apache-bookworm AS base
RUN apt-get update && apt-get install -y --no-install-recommends \
    libonig-dev libxml2-dev libzip-dev supervisor unzip \
    && docker-php-ext-install -j2 pdo_mysql mbstring dom xmlwriter zip opcache \
    && rm -rf /var/lib/apt/lists/* \
    && a2enmod rewrite headers
RUN a2dismod mpm_event mpm_worker && a2enmod mpm_prefork
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
WORKDIR /srv/commerce/backend
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --prefer-dist --classmap-authoritative --no-interaction --no-scripts --no-autoloader \
    && composer audit --no-dev
COPY backend/src ./src
COPY backend/routes ./routes
COPY backend/templates ./templates
COPY backend/public/index.php ./public/index.php
COPY backend/bootstrap.php backend/.env.example ./
COPY backend/bin ./bin
RUN composer dump-autoload --no-dev --classmap-authoritative --no-scripts \
    && rm -f bin/lint.php
COPY database/schema.sql /srv/commerce/database/schema.sql
COPY deploy/railway/edge.php /srv/commerce/platform/edge.php
COPY deploy/railway/prepare.php /srv/commerce/platform/prepare.php
COPY deploy/railway/index.php /srv/commerce/public/index.php
COPY deploy/railway/install-schema.php ./bin/install-schema.php
COPY deploy/railway/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/railway/supervisord.conf /etc/supervisor/conf.d/commerce.conf
COPY deploy/railway/start.sh /usr/local/bin/commerce-start
COPY deploy/railway/worker.sh /usr/local/bin/commerce-worker
COPY deploy/php.ini-production /usr/local/etc/php/conf.d/production.ini
RUN printf 'Listen ${PORT}\n' > /etc/apache2/ports.conf \
    && chmod 755 /usr/local/bin/commerce-start /usr/local/bin/commerce-worker \
    && chown -R root:root /srv/commerce && chmod -R go-w /srv/commerce
ENV PORT=8080 STORAGE_PATH=/data RESET_DELIVERY=queued APP_ENV=production RUN_WORKERS=true
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/commerce-start"]
