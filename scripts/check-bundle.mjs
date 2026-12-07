import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const distDir = path.resolve(process.cwd(), 'dist');
const manifestPath = path.join(distDir, '.vite', 'manifest.json');
const swPath = path.join(distDir, 'sw.js');
const webManifestPath = path.join(distDir, 'manifest.webmanifest');

const MAX_ENTRY_GZIP_BYTES = 65 * 1024;
const FORBIDDEN_EAGER_IMPORTS = [
  'EditorPanel',
  'AccountModal',
  'VisualSupportsModal',
  'WordFinderModal',
  'VocabPlannerDrawer',
  'UsageTrackerModal',
  'vendor-zip',
];

if (!fs.existsSync(manifestPath)) {
  console.error('Missing Vite build manifest at dist/.vite/manifest.json');
  process.exit(1);
}

if (!fs.existsSync(swPath)) {
  console.error('Missing PWA Service Worker at dist/sw.js');
  process.exit(1);
}

if (!fs.existsSync(webManifestPath)) {
  console.error('Missing PWA web manifest at dist/manifest.webmanifest');
  process.exit(1);
}

const swContent = fs.readFileSync(swPath, 'utf8');
if (!swContent.includes('api') || !swContent.includes('NetworkOnly')) {
  console.error('Service Worker dist/sw.js must exclude /api/* using NetworkOnly.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entry = Object.values(manifest).find((item) => item.isEntry);

if (!entry) {
  console.error('Could not locate entry chunk in Vite manifest.');
  process.exit(1);
}

const entryFile = path.join(distDir, entry.file);
const rawBytes = fs.readFileSync(entryFile);
const gzipBytes = zlib.gzipSync(rawBytes).length;

const eagerImports = entry.imports ?? [];
for (const forbidden of FORBIDDEN_EAGER_IMPORTS) {
  if (eagerImports.some((imp) => imp.includes(forbidden))) {
    console.error(`Entry chunk eagerly imports deferred module: ${forbidden}`);
    process.exit(1);
  }
}

console.log(
  `Bundle check passed: entry=${entry.file} raw=${(rawBytes.length / 1024).toFixed(1)}KB gzip=${(
    gzipBytes / 1024
  ).toFixed(1)}KB (limit=${(MAX_ENTRY_GZIP_BYTES / 1024).toFixed(0)}KB), lazyChunks=${(
    entry.dynamicImports ?? []
  ).length}`,
);

if (gzipBytes > MAX_ENTRY_GZIP_BYTES) {
  console.error(
    `Entry chunk gzip size (${gzipBytes} bytes) exceeds budget (${MAX_ENTRY_GZIP_BYTES} bytes).`,
  );
  process.exit(1);
}
