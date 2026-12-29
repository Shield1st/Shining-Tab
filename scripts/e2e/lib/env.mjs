import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const DIST = path.join(ROOT, 'dist');
export const SCENARIOS_DIR = path.join(ROOT, 'scripts/e2e/scenarios');

export const PLAYWRIGHT_CACHE =
  process.env.E2E_PLAYWRIGHT_CACHE || path.join(os.homedir(), '.cache/ms-playwright');

const FALLBACK_PLAYWRIGHT_MODULES = [
  path.join(os.homedir(), '.npm-global/lib/node_modules/playwright/index.mjs'),
  '/home/shield1st/.npm-global/lib/node_modules/playwright/index.mjs',
  '/usr/local/lib/node_modules/playwright/index.mjs',
  '/usr/lib/node_modules/playwright/index.mjs',
];

export async function loadPlaywright() {
  if (process.env.E2E_PLAYWRIGHT_MODULE) {
    return import(pathToFileURL(process.env.E2E_PLAYWRIGHT_MODULE).href);
  }
  try {
    return await import('playwright');
  } catch {
    for (const candidate of FALLBACK_PLAYWRIGHT_MODULES) {
      if (fs.existsSync(candidate)) {
        return import(pathToFileURL(candidate).href);
      }
    }
    throw new Error(
      '未找到 playwright 模块：请安装 playwright（或在 CI 中执行 npm install --no-save playwright），或设置 E2E_PLAYWRIGHT_MODULE。',
    );
  }
}

/** Highest chromium-<revision> directory that actually contains the full browser binary. */
export function findChromiumExecutable(chromiumApi) {
  if (process.env.E2E_CHROMIUM) {
    if (!fs.existsSync(process.env.E2E_CHROMIUM)) {
      throw new Error(`E2E_CHROMIUM 指向的文件不存在: ${process.env.E2E_CHROMIUM}`);
    }
    return process.env.E2E_CHROMIUM;
  }

  if (fs.existsSync(PLAYWRIGHT_CACHE)) {
    const candidates = fs
      .readdirSync(PLAYWRIGHT_CACHE, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^chromium-\d+$/.test(entry.name))
      .map((entry) => ({ name: entry.name, revision: Number(entry.name.split('-')[1]) }))
      .sort((a, b) => b.revision - a.revision);

    for (const candidate of candidates) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const executable = path.join(PLAYWRIGHT_CACHE, candidate.name, rel);
        if (fs.existsSync(executable)) return executable;
      }
    }
  }

  if (typeof chromiumApi?.executablePath === 'function') {
    const detected = chromiumApi.executablePath();
    if (detected && fs.existsSync(detected)) return detected;
  }

  for (const sysBin of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (fs.existsSync(sysBin)) return sysBin;
  }

  throw new Error(
    `未在 ${PLAYWRIGHT_CACHE} 或系统路径找到 Chromium；请设置 E2E_CHROMIUM 或在 CI 中安装 Playwright Chromium。`,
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
