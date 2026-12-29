#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChromiumExecutable, loadPlaywright } from '../lib/env.mjs';

const FIXTURES_DIR = path.dirname(fileURLToPath(import.meta.url));

const IMAGES = [
  {
    file: 'white.jpg',
    width: 1920,
    height: 1080,
    background: '#ffffff',
    type: 'jpeg',
  },
  {
    file: 'black.jpg',
    width: 1920,
    height: 1080,
    background: '#000000',
    type: 'jpeg',
  },
  {
    file: 'bright-snow.jpg',
    width: 1920,
    height: 1080,
    background: 'linear-gradient(180deg, #ffffff 0%, #e8f3ff 55%, #cfe6ff 100%)',
    type: 'jpeg',
  },
  {
    file: 'wallpaper-bing.jpg',
    width: 1920,
    height: 1080,
    type: 'jpeg',
    noise: true,
  },
  {
    file: 'wallhaven-4k.jpg',
    width: 3840,
    height: 2160,
    type: 'jpeg',
    noise: true,
  },
  {
    file: 'test-wallpaper.png',
    width: 320,
    height: 180,
    background: 'linear-gradient(135deg, #f8fafc 0%, #93c5fd 100%)',
    type: 'png',
  },
];

async function main() {
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: ['--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const image of IMAGES) {
      await page.setViewportSize({ width: image.width, height: image.height });
      if (image.noise) {
        await page.setContent(
          `<!doctype html><style>html,body{margin:0;width:100%;height:100%}</style><canvas id="c" width="${image.width}" height="${image.height}"></canvas>`,
          { waitUntil: 'load' },
        );
        await page.evaluate(({ width, height }) => {
          const canvas = document.getElementById('c');
          const ctx = canvas.getContext('2d');
          const sky = ctx.createLinearGradient(0, 0, 0, height);
          sky.addColorStop(0, '#0b1b3a');
          sky.addColorStop(0.55, '#3b6ea5');
          sky.addColorStop(0.72, '#d9a066');
          sky.addColorStop(1, '#1b2433');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, width, height);

          const sun = ctx.createRadialGradient(width * 0.72, height * 0.42, 0, width * 0.72, height * 0.42, height * 0.34);
          sun.addColorStop(0, 'rgba(255, 226, 160, 0.95)');
          sun.addColorStop(0.35, 'rgba(255, 190, 120, 0.45)');
          sun.addColorStop(1, 'rgba(255, 190, 120, 0)');
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#0a1220';
          ctx.beginPath();
          ctx.moveTo(0, height * 0.74);
          ctx.lineTo(width * 0.2, height * 0.52);
          ctx.lineTo(width * 0.38, height * 0.7);
          ctx.lineTo(width * 0.56, height * 0.5);
          ctx.lineTo(width * 0.78, height * 0.72);
          ctx.lineTo(width, height * 0.6);
          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.closePath();
          ctx.fill();

          const pixels = ctx.getImageData(0, 0, width, height);
          for (let index = 0; index < pixels.data.length; index += 4) {
            const noise = (Math.random() - 0.5) * 22;
            pixels.data[index] = Math.max(0, Math.min(255, pixels.data[index] + noise));
            pixels.data[index + 1] = Math.max(0, Math.min(255, pixels.data[index + 1] + noise));
            pixels.data[index + 2] = Math.max(0, Math.min(255, pixels.data[index + 2] + noise));
          }
          ctx.putImageData(pixels, 0, 0);
        }, image);
      } else {
        await page.setContent(
          `<!doctype html><style>html,body{margin:0;width:100%;height:100%;background:${image.background}}</style>`,
          { waitUntil: 'load' },
        );
      }
      const output = path.join(FIXTURES_DIR, image.file);
      await page.screenshot({
        path: output,
        type: image.type,
        ...(image.type === 'jpeg' ? { quality: 92 } : {}),
      });
      console.log(`${image.file}\t${fs.statSync(output).size} bytes`);
    }
  } finally {
    await browser.close();
  }
}

await main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
