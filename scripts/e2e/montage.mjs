#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { findChromiumExecutable, loadPlaywright } from './lib/env.mjs';

const USAGE = '用法: node scripts/e2e/montage.mjs <dir> [--cols 2] [--out montage.png]';

function parseArgs(argv) {
  let dir = null;
  let cols = 2;
  let outName = 'montage.png';
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--cols') {
      cols = Number(argv[++index] ?? cols);
      if (!Number.isInteger(cols) || cols < 1) throw new Error('--cols 必须是正整数');
    } else if (arg === '--out') {
      outName = argv[++index] ?? outName;
      if (!outName.endsWith('.png')) outName += '.png';
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`);
    } else if (!dir) {
      dir = path.resolve(arg);
    } else {
      throw new Error(`多余的参数: ${arg}`);
    }
  }
  if (!dir) throw new Error('缺少目录参数');
  return { dir, cols, outName };
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error(USAGE);
    process.exit(2);
  }

  if (!fs.existsSync(options.dir)) throw new Error(`目录不存在: ${options.dir}`);

  const files = fs
    .readdirSync(options.dir)
    .filter((file) => file.toLowerCase().endsWith('.png') && !file.includes('montage'))
    .sort();

  if (files.length === 0) throw new Error(`目录中没有 png: ${options.dir}`);

  const cells = files
    .map((file) => {
      const data = fs.readFileSync(path.join(options.dir, file)).toString('base64');
      return `<figure><img src="data:image/png;base64,${data}" alt=""><figcaption>${file}</figcaption></figure>`;
    })
    .join('');

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: #0b0b0f; color: #9ca3af;
      font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; }
    .grid { display: grid; grid-template-columns: repeat(${options.cols}, minmax(0, 1fr)); gap: 16px; }
    figure { margin: 0; }
    img { display: block; width: 100%; height: auto; border: 1px solid #27272a; border-radius: 8px; }
    figcaption { padding-top: 6px; word-break: break-all; }
  </style></head><body><div class="grid">${cells}</div></body></html>`;

  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: ['--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForFunction(() =>
      Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0),
    );

    const height = await page.evaluate(() => {
      const grid = document.querySelector('.grid');
      return Math.ceil((grid?.getBoundingClientRect().bottom ?? 0) + 16);
    });
    await page.setViewportSize({ width: 1600, height });

    const output = path.join(options.dir, options.outName);
    await page.screenshot({ path: output, fullPage: true });
    console.log(output);
  } finally {
    await browser.close();
  }
}

await main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
