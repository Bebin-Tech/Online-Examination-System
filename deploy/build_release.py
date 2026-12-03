"""Build an auditable, secret-free PHP/React release. Known security failures block deployable output.

Use --candidate only for local review/testing. It never marks the archive deployable.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import uuid
import zipfile

from render_config import origin, render

ROOT = Path(__file__).resolve().parents[1]


def npm_command():
    node = shutil.which('node')
    npm = shutil.which('npm')
    if not node or not npm:
        raise RuntimeError('Install Node and npm first.')
    cli = Path(npm).parent / 'node_modules/npm/bin/npm-cli.js'
    return [node, str(cli)] if os.name == 'nt' and cli.is_file() else [npm]


def copy_tree(source, target):
    source, target = Path(source), Path(target)
    for path in [source, *source.rglob('*')]:
        if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
            raise RuntimeError('Refusing symlink or external input in release source.')
        destination = target / path.relative_to(source)
        if path.is_dir():
            destination.mkdir(parents=True, exist_ok=True)
        elif path.is_file():
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, destination)


def run(command, cwd, env=None):
    result = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True, timeout=300)
    if result.returncode:
        raise RuntimeError('Build command failed: ' + Path(command[0]).name + ' (inspect/run the documented command locally).')
    return result


def build(args):
    site_origin, hostname, _ = origin(args.origin)
    php = args.php or shutil.which('php') or str(ROOT / '.local/tools/php82/php.exe')
    composer = args.composer or str(ROOT / '.local/tools/composer.phar')
    if not Path(composer).is_file():
        raise RuntimeError('Pass --composer with the absolute Composer PHAR path.')
    npm = npm_command()
    audit = subprocess.run(npm + ['audit', '--omit=dev', '--json'], cwd=ROOT / 'frontend', capture_output=True, text=True, timeout=90)
    try:
        details = json.loads(audit.stdout)
        findings = [{'package': item['name'], 'severity': item['severity'], 'range': item['range']}
                    for item in details.get('vulnerabilities', {}).values()]
        audit_available = 'metadata' in details and 'vulnerabilities' in details
    except ValueError:
        findings, audit_available = [], False
    blockers = []
    if not audit_available:
        blockers.append('The production npm advisory check was unavailable; fail closed.')
    if findings:
        blockers.append('Production npm advisories remain: ' + ', '.join(item['package'] for item in findings))
    if not args.candidate and blockers:
        raise RuntimeError('Release blocked: ' + ' '.join(blockers) + ' Use --candidate only for private review.')
    label = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '-' + uuid.uuid4().hex[:8]
    output = Path(args.output or ROOT / '.local/releases').resolve()
    if not output.is_relative_to(ROOT) or output == ROOT:
        raise ValueError('Release output must be a subdirectory of this workspace.')
    output.mkdir(parents=True, exist_ok=True)
    release = output / ('commerce-' + label)
    release.mkdir()
    backend = release / 'private/commerce/backend'
    backend.mkdir(parents=True)
    for directory in ['src', 'routes', 'templates']:
        copy_tree(ROOT / 'backend' / directory, backend / directory)
    for file in ['bootstrap.php', 'composer.json', 'composer.lock', '.htaccess']:
        shutil.copyfile(ROOT / 'backend' / file, backend / file)
    (backend / 'public').mkdir()
    shutil.copyfile(ROOT / 'backend/public/index.php', backend / 'public/index.php')
    (backend / 'bin').mkdir()
    for file in ['create-admin.php', 'issue-reset-link.php', 'dispatch-reset-mail.php', 'finalize-expired-attempts.php', 'init-env.php', 'prune-security-state.php']:
        shutil.copyfile(ROOT / 'backend/bin' / file, backend / 'bin' / file)
    shutil.copyfile(ROOT / 'deploy/preflight.php', backend / 'bin/preflight.php')
    for directory in ['logs', 'mail', 'mail-queue', 'pdf']:
        target = backend / 'storage' / directory
        target.mkdir(parents=True)
        (target / '.gitkeep').touch()
    config = (ROOT / 'backend/.env.example').read_text(encoding='utf-8')
    changes = {'APP_ENV': 'production', 'FRONTEND_URL': site_origin, 'CORS_ORIGINS': site_origin,
               'REGISTRATION_ENABLED': 'false', 'MAIL_TRANSPORT': 'smtp', 'RESET_DELIVERY': 'queued',
               'SMTP_HOST': '', 'JWT_SECRET': '', 'DB_PASSWORD': '', 'MAIL_FROM_ADDRESS': 'no-reply@' + hostname}
    lines = []
    for line in config.splitlines():
        key = line.split('=', 1)[0]
        lines.append(key + '=' + changes[key] if key in changes else line)
    (backend / '.env.example').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    run([php, composer, 'install', '--no-dev', '--prefer-dist', '--classmap-authoritative', '--no-interaction', '--no-scripts'], backend)
    composer_audit = subprocess.run([php, composer, 'audit', '--no-dev', '--format=json'], cwd=backend, capture_output=True, text=True, timeout=90)
    if composer_audit.returncode:
        blockers.append('Production Composer audit failed or was unavailable.')
    if not args.candidate and blockers:
        raise RuntimeError('Release blocked after dependency installation. Use private review evidence; do not publish this directory.')
    environment = os.environ.copy() | {'VITE_API_BASE_URL': '/api/v1'}
    run(npm + ['run', 'build'], ROOT / 'frontend', environment)
    public = release / 'public_html'
    copy_tree(ROOT / 'frontend/dist', public)
    bridge = public / 'api/v1'
    bridge.mkdir(parents=True)
    shutil.copyfile(ROOT / 'deploy/public-api.php', bridge / 'index.php')
    ops = release / 'private/commerce/ops'
    certificate = args.certificate or f'/etc/letsencrypt/live/{hostname}/fullchain.pem'
    certificate_key = args.certificate_key or f'/etc/letsencrypt/live/{hostname}/privkey.pem'
    render(ops, site_origin, args.install_root, args.php_upstream, certificate, certificate_key, args.http_port)
    shutil.copyfile(ops / 'apache.htaccess', public / '.htaccess')
    shutil.copyfile(ROOT / 'deploy/php.ini-production', ops / 'php.ini-production')
    database = release / 'private/commerce/database'
    database.mkdir()
    shutil.copyfile(ROOT / 'database/schema.sql', database / 'schema.sql')
    if args.include_demo_data:
        shutil.copyfile(ROOT / 'database/database.sql', database / 'demo-data.sql')
    for document in ['DEPLOYMENT.md', 'OPERATIONS.md', 'PHASE-8-DEPLOYMENT.md']:
        source = ROOT / 'docs' / document
        if source.exists():
            docs = release / 'private/commerce/docs'
            docs.mkdir(exist_ok=True)
            shutil.copyfile(source, docs / document)
    if args.candidate:
        blockers.append('Review candidate: not approved for publication; target hosting/TLS/SMTP/preflight sign-off is outstanding.')
    hashes = {}
    for file in sorted(release.rglob('*')):
        if not file.is_file():
            continue
        relative = file.relative_to(release).as_posix()
        if file.name == '.env' or file.suffix == '.eml':
            raise RuntimeError('Refusing a secret/runtime file in the release.')
        if relative.startswith('public_html/') and file.suffix.lower() in ['.sql', '.env', '.log', '.map', '.zip']:
            raise RuntimeError('Refusing private/debug material in the public root.')
        if relative.startswith('public_html/') and file.suffix.lower() == '.php' and relative != 'public_html/api/v1/index.php':
            raise RuntimeError('Only the fixed API bridge may be public PHP.')
        hashes[relative] = hashlib.sha256(file.read_bytes()).hexdigest()
    manifest = {'created_at': datetime.now(timezone.utc).isoformat(), 'origin': site_origin,
                'install_root': args.install_root, 'deployable': not blockers, 'candidate': args.candidate,
                'blockers': blockers, 'production_npm_findings': findings, 'composer_audit_ok': composer_audit.returncode == 0,
                'public_root': 'public_html', 'private_backend': 'private/commerce/backend', 'sha256': hashes}
    (release / 'release-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    archive = release.with_suffix('.zip')
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as bundle:
        for file in sorted(release.rglob('*')):
            if file.is_file():
                info = zipfile.ZipInfo(file.relative_to(release).as_posix())
                info.create_system = 3
                info.external_attr = (stat.S_IFREG | 0o644) << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                bundle.writestr(info, file.read_bytes())
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix('.zip.sha256').write_text(digest + '  ' + archive.name + '\n', encoding='ascii')
    print(json.dumps({'release': str(release), 'archive': str(archive), 'deployable': manifest['deployable'], 'blockers': blockers}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', required=True)
    parser.add_argument('--install-root', required=True)
    parser.add_argument('--php-upstream', default='unix:/run/php/php8.2-fpm.sock')
    parser.add_argument('--certificate')
    parser.add_argument('--certificate-key')
    parser.add_argument('--http-port', type=int, default=80)
    parser.add_argument('--output')
    parser.add_argument('--php')
    parser.add_argument('--composer')
    parser.add_argument('--candidate', action='store_true')
    parser.add_argument('--include-demo-data', action='store_true')
    args = parser.parse_args()
    try:
        build(args)
    except (RuntimeError, ValueError, OSError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1)


if __name__ == '__main__':
    main()
