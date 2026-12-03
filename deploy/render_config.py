"""Render complete same-origin shared-Apache or Nginx deployment configuration.

Inputs contain public host/path settings only. Secrets belong in the target backend .env.
"""
import argparse
from pathlib import Path
import re
import shlex
from urllib.parse import urlsplit

CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"


def origin(value):
    parsed = urlsplit(value)
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
            or parsed.path not in ['', '/'] or parsed.query or parsed.fragment
            or not re.fullmatch(r'[a-zA-Z0-9.-]+', parsed.hostname)):
        raise ValueError('Origin must be an HTTPS DNS hostname/IPv4 origin, without credentials or path.')
    port = parsed.port or 443
    if not 1 <= port <= 65535:
        raise ValueError('Invalid HTTPS port.')
    host = parsed.hostname.lower()
    return 'https://' + host + (f':{port}' if port != 443 else ''), host, port


def absolute_path(value):
    value = value.replace('\\', '/')
    if (not re.fullmatch(r'(?:/|[A-Za-z]:/)[A-Za-z0-9_ .:/-]+', value)
            or '..' in value.split('/') or value.endswith('/')):
        raise ValueError('Use an absolute path without quotes, variables, traversal, or trailing slash.')
    return value


def shared_htaccess(site_origin):
    site_origin, _, _ = origin(site_origin)
    return f'''Options -Indexes -MultiViews
DirectoryIndex index.html
RewriteEngine On
# Protect the inherited application root and preserve bearer credentials for PHP/FastCGI.
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{{HTTP:Authorization}}]
RewriteCond %{{REQUEST_URI}} .{{2049}}
RewriteRule ^ - [R=414,L]
RewriteRule (^|/)\\. - [F,L]
RewriteRule ^(?:private|backend|database|deploy|testing|docs|node_modules|vendor)(?:/|$) - [F,L,NC]
RewriteCond %{{HTTPS}} !=on
RewriteRule ^api/v1(?:/|$) - [F,L]
RewriteCond %{{HTTPS}} !=on
RewriteRule ^ {site_origin}%{{REQUEST_URI}} [R=308,END,NE]
RewriteRule ^api/v1(?:/|$) api/v1/index.php [END]
RewriteRule \\.(?:php|phtml|phar|sql|env|ini|log|zip|gz|bak|map)$ - [F,L,NC]
RewriteCond %{{REQUEST_FILENAME}} -f [OR]
RewriteCond %{{REQUEST_FILENAME}} -d
RewriteRule ^ - [END]
RewriteRule ^ index.html [END]

# mod_headers is required. Fail configuration rather than silently omitting security headers.
Header always set X-Content-Type-Options "nosniff"
Header always set X-Frame-Options "DENY"
Header always set Referrer-Policy "no-referrer"
Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)"
Header always set Strict-Transport-Security "max-age=31536000" "expr=%{{HTTPS}} == 'on'"
# The JSON API sets its own restrictive CSP and no-store headers.
Header always set Content-Security-Policy "{CSP}" "expr=%{{REQUEST_URI}} !~ m#^/api/v1(?:/|$)#"
<Files "index.html">
    Header always set Cache-Control "no-store"
</Files>
<FilesMatch "\\.(?:js|css|woff2|png|jpg|jpeg|svg|ico)$">
    Header always set Cache-Control "public, max-age=31536000, immutable"
</FilesMatch>
'''


