#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DIST,
  ROOT,
  SCENARIOS_DIR,
  assertDist,
  extensionIdForPath,
  findChromiumExecutable,
  loadPlaywright,
  parseViewport,
} from './lib/env.mjs';

const USAGE = `用法: node scripts/e2e/run.mjs <scenario|all|visual> [--out <dir>] [--network] [--viewport 2560x1440] [--dpr 1] [--shard i/n]

  <scenario>    scripts/e2e/scenarios/<scenario>.mjs，all 运行全部场景，visual 运行全部视觉门禁（visual-gate-*.mjs）
  --out <dir>   产物目录。单个场景默认 .e2e-out/<scenario>/；all/visual 默认 .e2e-out/<scenario>/
  --network     放行外部网络请求（默认只允许 chrome-extension://、data:、blob:）
  --viewport    视口，默认 2560x1440
  --dpr         设备像素比，默认 1
  --shard i/n   仅运行第 i/n 分片（1-indexed，配合 all/visual 并行加速）`;

function parseShard(value) {
  const match = /^(\d+)\/(\d+)$/.exec(value);
  if (!match) throw new Error(`--shard 格式应为 i/n（如 1/3），收到: ${value}`);
  const index = Number(match[1]);
  const total = Number(match[2]);
  if (total < 1 || index < 1 || index > total) {
    throw new Error(`--shard 范围非法: ${value}`);
  }
  return { index, total };
}

