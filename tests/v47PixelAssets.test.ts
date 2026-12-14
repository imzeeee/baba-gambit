import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import PixelPortrait from '../src/coldroom/PixelPortrait';
import { assetUrl, ROOM_ASSETS, SPRITE_ASSETS, TABLE_ASSET, type PixelAsset } from '../src/coldroom/pixelAssets';
import { FOOD_MOODS } from '../src/art/foodMood';
import { FOOD_NPC_PRESETS, FOOD_PROTAGONIST } from '../src/story/foodRoster';
import type { FoodPortraitProps } from '../src/story/FoodPortrait';
import { PWA_VERSION, serviceWorkerSource } from '../tools/pwa/offlineBuild';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path));
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const actorAssets = Object.values(SPRITE_ASSETS);
const croppedAssets: PixelAsset[] = [...actorAssets, TABLE_ASSET];
const runtimePaths = [...Object.values(ROOM_ASSETS), ...croppedAssets].map(asset => asset.path);
const expectedNumbers = Array.from({ length: 17 }, (_, index) => String(index + 1).padStart(2, '0'));
type AuditEntry = {
  source?: string; sourceSha256?: string; size?: [number, number];
  cornersRGBA?: number[][]; exteriorPixelsRemoved?: number; contentBox?: number[];
  runtime?: PixelAsset; runtimeBytes?: number; operation?: string; sourcePreserved?: boolean;
  runtimeUsesOriginal?: boolean; active?: boolean; role?: string;
};
const audit = JSON.parse(read('tools/art/coldroom-assets.audit.json').toString()) as {
  sourceFiles: number; extraSourceFiles: number; mastersUntouched: boolean; entries: AuditEntry[]; extraSources: AuditEntry[];
};

/** Decode the real RGBA pixels with Node's zlib, independently of the Pillow authoring script. */
function decodePng(bytes: Buffer) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  assert.equal(bytes[24], 8, 'runtime PNG uses 8-bit channels');
  assert.equal(bytes[25], 6, 'runtime PNG retains RGBA rather than a flattened background');
  assert.equal(bytes[28], 0, 'runtime PNG is non-interlaced');
  const chunks: Buffer[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset), kind = bytes.toString('ascii', offset + 4, offset + 8);
    if (kind === 'IDAT') chunks.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * 4;
  assert.equal(raw.length, (stride + 1) * height);
  const pixels = Buffer.alloc(width * height * 4);
  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
    return da <= db && da <= dc ? a : db <= dc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    assert.ok(filter <= 4, `supported PNG filter ${filter}`);
    for (let x = 0; x < stride; x++) {
      const offset = y * stride + x;
      const a = x >= 4 ? pixels[offset - 4] : 0;
      const b = y > 0 ? pixels[offset - stride] : 0;
      const c = x >= 4 && y > 0 ? pixels[offset - stride - 4] : 0;
      const predictor = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c);
      pixels[offset] = (raw[y * (stride + 1) + 1 + x] + predictor) & 255;
    }
  }
  return { width, height, pixels, alpha: (x: number, y: number) => pixels[(y * width + x) * 4 + 3] };
}
const decoded = new Map(croppedAssets.map(asset => [asset.path, decodePng(read(`public/${asset.path}`))]));

function jpegSize(bytes: Buffer): [number, number] {
  assert.equal(bytes.readUInt16BE(0), 0xffd8, 'real JPEG header');
  for (let offset = 2; offset < bytes.length;) {
    assert.equal(bytes[offset], 0xff, 'JPEG marker');
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    const size = bytes.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return [bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3)];
    }
    offset += size;
  }
  throw Error('JPEG has no size marker');
}