def nginx(site_origin, install_root, php_upstream, certificate, certificate_key, http_port=80):
    site_origin, host, https_port = origin(site_origin)
    root, cert, key = map(absolute_path, [install_root, certificate, certificate_key])
    if not re.fullmatch(r'(?:unix:/[A-Za-z0-9_./-]+|127\.0\.0\.1:[0-9]{1,5})', php_upstream):
        raise ValueError('PHP upstream must be an absolute Unix socket or loopback TCP port.')
    if php_upstream.startswith('127.0.0.1:') and not 1 <= int(php_upstream.rsplit(':', 1)[1]) <= 65535:
        raise ValueError('Invalid PHP upstream port.')
    if not 1 <= http_port <= 65535 or http_port == https_port:
        raise ValueError('HTTP and HTTPS ports must be distinct valid ports.')
    fastcgi = f'''include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/api/v1/index.php;
        fastcgi_param SCRIPT_NAME /api/v1/index.php;
        fastcgi_param HTTP_AUTHORIZATION $http_authorization;
        fastcgi_param HTTPS on;
        fastcgi_pass {php_upstream};
        fastcgi_read_timeout 60s;
        fastcgi_hide_header X-Powered-By;
        fastcgi_hide_header X-Content-Type-Options;
        fastcgi_hide_header X-Frame-Options;
        fastcgi_hide_header Referrer-Policy;
        fastcgi_hide_header Permissions-Policy;
        fastcgi_hide_header Strict-Transport-Security;'''
    return f'''# Include inside nginx's http {{}} context. fastcgi_params and mime.types are standard Nginx files.
log_format commerce '$time_iso8601 "$request_method $uri" $status $body_bytes_sent request_id=$upstream_http_x_request_id';
server {{
    listen {http_port};
    server_name {host};
    if ($host != "{host}") {{ return 444; }}
    location = /api/v1 {{ return 403; }}
    location ^~ /api/v1/ {{ return 403; }}
    location / {{ return 308 {site_origin}$request_uri; }}
}}
server {{
    listen {https_port} ssl;
    server_name {host};
    if ($host != "{host}") {{ return 444; }}
    root "{root}/public_html";
    index index.html;
    server_tokens off;
    ssl_certificate "{cert}";
    ssl_certificate_key "{key}";
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 3m;
    access_log "{root}/private/commerce/backend/storage/logs/access.log" commerce;
    error_log "{root}/private/commerce/backend/storage/logs/nginx-error.log" warn;
    if ($request_uri ~ ".{{2049}}") {{ return 414; }}
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
    # API locations inherit transport headers and use the API's own CSP/no-store policy.
    location = /api/v1 {{ {fastcgi} }}
    location ^~ /api/v1/ {{ {fastcgi} }}
    location ~ (?:^|/)\\. {{ return 404; }}
    location ~* ^/(?:private|backend|database|deploy|testing|docs|vendor|node_modules)(?:/|$) {{ return 404; }}
    location ~* \\.(?:php|phtml|phar|sql|env|ini|log|zip|gz|bak|map)$ {{ return 404; }}
    location /assets/ {{ try_files $uri =404; expires 1y; }}
    location / {{
        try_files $uri $uri/ /index.html;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Referrer-Policy "no-referrer" always;
        add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)" always;
        add_header Strict-Transport-Security "max-age=31536000" always;
        add_header Content-Security-Policy "{CSP}" always;
        add_header Cache-Control "no-store" always;
    }}
}}
'''


def render(output, site_origin, install_root, php_upstream, certificate, certificate_key, http_port=80, php_cli='/usr/bin/php8.2'):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    root = absolute_path(install_root)
    site_origin, _, _ = origin(site_origin)
    (output / 'apache.htaccess').write_text(shared_htaccess(site_origin), encoding='utf-8')
    (output / 'nginx-site.conf').write_text(nginx(site_origin, root, php_upstream, certificate, certificate_key, http_port), encoding='utf-8')
    cli = shlex.quote(absolute_path(php_cli))
    backend = root + '/private/commerce/backend'
    jobs = [('* * * * *', 'finalize-expired-attempts.php', '100'), ('* * * * *', 'dispatch-reset-mail.php', '10'), ('17 2 * * *', 'prune-security-state.php', '1000')]
    lines = ['# Install for the application OS user; commands load the private backend/.env.']
    for schedule, script, size in jobs:
        lines.append(f'{schedule} {cli} {shlex.quote(backend + "/bin/" + script)} {size} >> {shlex.quote(backend + "/storage/logs/cron.log")} 2>&1')
    (output / 'crontab.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True)
    parser.add_argument('--origin', required=True)
    parser.add_argument('--install-root', required=True)
    parser.add_argument('--php-upstream', default='unix:/run/php/php8.2-fpm.sock')
    parser.add_argument('--certificate', required=True)
    parser.add_argument('--certificate-key', required=True)
    parser.add_argument('--http-port', type=int, default=80)
    parser.add_argument('--php-cli', default='/usr/bin/php8.2')
    args = parser.parse_args()
    render(args.output, args.origin, args.install_root, args.php_upstream, args.certificate, args.certificate_key, args.http_port, args.php_cli)
    print('Rendered Apache, Nginx, and scheduled-job configuration; no secrets were written.')


if __name__ == '__main__':
    main()
