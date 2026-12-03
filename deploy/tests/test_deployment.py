"""Regression checks for target configuration and release boundaries; no live services required."""
import hashlib
import json
from pathlib import Path
import sys
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'deploy'))
from render_config import absolute_path, nginx, origin, shared_htaccess


class DeploymentTests(unittest.TestCase):
    def test_origin_canonicalization(self):
        self.assertEqual(origin('https://EXAM.example.org:443/'), ('https://exam.example.org', 'exam.example.org', 443))
        self.assertEqual(origin('https://localhost:8443')[2], 8443)

    def test_unsafe_origins_rejected(self):
        for value in ['http://exam.example.org', 'https://user:pass@host', 'https://host/path',
                      'https://host?token=x', 'https://host/#x', 'https://host:99999', 'https://host;return']:
            with self.subTest(value=value), self.assertRaises(ValueError):
                origin(value)

    def test_paths_cannot_inject_server_directives(self):
        for value in ['relative/path', '/srv/../public', '/srv/app;', '/srv/$host', '/srv/app"', '/srv/app\nroot /tmp']:
            with self.subTest(value=value), self.assertRaises(ValueError):
                absolute_path(value)
        self.assertEqual(absolute_path('C:\\Program Files\\Commerce'), 'C:/Program Files/Commerce')

    def test_nginx_only_dispatches_fixed_php_bridge(self):
        conf = nginx('https://exam.example.org', '/srv/commerce/current', 'unix:/run/php/php8.2-fpm.sock', '/tls/fullchain.pem', '/tls/key.pem')
        self.assertIn('SCRIPT_FILENAME $document_root/api/v1/index.php;', conf)
        self.assertNotIn('$fastcgi_script_name', conf)
        self.assertIn('HTTP_AUTHORIZATION $http_authorization;', conf)
        self.assertIn('location ^~ /api/v1/ { return 403; }', conf)
        self.assertIn('try_files $uri $uri/ /index.html;', conf)
        self.assertIn('ssl_protocols TLSv1.2 TLSv1.3;', conf)
        self.assertNotIn('$args', conf)

    def test_fastcgi_cannot_target_external_service(self):
        for upstream in ['remote.example.org:9000', '127.0.0.1:99999', 'unix:/run/php.sock;include /tmp/bad']:
            with self.subTest(upstream=upstream), self.assertRaises(ValueError):
                nginx('https://example.org', '/srv/app', upstream, '/tls/cert', '/tls/key')

    def test_apache_api_before_spa_and_denies_private_paths(self):
        conf = shared_htaccess('https://exam.example.org')
        self.assertLess(conf.index('api/v1/index.php [END]'), conf.index('^ index.html [END]'))
        self.assertIn('private|backend|database|deploy|testing|docs', conf)
        self.assertIn('HTTP_AUTHORIZATION', conf)
        self.assertIn('[R=308,END,NE]', conf)

    def test_public_bridge_resolves_sibling_private_backend(self):
        source = (ROOT / 'deploy/public-api.php').read_text()
        self.assertIn("dirname(__DIR__, 3)", source)
        self.assertIn('/private/commerce/backend/public/index.php', source)

    def test_latest_release_integrity_when_available(self):
        manifests = list((ROOT / '.local/releases').glob('commerce-*/release-manifest.json'))
        if not manifests:
            self.skipTest('Build a candidate first to verify its actual package.')
        manifest_path = max(manifests, key=lambda item: item.stat().st_mtime)
        release = manifest_path.parent
        manifest = json.loads(manifest_path.read_text())
        for name, digest in manifest['sha256'].items():
            self.assertEqual(hashlib.sha256((release / name).read_bytes()).hexdigest(), digest, name)
        self.assertTrue((release / 'private/commerce/backend/templates/results-report.php').is_file())
        self.assertFalse((release / 'private/commerce/backend/vendor/phpunit').exists())
        files = [path.relative_to(release).as_posix() for path in release.rglob('*') if path.is_file()]
        self.assertFalse(any(Path(name).name == '.env' for name in files))
        self.assertEqual([name for name in files if name.startswith('public_html/') and name.endswith('.php')], ['public_html/api/v1/index.php'])
        if manifest['candidate']:
            self.assertFalse(manifest['deployable'])
            self.assertTrue(manifest['blockers'])
        archive = release.with_suffix('.zip')
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), archive.with_suffix('.zip.sha256').read_text().split()[0])
        with zipfile.ZipFile(archive) as bundle:
            self.assertEqual(sorted(bundle.namelist()), sorted(files))


if __name__ == '__main__':
    unittest.main()