test('the 23 active masters and preserved backup sources retain their audited original bytes', () => {
  const supplied = ['rooms', 'sprites', 'props'].flatMap(directory => readdirSync(resolve(root, 'public/art', directory)).filter(name => /\.(?:png|jpe?g)$/i.test(name)).map(name => `public/art/${directory}/${name}`));
  assert.equal(audit.sourceFiles, 23); assert.equal(audit.mastersUntouched, true);
  const audited = audit.entries.filter(entry => entry.source);
  assert.equal(audited.length, 23);
  const backups = audit.extraSources ?? [];
  assert.equal(audit.extraSourceFiles, backups.length);
  assert.equal(new Set([...audited, ...backups].map(entry => entry.source)).size, supplied.length);
  assert.deepEqual([...audited, ...backups].map(entry => entry.source!.replaceAll('\\', '/')).sort(), supplied.sort());
  for (const entry of [...audited, ...backups]) {
    const source = entry.source!.replaceAll('\\', '/'), bytes = read(source);
    assert.equal(hash(bytes), entry.sourceSha256, `${source}: original master changed`);
    const size = source.endsWith('.png') ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : jpegSize(bytes);
    assert.deepEqual(size, entry.size, `${source}: dimensions`);
    if (source.endsWith('.png')) assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  }
  const oldTable = backups.find(entry => entry.source === 'public/art/props/main_table1.png');
  assert.ok(oldTable, 'the old main table remains a separately audited backup');
  assert.equal(oldTable.active, false); assert.equal(oldTable.role, 'backup');
  assert.ok(audited.every(entry => !entry.source!.endsWith('main_table1.png')), 'backup is outside the 23 active masters');
});

test('all five room backgrounds use their supplied original directly, preferring .jpg when present', () => {
  assert.deepEqual(Object.keys(ROOM_ASSETS).sort(), ['central_hall', 'kitchen_door', 'potato_box', 'shelf_alcove', 'waiting_room']);
  for (const [id, asset] of Object.entries(ROOM_ASSETS)) {
    const suffix = existsSync(resolve(root, `public/art/rooms/${id}.jpg`)) ? 'jpg' : 'jpeg';
    assert.equal(asset.path, `art/rooms/${id}.${suffix}`);
    assert.deepEqual(jpegSize(read(`public/${asset.path}`)), [asset.width, asset.height]);
    assert.equal(asset.width / asset.height, 16 / 9);
    const entry = audit.entries.find(row => row.source?.replaceAll('\\', '/') === `public/${asset.path}`);
    assert.equal(entry?.runtimeUsesOriginal, true);
    assert.equal(hash(read(`public/${asset.path}`)), entry?.sourceSha256, `${id}: room is exactly the uploaded master`);
  }
  assert.ok(audit.entries.every(entry => !entry.operation), 'room inventory contains no repair, donor or patch operation');
  assert.ok(runtimePaths.every(path => !path.includes('art/processed/rooms/')), 'obsolete patched room is never selected for runtime');
});

test('all 17 numbered sprites plus the table have actual transparent, tightly cropped runtime PNGs', () => {
  assert.deepEqual(Object.keys(SPRITE_ASSETS).sort(), expectedNumbers);
  assert.equal(croppedAssets.length, 18);
  for (const asset of croppedAssets) {
    const image = decoded.get(asset.path)!;
    assert.equal(image.width, asset.width, asset.path); assert.equal(image.height, asset.height, asset.path);
    assert.ok(image.height >= 512 && image.height <= 524, `${asset.path}: retained 512px content resolution`);
    assert.ok(image.width > 50 && image.width <= 776);
    for (let x = 0; x < image.width; x++) {
      assert.equal(image.alpha(x, 0), 0, `${asset.path}: transparent top perimeter`);
      assert.equal(image.alpha(x, image.height - 1), 0, `${asset.path}: transparent bottom perimeter`);
    }
    for (let y = 0; y < image.height; y++) {
      assert.equal(image.alpha(0, y), 0, `${asset.path}: transparent left perimeter`);
      assert.equal(image.alpha(image.width - 1, y), 0, `${asset.path}: transparent right perimeter`);
    }
    let minX = image.width, minY = image.height, maxX = -1, maxY = -1, opaque = 0;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) if (image.alpha(x, y) > 12) {
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); opaque++;
    }
    assert.ok(opaque > image.width * image.height * .15, `${asset.path}: foreground remains substantial`);
    for (const margin of [minX, minY, image.width - 1 - maxX, image.height - 1 - maxY]) {
      assert.ok(margin >= 3 && margin <= 8, `${asset.path}: tight transparent margin ${margin}`);
    }
  }
});