function parseArgs(argv) {
  const options = {
    scenario: null,
    out: null,
    network: false,
    viewport: parseViewport('2560x1440'),
    dpr: 1,
    shard: null,
  };

  const valueOf = (flag, index) => {
    const value = argv[index + 1];
    if (!value || value.startsWith('-')) throw new Error(`${flag} 需要一个值`);
    return value;
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--out') {
      options.out = path.resolve(valueOf(arg, index));
      index += 1;
    } else if (arg === '--network') {
      options.network = true;
    } else if (arg === '--viewport') {
      options.viewport = parseViewport(valueOf(arg, index));
      index += 1;
    } else if (arg === '--dpr') {
      options.dpr = Number(valueOf(arg, index));
      index += 1;
      if (!Number.isFinite(options.dpr) || options.dpr <= 0) throw new Error('--dpr 必须是正数');
    } else if (arg === '--shard') {
      options.shard = parseShard(valueOf(arg, index));
      index += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`);
    } else if (!options.scenario) {
      options.scenario = arg;
    } else {
      throw new Error(`多余的参数: ${arg}`);
    }
  }

  if (!options.scenario) throw new Error('缺少 scenario 参数');
  if (
    options.scenario !== 'all' &&
    options.scenario !== 'visual' &&
    !fs.existsSync(path.join(SCENARIOS_DIR, `${options.scenario}.mjs`))
  ) {
    throw new Error(`场景不存在: scripts/e2e/scenarios/${options.scenario}.mjs`);
  }
  return options;
}

function formatError(error) {
  if (process.env.E2E_DEBUG) return error?.stack || String(error);
  return error?.message || String(error);
}

async function waitForApp(page, timeout = 20_000) {
  await page.waitForSelector('[data-testid="settings-trigger"], [data-testid="zen-mode-trigger"]', {
    state: 'visible',
    timeout,
  });
}

async function runScenario(name, options) {
  const { chromium } = await loadPlaywright();
  const executablePath = findChromiumExecutable(chromium);
  const viewport = options.viewport;
  const outDir =
    name === options.scenario && options.out
      ? options.out
      : path.resolve(options.out ?? path.join(ROOT, '.e2e-out'), name);
  fs.mkdirSync(outDir, { recursive: true });

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), `shining-e2e-${name}-`));
  const pageErrors = [];
  const consoleErrors = [];

  const trackPage = (page) => {
    page.on('pageerror', (error) => {
      pageErrors.push(error);
      if (process.env.E2E_DEBUG) console.error(`[${name}] pageerror:`, error);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
  };

  let context;
  try {
    context = await chromium.launchPersistentContext(profileDir, {
      headless: true,
      executablePath,
      args: [
        `--disable-extensions-except=${DIST}`,
        `--load-extension=${DIST}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-dev-shm-usage',
        '--mute-audio',
        ...(!options.network
          ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']
          : []),
        ...(process.env.CI ? ['--no-sandbox'] : []),
      ],
      viewport,
      deviceScaleFactor: options.dpr,
      acceptDownloads: true,
      colorScheme: 'light',
      locale: 'zh-CN',
    });

    context.on('page', trackPage);
    context.pages().forEach(trackPage);

    let worker = context.serviceWorkers()[0];
    if (!worker) {
      try {
        worker = await context.waitForEvent('serviceworker', { timeout: 20_000 });
      } catch {
        worker = undefined;
      }
    }

    let extensionId;
    if (worker) {
      extensionId = new URL(worker.url()).host;
    } else {
      extensionId = extensionIdForPath(DIST);
      console.warn(`[${name}] 未等到 service worker，回退到路径推导的扩展 ID ${extensionId}`);
    }

    if (!options.network) {
      await context.route('**/*', async (route) => {
        const url = route.request().url();
        if (url.startsWith('chrome-extension://') || url.startsWith('data:') || url.startsWith('blob:')) {
          return route.continue();
        }
        return route.abort('internetdisconnected');
      });
    }

    const extensionUrl = `chrome-extension://${extensionId}/index.html`;
    const page = context.pages()[0] ?? (await context.newPage());

    try {
      await page.goto(extensionUrl, { waitUntil: 'load' });
      await waitForApp(page);
    } catch (error) {
      throw new Error(
        `扩展页加载失败 (${extensionUrl})：${formatError(error)}。` +
          '若服务 worker/扩展未加载，请确认 dist 已构建且 headless Chromium 支持扩展。',
      );
    }

    const t = {
      page,
      ctx: context,
      extensionId,
      extensionUrl,
      outDir,
      pageErrors,
      consoleErrors,
      log: (...args) => console.log(`[${name}]`, ...args),
      assert: (condition, message = '断言失败') => {
        if (!condition) throw new Error(message);
      },
      shot: async (label) => {
        const safe = String(label).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'shot';
        const file = path.join(outDir, safe.endsWith('.png') ? safe : `${safe}.png`);
        await page.screenshot({ path: file, animations: 'disabled' });
        console.log(`[${name}] 截图 ${file}`);
        return file;
      },
      openTab: async () => {
        const next = await context.newPage();
        trackPage(next);
        await next.goto(extensionUrl, { waitUntil: 'load' });
        await waitForApp(next);
        return next;
      },
      reload: async () => {
        if (page.url() === extensionUrl) {
          await page.reload({ waitUntil: 'load' });
        } else {
          await page.goto(extensionUrl, { waitUntil: 'load' });
        }
        await waitForApp(page);
      },
      evalExt: (fn, arg) => page.evaluate(fn, arg),
      seedStorage: (data) =>
        page.evaluate(async (payload) => {
          await chrome.storage.local.set(payload);
        }, data),
      clearAll: async () => {
        // Unload the app onto a script-free same-origin extension document first so no in-flight
        // wallpaper refill, Web Lock, or debounced persist write can repopulate storage after wipe.
        await page.goto(`chrome-extension://${extensionId}/manifest.json`, { waitUntil: 'load' });
        await page.evaluate(async () => {
          await chrome.storage.local.clear();
          try {
            localStorage.clear();
          } catch {
            /* ignore */
          }

          const clearDatabase = async (dbName) => {
            await new Promise((resolve) => {
              const request = indexedDB.open(dbName);
              request.onerror = () => resolve();
              request.onblocked = () => resolve();
              request.onsuccess = () => {
                const db = request.result;
                const stores = [...db.objectStoreNames];
                if (stores.length === 0) {
                  db.close();
                  resolve();
                  return;
                }
                const transaction = db.transaction(stores, 'readwrite');
                for (const store of stores) transaction.objectStore(store).clear();
                transaction.oncomplete = () => {
                  db.close();
                  resolve();
                };
                transaction.onerror = transaction.onabort = () => {
                  db.close();
                  resolve();
                };
              };
            });

          };

          if (typeof indexedDB.databases === 'function') {
            for (const info of await indexedDB.databases()) {
              if (info.name) await clearDatabase(info.name);
            }
          }
        });
      },
      seedIdbBlob: async (dbName, storeName, key, bytesOrFile, type = 'application/octet-stream') => {
        let bytes;
        if (typeof bytesOrFile === 'string') {
          bytes = fs.readFileSync(bytesOrFile);
        } else if (Buffer.isBuffer(bytesOrFile)) {
          bytes = bytesOrFile;
        } else if (bytesOrFile instanceof Uint8Array) {
          bytes = Buffer.from(bytesOrFile);
        } else {
          throw new Error('seedIdbBlob 只接受文件路径、Buffer 或 Uint8Array');
        }

        const size = await page.evaluate(
          async ({ dbName: name, storeName: store, key: idbKey, base64, blobType }) => {
            const binary = atob(base64);
            const data = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index += 1) {
              data[index] = binary.charCodeAt(index);
            }
            const blob = new Blob([data], { type: blobType });

            const open = (version) =>
              new Promise((resolve, reject) => {
                const request = version ? indexedDB.open(name, version) : indexedDB.open(name);
                request.onupgradeneeded = () => {
                  const db = request.result;
                  if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
                request.onblocked = () => reject(new Error(`IndexedDB 打开被阻塞: ${name}`));
              });

            let db;
            try {
              db = await open();
            } catch {
              db = await open(1);
            }
            if (!db.objectStoreNames.contains(store)) {
              const nextVersion = db.version + 1;
              db.close();
              db = await open(nextVersion);
            }

            await new Promise((resolve, reject) => {
              const transaction = db.transaction(store, 'readwrite');
              transaction.objectStore(store).put(blob, idbKey);
              transaction.oncomplete = () => resolve();
              transaction.onerror = () => reject(transaction.error);
            });
            db.close();
            return blob.size;
          },
          { dbName, storeName, key, base64: bytes.toString('base64'), blobType: type },
        );

        console.log(`[${name}] 写入 IndexedDB ${dbName}/${storeName}/${key}: ${size} bytes`);
        return size;
      },
      route: async (pattern, handler) => {
        await context.route(pattern, async (route, request) => {
          const result = await handler(route, request);
          if (result === undefined || result === null) return;
          if (typeof result === 'string') return route.fulfill({ path: result });
          if (result.path || result.body !== undefined) return route.fulfill(result);
          throw new Error('route handler 必须自行 fulfill，或返回文件路径 / { path } / { body }');
        });
      },
    };

    const module = await import(pathToFileURL(path.join(SCENARIOS_DIR, `${name}.mjs`)).href);
    if (typeof module.default !== 'function') {
      throw new Error(`场景 ${name} 没有 export default 函数`);
    }
    await module.default(t);

    console.log(`PASS ${name}`);
    return true;
  } catch (error) {
    console.log(`FAIL ${name}: ${formatError(error)}`);
    if (process.env.E2E_DEBUG) console.error(error);
    return false;
  } finally {
    if (context) await context.close().catch(() => {});
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
    assertDist();
  } catch (error) {
    console.error(formatError(error));
    console.error(USAGE);
    process.exit(2);
  }

  let names;
  const isSuite = options.scenario === 'all' || options.scenario === 'visual';
  if (isSuite) {
    const matcher =
      options.scenario === 'visual'
        ? (file) => file.startsWith('visual-gate-') && file.endsWith('.mjs')
        : (file) => file.endsWith('.mjs') && !file.startsWith('_');
    names = fs
      .readdirSync(SCENARIOS_DIR)
      .filter(matcher)
      .map((file) => file.slice(0, -4))
      .sort();
    if (names.length === 0) {
      console.error('没有找到任何场景');
      process.exit(2);
    }
    if (options.shard) {
      const { index, total } = options.shard;
      names = names.filter((_, i) => i % total === index - 1);
      console.log(`Shard ${index}/${total}: running ${names.length} scenarios`);
    }
  } else {
    names = [options.scenario];
  }

  const results = [];
  const maxAttempts = isSuite ? 2 : 1;
  for (const name of names) {
    let passed = await runScenario(name, options);
    for (let attempt = 2; !passed && attempt <= maxAttempts; attempt += 1) {
      console.log(`RETRY ${name} (attempt ${attempt}/${maxAttempts})`);
      passed = await runScenario(name, options);
    }
    results.push({ name, passed });
  }

  if (names.length > 1) {
    const passed = results.filter((result) => result.passed).length;
    console.log(`\n${passed} passed, ${results.length - passed} failed`);
  }
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}

await main();
