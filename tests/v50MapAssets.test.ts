import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';
import {assertOfflineEntries, PWA_VERSION, serviceWorkerSource} from '../tools/pwa/offlineBuild';

const mapFiles = [
  'art/map/cold-storage-blueprint.svg',
  'art/map/cold-storage-blueprint-compact.svg',
  'art/map/map-hotspots.json',
];
const entries = ['index.html', 'manifest.webmanifest', ...mapFiles].map(file => ({
  file, bytes: readFileSync(file === 'index.html' ? file : 'public/' + file),
}));

test('B1 offline bundle requires both blueprints and the shared hotspot index', () => {
  assert.doesNotThrow(() => assertOfflineEntries(entries));
  for (const missing of mapFiles) {
    assert.throws(() => assertOfflineEntries(entries.filter(e => e.file !== missing)), {message: 'Offline asset missing or empty: ' + missing});
    assert.throws(() => assertOfflineEntries(entries.map(e => e.file === missing ? {...e, bytes: Buffer.alloc(0)} : e)), /missing or empty/);
  }
  const source = serviceWorkerSource(PWA_VERSION, '0123456789abcdef', entries.map(e => e.file));
  const assets: string[] = JSON.parse(source.match(/^const ASSETS=(.+);$/m)![1]);
  assert.deepEqual(assets.filter(file => file.startsWith('./art/map/')), mapFiles.map(file => './' + file));
  assert.deepEqual(readdirSync('public/art/map').sort(), mapFiles.map(file => file.slice('art/map/'.length)).sort());
});

test('B1 engineering and compact floor rectangles match normalized hotzones without a 3D runtime', () => {
  const index = JSON.parse(readFileSync('public/art/map/map-hotspots.json', 'utf8'));
  assert.deepEqual(index.viewBox, [0, 0, 1200, 740]);
  assert.equal(index.rooms.length, 7);
  for (const [file, variant] of [[index.image, 'engineering'], [index.compactImage, 'compact']]) {
    const svg = entries.find(e => e.file === 'art/map/' + file)!.bytes.toString();
    assert.match(svg, /viewBox="0 0 1200 740"/);
    assert.ok(svg.includes(`data-variant="${variant}"`));
    assert.doesNotMatch(svg, /<script|<foreignObject|<image\b|\bhref\s*=|\bonload\s*=/i);
    const rooms = [...svg.matchAll(/<g data-room="([^"]+)"[^>]*>\s*<title>[^<]*<\/title>\s*<rect ([^>]+)>/g)];
    assert.equal(rooms.length, index.rooms.length);
    for (const room of index.rooms) {
      const rect = rooms.find(match => match[1] === room.id)![2];
      for (const [field, scale] of Object.entries({x: 1200, y: 740, width: 1200, height: 740})) {
        const coordinate = Number(rect.match(new RegExp(`${field}="([0-9.]+)"`))![1]);
        assert.ok(Math.abs(coordinate - room.bbox[field] * scale) < 1e-5, `${file} ${room.id} ${field}`);
      }
    }
  }
});