test('foot metrics land at the visible feet and agree with runtime metadata and the audit', () => {
  const manifest = JSON.parse(read('public/art/processed/metrics.json').toString());
  assert.deepEqual(manifest.sprites, SPRITE_ASSETS); assert.deepEqual(manifest.table, TABLE_ASSET); assert.deepEqual(manifest.rooms, ROOM_ASSETS);
  for (const asset of croppedAssets) {
    const image = decoded.get(asset.path)!;
    assert.ok(Number.isFinite(asset.footX) && asset.footX > 0 && asset.footX < asset.width, asset.path);
    assert.ok(Number.isInteger(asset.footY) && asset.footY > 0 && asset.footY < asset.height, asset.path);
    let lastVisible = -1;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) if (image.alpha(x, y) > 12) lastVisible = y;
    assert.equal(asset.footY, lastVisible + 1, `${asset.path}: feet never float above or below the baseline`);
    const support: number[] = [];
    for (let x = 0; x < image.width; x++) if (Array.from({ length: Math.round(image.height * .10) + 1 }, (_, i) => image.alpha(x, lastVisible - i)).some(alpha => alpha > 32)) support.push(x);
    assert.ok(asset.footX >= support[0] && asset.footX <= support.at(-1)!, `${asset.path}: anchor lies within the feet's support`);
    const entry = audit.entries.find(row => row.runtime?.path === asset.path);
    assert.deepEqual(entry?.runtime, asset);
    assert.equal(entry?.runtimeBytes, read(`public/${asset.path}`).length);
  }
});

test('light radish, garlic and tofu interiors survive exterior cleanup', () => {
  for (const number of ['05', '12', '14'] as const) {
    const asset = SPRITE_ASSETS[number], image = decoded.get(asset.path)!;
    let lightOpaquePixels = 0;
    for (let offset = 0; offset < image.pixels.length; offset += 4) {
      const [r, g, b, a] = image.pixels.subarray(offset, offset + 4);
      if (a > 240 && Math.min(r, g, b) > 160 && Math.max(r, g, b) - Math.min(r, g, b) < 80) lightOpaquePixels++;
    }
    assert.ok(lightOpaquePixels > 1000, `${number}: protected bright food body remains opaque`);
  }
});

test('asset URLs work in SSR and honor root, repository and nested BASE_URL deployments', () => {
  const source = read('src/coldroom/pixelAssets.ts').toString();
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    transformers: { before: [context => document => {
      const visit: ts.Visitor = node => ts.isMetaProperty(node) ? ts.factory.createIdentifier('runtimeImportMeta') : ts.visitEachChild(node, visit, context);
      return ts.visitNode(document, visit) as ts.SourceFile;
    }] },
  }).outputText;
  for (const base of [undefined, '/', './', '/baba-gambit/', '/games/coldroom/']) {
    const exports: { assetUrl?: (path: string) => string } = {};
    vm.runInNewContext(compiled, { exports, runtimeImportMeta: base === undefined ? {} : { env: { BASE_URL: base } } });
    for (const path of runtimePaths) {
      assert.equal(exports.assetUrl!(path), `${base ?? './'}${path}`);
      assert.equal(exports.assetUrl!(`/${path}`), `${base ?? './'}${path}`);
    }
  }
  for (const path of runtimePaths) {
    assert.match(path, /^art\//); assert.doesNotMatch(path, /^(?:\/|https?:)|\.\./);
    const resolved = new URL(assetUrl(path), 'https://example.test/games/baba-gambit/');
    assert.equal(resolved.pathname, `/games/baba-gambit/${path}`);
  }
});

