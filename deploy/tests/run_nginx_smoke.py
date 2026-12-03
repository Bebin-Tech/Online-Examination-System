"""Exercise the generated TLS/FastCGI/SPA configuration on loopback only.

Requires a previously built candidate, Nginx, and PHP CGI. No database is started:
API readiness must fail safely with 503. Full DB/API checks are in backend/tests.
"""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, HTTPSHandler, build_opener
import uuid

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'deploy'))
from render_config import nginx


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--nginx', required=True, type=Path)
    parser.add_argument('--php-cgi', required=True, type=Path)
    parser.add_argument('--php', required=True, type=Path)
    args = parser.parse_args()
    manifests = list((ROOT / '.local/releases').glob('commerce-*/release-manifest.json'))
    if not manifests:
        raise RuntimeError('Build a review candidate first.')
    source = max(manifests, key=lambda item: item.stat().st_mtime).parent
    runtime = ROOT / '.local' / ('nginx-smoke-' + uuid.uuid4().hex[:12])
    release = runtime / 'release'
    shutil.copytree(source, release)
    prefix = runtime / 'nginx'
    (prefix / 'logs').mkdir(parents=True)
    (prefix / 'temp').mkdir()
    (prefix / 'conf').mkdir()
    for name in ['mime.types', 'fastcgi_params']:
        shutil.copyfile(args.nginx.resolve().parent / 'conf' / name, prefix / 'conf' / name)
    config = runtime / 'openssl.cnf'
    config.write_text('[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=localhost\n[v3]\nsubjectAltName=DNS:localhost,IP:127.0.0.1\n')
    cert, key = runtime / 'cert.pem', runtime / 'key.pem'
    script = runtime / 'certificate.php'
    script.write_text('''<?php
$opts = ['config' => $argv[1], 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA];
$key = openssl_pkey_new($opts);
$csr = openssl_csr_new(['commonName' => 'localhost'], $key, $opts);
$cert = openssl_csr_sign($csr, null, $key, 1, $opts + ['x509_extensions' => 'v3']);
if (!$key || !$csr || !$cert) { exit(1); }
openssl_pkey_export_to_file($key, $argv[2], null, $opts);
openssl_x509_export_to_file($cert, $argv[3]);
''')
    subprocess.run([str(args.php.resolve()), str(script), str(config), str(key), str(cert)], check=True, capture_output=True)
    http, https, fastcgi, unavailable_db = port(), port(), port(), port()
    site = nginx(f'https://localhost:{https}', release.as_posix(), f'127.0.0.1:{fastcgi}', cert.as_posix(), key.as_posix(), http)
    # Only the listener binding changes for QA; routing, headers and TLS are generated unchanged.
    site = site.replace(f'listen {http};', f'listen 127.0.0.1:{http};').replace(f'listen {https} ssl;', f'listen 127.0.0.1:{https} ssl;')
    (prefix / 'conf/site.conf').write_text(site, encoding='utf-8')
    (prefix / 'conf/nginx.conf').write_text('worker_processes 1;\nerror_log logs/error.log;\npid logs/nginx.pid;\nevents { worker_connections 128; }\nhttp { include mime.types; include site.conf; }\n')
    command = [str(args.nginx.resolve()), '-p', prefix.as_posix() + '/', '-c', 'conf/nginx.conf']
    syntax = subprocess.run(command + ['-t'], capture_output=True, text=True)
    if syntax.returncode:
        raise RuntimeError('Nginx syntax validation failed: ' + syntax.stderr)
    env = os.environ.copy() | {'APP_ENV': 'production', 'JWT_SECRET': secrets.token_hex(32),
        'FRONTEND_URL': f'https://localhost:{https}', 'CORS_ORIGINS': f'https://localhost:{https}',
        'MAIL_TRANSPORT': 'smtp', 'SMTP_HOST': 'unused.example.test', 'RESET_DELIVERY': 'queued',
        'DB_HOST': '127.0.0.1', 'DB_PORT': str(unavailable_db), 'DB_DATABASE': 'not_started',
        'DB_USERNAME': 'not_started', 'DB_PASSWORD': secrets.token_hex(24), 'PHP_FCGI_MAX_REQUESTS': '1000'}
    children, handles = [], []
    checks = 0
    try:
        for name, cmd, extra in [('php', [str(args.php_cgi.resolve()), '-b', f'127.0.0.1:{fastcgi}', '-d', 'cgi.fix_pathinfo=0', '-d', 'display_errors=0', '-d', 'expose_php=0'], {'env': env}), ('nginx', command + ['-g', 'daemon off;'], {})]:
            handle = (runtime / (name + '.log')).open('wb')
            handles.append(handle)
            children.append(subprocess.Popen(cmd, stdout=handle, stderr=handle, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0), **extra))
        deadline = time.monotonic() + 15
        while True:
            try:
                with socket.create_connection(('127.0.0.1', https), timeout=.5):
                    break
            except OSError:
                if time.monotonic() >= deadline:
                    raise RuntimeError('Private HTTPS listener failed to start.')
                time.sleep(.1)
        context = ssl.create_default_context(cafile=str(cert))
        opener = build_opener(NoRedirect(), HTTPSHandler(context=context))

        def get(path, tls=True):
            url = (f'https://localhost:{https}' if tls else f'http://localhost:{http}') + path
            try:
                response = opener.open(url, timeout=10)
            except HTTPError as error:
                response = error
            return response.code, response.headers, response.read()

        def check(condition, label):
            nonlocal checks
            if not condition:
                raise AssertionError(label)
            checks += 1

        status, headers, body = get('/')
        check(status == 200 and b'<div id="root">' in body, 'Compiled React HTML')
        check("script-src 'self'" in headers.get('Content-Security-Policy', ''), 'Frontend CSP')
        check(headers.get('Cache-Control') == 'no-store', 'HTML must not be cached')
        check(headers.get('Strict-Transport-Security') == 'max-age=31536000', 'HTTPS HSTS')
        asset = re.search(rb'src="(/assets/[^\"]+\.js)"', body).group(1).decode()
        status, headers, body = get(asset)
        check(status == 200 and len(body) > 1000, 'Built JS asset served')
        check('javascript' in headers.get('Content-Type', ''), 'JavaScript MIME type')
        check('max-age=31536000' in headers.get('Cache-Control', ''), 'Hashed asset cache')
        check(headers.get('X-Content-Type-Options') == 'nosniff', 'Asset nosniff')
        for path in ['/register', '/admin/exams', '/exams/123']:
            check(get(path)[0] == 200, 'SPA fallback ' + path)
        for path in ['/.env', '/private/commerce/backend/bootstrap.php', '/backend/src/test.php', '/database/schema.sql', '/assets/missing.js', '/foo.php', '/assets/test.map']:
            check(get(path)[0] == 404, 'Private/source path blocked ' + path)
        status, headers, body = get('/api/v1/health')
        payload = json.loads(body)
        check(status == 503 and payload['success'] is False, 'API readiness fails closed without database')
        check("default-src 'none'" in headers.get('Content-Security-Policy', ''), 'API has its own CSP')
        check('no-store' in headers.get('Cache-Control', ''), 'API no-store')
        check(headers.get('X-Content-Type-Options') == 'nosniff', 'No duplicate API nosniff')
        check(not any(word in body.decode().lower() for word in ['sqlstate', 'stack trace', 'not_started']), 'No database diagnostics leak')
        status, headers, _ = get('/register', False)
        check(status == 308 and headers.get('Location') == f'https://localhost:{https}/register', 'Canonical HTTPS redirect')
        check(get('/api/v1/health', False)[0] == 403, 'Plain HTTP API refused')
        print(json.dumps({'success': True, 'checks': checks, 'nginx_syntax': True,
            'tls_certificate_verified': True, 'database': 'intentionally unavailable; 503 verified', 'runtime': str(runtime)}, indent=2))
    finally:
        subprocess.run(command + ['-s', 'quit'], capture_output=True, timeout=10)
        for child in reversed(children):
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.terminate()
                child.wait(timeout=5)
        for handle in handles:
            handle.close()


if __name__ == '__main__':
    main()
