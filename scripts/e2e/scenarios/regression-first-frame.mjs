// B2 回归：首帧必须显示上次壁纸的主色（hint），不得出现不透明 zinc-50 或晨雾。
// 做法：先正常加载一张壁纸写入 hint，再让 HTMLImageElement.decode 延迟 1500ms 后 reload，
// 在 DOMContentLoaded 后立刻采样 elementFromPoint(10,10) 及其祖先的背景色。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const HINT_KEY = 'shining_wallpaper_hint';

const state = {
  pages: [[]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'bing',
    rotation: 'manual',
    paused: false,
    bingMarket: 'zh-CN',
    unsplashKey: '',
    unsplashTopic: 'wallpapers',
    unsplashCustom: '',
    unsplashOrder: 'popular',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    wallhavenRange: '1M',
    colorId: 'mist',
    customColor: '',
    dim: 15,
    blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

const parseColor = (value) => {
  if (!value) return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].replace(/./g, (char) => char + char) : hex[1];
    const number = Number.parseInt(digits, 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  }
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value.trim());
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
};

const sameColor = (left, right, tolerance = 2) =>
  Boolean(left && right) && left.every((channel, index) => Math.abs(channel - right[index]) <= tolerance);

export default async function regressionFirstFrame(t) {
  await t.route('**/HPImageArchive.aspx*', (_route, request) => {
    const idx = new URL(request.url()).searchParams.get('idx');
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        images:
          idx === '0'
            ? [
                {
                  startdate: '20261116',
                  urlbase: '/th?id=OHR.FirstFrame',
                  title: '首帧测试壁纸',
                  copyright: '首帧测试版权（Example）',
                  copyrightlink: 'https://example.com/first-frame',
                },
              ]
            : [],
      }),
    };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 40_000 });
  await t.page.waitForFunction(
    (key) => {
      try {
        return Boolean(JSON.parse(localStorage.getItem(key) || 'null')?.avgColor);
      } catch {
        return false;
      }
    },
    HINT_KEY,
    { timeout: 20_000 },
  );

  const hint = await t.evalExt((key) => JSON.parse(localStorage.getItem(key)), HINT_KEY);
  t.log('HINT', JSON.stringify(hint));
  const expectedBg = parseColor(hint.avgColor);
  t.assert(Boolean(expectedBg), `hint.avgColor 不是可解析颜色: ${hint.avgColor}`);

  // Delay every image decode so the sample happens long before the wallpaper can paint.
  await t.page.addInitScript(() => {
    const original = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function delayedDecode() {
      return new Promise((resolve, reject) => {
        setTimeout(() => original.call(this).then(resolve, reject), 1500);
      });
    };
  });

  await t.page.reload({ waitUntil: 'domcontentloaded' });
  const sample = await t.page.evaluate(() => {
    const point = document.elementFromPoint(10, 10);
    const chain = [];
    let node = point;
    while (node) {
      const style = getComputedStyle(node);
      chain.push({
        tag: node.tagName,
        id: node.id || '',
        className: typeof node.className === 'string' ? node.className : '',
        background: style.backgroundColor,
        backgroundImage: style.backgroundImage,
      });
      node = node.parentElement;
    }

    // Full-viewport elements that paint zinc-50 at the sample point.
    const zincCovering = [...document.querySelectorAll('div')]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.left > 10 || rect.top > 10 || rect.right < 10 || rect.bottom < 10) return false;
        if (rect.width < window.innerWidth * 0.9 || rect.height < window.innerHeight * 0.9) return false;
        return getComputedStyle(element).backgroundColor === 'rgb(250, 250, 250)';
      })
      .map((element) => ({ className: element.className }));

    const layer = document.querySelector('[data-testid="wallpaper-color"]');
    const layerStyle = layer ? getComputedStyle(layer) : null;
    const root = document.documentElement;
    return {
      elapsedMs: performance.now(),
      chain,
      zincCovering,
      layer: layerStyle
        ? {
            background: layerStyle.backgroundColor,
            backgroundImage: layerStyle.backgroundImage,
            inline: layer.getAttribute('style'),
          }
        : null,
      htmlInlineBg: root.style.backgroundColor,
      htmlBg: getComputedStyle(root).backgroundColor,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      tone: root.dataset.tone ?? null,
      fg: getComputedStyle(root).getPropertyValue('--fg').trim(),
      labelPill: root.dataset.labelPill ?? null,
    };
  });
  t.log('FIRST FRAME', JSON.stringify(sample));

  t.assert(
    sample.elapsedMs < 1500,
    `采样发生得太晚（${Math.round(sample.elapsedMs)}ms），decode 延迟没有生效`,
  );
  t.assert(
    sample.zincCovering.length === 0,
    `首帧出现覆盖视口的 zinc-50 背景: ${JSON.stringify(sample.zincCovering)}`,
  );
  t.assert(
    sameColor(parseColor(sample.htmlBg), expectedBg),
    `首帧 html 背景应为 hint 主色 ${hint.avgColor}，实际 ${sample.htmlBg}`,
  );
  if (sample.layer) {
    t.assert(
      sameColor(parseColor(sample.layer.background), expectedBg),
      `无水印/无当前图时壁纸层应显示 hint 主色 ${hint.avgColor}，实际 bg=${sample.layer.background} inline=${sample.layer.inline}`,
    );
    t.assert(
      sample.layer.backgroundImage === 'none',
      `无水印/无当前图时壁纸层不应铺晨雾渐变，实际 ${sample.layer.backgroundImage}`,
    );
  }
  await t.shot('10-first-frame');

  // Sanity: the delayed image does arrive, so the assertions above were not vacuous.
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 20_000 });

  // B7: the hint tone's CSS variables are available before React hydration.
  const expectedFg = hint.tone === 'light' ? '#ffffff' : hint.tone === 'dark' ? '#18181b' : null;
  if (expectedFg) {
    t.assert(
      sample.tone === hint.tone,
      `首帧 data-tone 应为 ${hint.tone}，实际 ${sample.tone}`,
    );
    t.assert(
      sameColor(parseColor(sample.fg), parseColor(expectedFg), 0),
      `首帧 --fg 应为 ${expectedFg}，实际 ${sample.fg}`,
    );
  }
  await t.shot('10-first-frame');

  // Sanity: the delayed image does arrive, so the assertions above were not vacuous.
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 20_000 });
  const info = await t.page.getByTestId('wallpaper-info').innerText();
  t.assert(info.includes('首帧测试壁纸'), `延迟 decode 后应显示壁纸，实际 ${info}`);
};