test('the complete 23-file runtime art list installs within the PWA repository scope', async () => {
  assert.equal(runtimePaths.length, 23); assert.equal(new Set(runtimePaths).size, 23);
  const scope = 'https://example.test/games/baba-gambit/';
  const listeners = new Map<string, (event: { waitUntil: (promise: Promise<unknown>) => void }) => void>();
  const requested: string[] = [], cached = new Map<string, Response>();
  const cache = {
    async addAll(requests: Request[]) { for (const request of requests) { requested.push(request.url); cached.set(request.url, new Response(request.url)); } },
    async put(request: string | URL, response: Response) { cached.set(String(request), response); },
  };
  const context = vm.createContext({ URL, Request, Response, self: { registration: { scope }, addEventListener: (name: string, callback: typeof listeners extends Map<string, infer V> ? V : never) => listeners.set(name, callback) },
    caches: { async open() { return cache; }, async delete() { return true; } } });
  vm.runInContext(serviceWorkerSource(PWA_VERSION, '1234567890abcdef', runtimePaths), context);
  const waits: Promise<unknown>[] = [];
  listeners.get('install')!({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  assert.equal(requested.length, 24, 'root document plus every runtime art asset');
  for (const path of runtimePaths) assert.ok(cached.has(new URL(path, scope).href), `${path}: included in scoped offline install`);
  assert.ok(requested.every(url => url.startsWith(scope)), 'no root /art request escapes GitHub Pages scope');
  assert.ok(cached.has(`${scope}__offline-release-ready`));
});

const portrait = (props: FoodPortraitProps) => renderToStaticMarkup(createElement(PixelPortrait, props));
test('all 17 portrait identities render each of the four public appearance states using processed art', () => {
  const roster = [...FOOD_NPC_PRESETS, FOOD_PROTAGONIST];
  assert.equal(roster.length, 17);
  for (const actor of roster) for (const mood of FOOD_MOODS) {
    const props = Object.freeze({ actorId: actor.id, mood }), before = JSON.stringify(props), html = portrait(props);
    const number = actor.number as keyof typeof SPRITE_ASSETS;
    assert.match(html, new RegExp(`data-food-number="${number}"`));
    assert.match(html, new RegExp(`data-food-mood="${mood}"`));
    assert.ok(html.includes(`src="${assetUrl(SPRITE_ASSETS[number].path)}"`), actor.id);
    assert.equal((html.match(/<img\b/g) ?? []).length, 1); assert.doesNotMatch(html, /<svg\b|undefined|NaN/);
    assert.equal(html.includes('pixel-portrait-out'), mood === 'eliminated');
    assert.equal(html.includes('pixel-portrait-sweat'), mood === 'panic');
    assert.equal(html.includes('pixel-portrait-smug'), mood === 'smug');
    assert.equal(JSON.stringify(props), before, 'appearance rendering is read only');
    if (number !== '09') assert.doesNotMatch(html, /data-potato-stage|data-quality-id/);
  }
});

test('potato stages and three public origin marks combine with all moods without affecting other food', () => {
  for (const stage of [0, 1, 2] as const) for (const qualityId of ['forensic_auditor', 'debt_broker', 'insolvency_risk'] as const) for (const mood of FOOD_MOODS) {
    const html = portrait({ actorId: 'human', stage, qualityId, mood });
    assert.ok(html.includes(`data-potato-stage="${stage}"`)); assert.ok(html.includes(`data-quality-id="${qualityId}"`));
    assert.ok(html.includes(`quality-${qualityId}`));
    assert.equal(html.includes('pixel-portrait-sprout'), stage > 0);
    if (stage > 0) assert.ok(html.includes(`stage-${stage}`));
    const other = portrait({ actorId: 'xia-zhi', stage, qualityId, mood });
    assert.doesNotMatch(other, /data-potato-stage|data-quality-id|pixel-quality-mark|pixel-portrait-sprout/);
  }
});

test('public emotion cues and explicit food numbers remain deterministic without rule RNG', () => {
  const random = Math.random;
  try {
    Math.random = () => { throw Error('appearance must not consume rule RNG'); };
    for (const [emotion, expected] of [['calm', 'idle'], ['sweat', 'panic'], ['tilt', 'panic'], ['smirk', 'smug']] as const) {
      const html = portrait({ foodNumber: '12', actorId: 'human', emotion });
      assert.ok(html.includes('data-food-number="12"')); assert.ok(html.includes(`data-food-mood="${expected}"`));
      assert.equal(html, portrait({ foodNumber: '12', actorId: 'human', emotion }));
    }
    assert.ok(portrait({ actorId: 'soft-tofu', eliminated: true, emotion: 'smirk' }).includes('data-food-mood="eliminated"'));
  } finally { Math.random = random; }
});
