import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const DIST = path.join(ROOT, 'dist');
export const SCENARIOS_DIR = path.join(ROOT, 'scripts/e2e/scenarios');

/** Global Playwright install; override with E2E_PLAYWRIGHT_MODULE if the machine layout differs. */
export const PLAYWRIGHT_MODULE =
  process.env.E2E_PLAYWRIGHT_MODULE ||
  '/home/shield1st/.npm-global/lib/node_modules/playwright/index.mjs';

export const PLAYWRIGHT_CACHE =
  process.env.E2E_PLAYWRIGHT_CACHE || path.join(os.homedir(), '.cache/ms-playwright');

export const loadPlaywright = () => import(pathToFileURL(PLAYWRIGHT_MODULE).href);

/** Highest chromium-<revision> directory that actually contains the full browser binary. */
export function findChromiumExecutable() {
  if (process.env.E2E_CHROMIUM) {
    if (!fs.existsSync(process.env.E2E_CHROMIUM)) {
      throw new Error(`E2E_CHROMIUM 指向的文件不存在: ${process.env.E2E_CHROMIUM}`);
    }
    return process.env.E2E_CHROMIUM;
  }

  if (!fs.existsSync(PLAYWRIGHT_CACHE)) {
    throw new Error(`Playwright 浏览器缓存目录不存在: ${PLAYWRIGHT_CACHE}`);
  }

  const candidates = fs
    .readdirSync(PLAYWRIGHT_CACHE, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^chromium-\d+$/.test(entry.name))
    .map((entry) => ({ name: entry.name, revision: Number(entry.name.split('-')[1]) }))
    .sort((a, b) => b.revision - a.revision);

  for (const candidate of candidates) {
    const executable = path.join(PLAYWRIGHT_CACHE, candidate.name, 'chrome-linux64', 'chrome');
    if (fs.existsSync(executable)) return executable;
  }

  throw new Error(
    `未在 ${PLAYWRIGHT_CACHE} 找到 chromium-*/chrome-linux64/chrome；不要运行 playwright install，请设置 E2E_CHROMIUM。`,
  );
}

export function assertDist() {
  for (const file of ['manifest.json', 'index.html', 'background.js']) {
    const fullPath = path.join(DIST, file);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`dist 缺少 ${file}，请先运行 npm run build`);
    }
  }
}

/**
 * Chrome derives an unpacked extension ID from the absolute directory path:
 * sha256(path), first 32 hex nibbles mapped 0-f -> a-p. Used only when the
 * service worker never shows up.
 */
export function extensionIdForPath(directory) {
  const real = fs.realpathSync(directory);
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 32);
  return Array.from(hash, (nibble) => String.fromCharCode(97 + Number.parseInt(nibble, 16))).join('');
}

export function parseViewport(value) {
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) throw new Error(`视口格式应为 WIDTHxHEIGHT，收到: ${value}`);
  return { width: Number(match[1]), height: Number(match[2]) };
}
