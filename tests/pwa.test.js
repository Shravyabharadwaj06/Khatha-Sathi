// Phase 11 — installability basics: manifest, icons and offline shell registration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const file = (path) => new URL(path, root);

test('manifest is installable and points at real icons', () => {
  const manifest = JSON.parse(readFileSync(file('public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  const pngIcons = manifest.icons.filter((icon) => icon.type === 'image/png');
  assert.ok(pngIcons.some((icon) => icon.sizes === '192x192'));
  assert.ok(pngIcons.some((icon) => icon.sizes === '512x512'));
  for (const icon of manifest.icons) assert.ok(existsSync(file(`public${icon.src.slice(1)}`)), icon.src);
});

test('service worker caches the app shell and falls back offline for navigation', () => {
  const sw = readFileSync(file('public/sw.js'), 'utf8');
  assert.match(sw, /khatha-sathi-v\d+/);
  assert.match(sw, /\.\/index\.html/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.match(sw, /caches\.match\('\.\/index\.html'\)/);
  assert.match(sw, /icon-512\.png/);
});
