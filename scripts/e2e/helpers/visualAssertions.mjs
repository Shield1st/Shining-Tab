// Reusable visual-integrity E2E assertions for offline Playwright scenarios.
// Placed under scripts/e2e/helpers/ so scripts/e2e/run.mjs only discovers scenarios in scripts/e2e/scenarios/.

function toLocator(page, selectorOrLocator) {
  if (typeof selectorOrLocator === 'string') {
    return page.locator(selectorOrLocator).first();
  }
  if (selectorOrLocator && typeof selectorOrLocator.first === 'function') {
    return selectorOrLocator.first();
  }
  throw new Error(`视觉断言参数无效：期望 CSS 选择器或 Playwright Locator，收到 ${typeof selectorOrLocator}`);
}

function describeTarget(selectorOrLocator, label) {
  if (label) return label;
  if (typeof selectorOrLocator === 'string') return selectorOrLocator;
  try {
    return String(selectorOrLocator);
  } catch {
    return '目标元素';
  }
}

function formatRect(rect) {
  if (!rect) return 'null';
  return `(${Math.round(rect.x)}, ${Math.round(rect.y)}, ${Math.round(rect.width)}×${Math.round(rect.height)})`;
}

/**
 * Waits deterministically for two animation frames plus an optional settle delay
 * so Framer Motion / CSS transitions settle before geometry or hit-test reads.
 */
export async function waitForVisualSettle(page, ms = 150) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  if (ms > 0) {
    await page.waitForTimeout(ms);
  }
}

/**
 * Verifies via document.elementFromPoint across sample points that the target element
 * or its descendants sit on top with no obstructing sibling or overlay.
 */
export async function assertElementClickableTopmost(page, selectorOrLocator, options = {}) {
  const {
    label,
    // 5 interior sample points (center + 4 quarter-inset corners) stay inside rounded-xl/full radii.
    sampleRatios = [
      [0.5, 0.5],
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ],
    waitVisibleTimeout = 5_000,
    settleMs = 0,
  } = options;

  const targetName = describeTarget(selectorOrLocator, label);
  const locator = toLocator(page, selectorOrLocator);

  try {
    await locator.waitFor({ state: 'visible', timeout: waitVisibleTimeout });
  } catch {
    throw new Error(`顶层可点击断言失败：目标元素「${targetName}」不可见或未挂载`);
  }

  if (settleMs > 0) {
    await waitForVisualSettle(page, settleMs);
  }

  const report = await locator.evaluate((el, ratios) => {
    const describeNode = (node) => {
      if (!node || !(node instanceof Element)) return String(node);
      const tag = node.tagName.toLowerCase();
      const testId = node.getAttribute('data-testid');
      const widgetId = node.getAttribute('data-widget-id');
      const id = node.id;
      const cls =
        typeof node.className === 'string'
          ? node.className.trim().split(/\s+/).slice(0, 4).join('.')
          : '';
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const parts = [tag];
      if (id) parts.push(`#${id}`);
      if (testId) parts.push(`[data-testid="${testId}"]`);
      if (widgetId) parts.push(`[data-widget-id="${widgetId}"]`);
      if (!testId && !widgetId && cls) parts.push(`.${cls}`);
      return {
        summary: parts.join(''),
        zIndex: style.zIndex,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      };
    };

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.width <= 0 || rect.height <= 0) {
      return { ok: false, reason: 'zero-size', rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
    }

    const obstructions = [];
    let testedPoints = 0;

    for (const [rx, ry] of ratios) {
      const x = rect.left + rect.width * rx;
      const y = rect.top + rect.height * ry;
      if (x < 0 || x >= vw || y < 0 || y >= vh) {
        obstructions.push({
          point: { x: Math.round(x), y: Math.round(y) },
          outOfViewport: true,
          viewport: { width: vw, height: vh },
        });
        continue;
      }
      testedPoints += 1;
      const hit = document.elementFromPoint(x, y);
      const isTopmost = hit === el || (hit !== null && el.contains(hit));
      if (!isTopmost) {
        const blockerWidget = hit?.closest?.('[data-widget-id]') ?? null;
        obstructions.push({
          point: { x: Math.round(x), y: Math.round(y) },
          hit: describeNode(hit),
          blockerWidget: blockerWidget && blockerWidget !== hit ? describeNode(blockerWidget) : null,
        });
      }
    }

    return {
      ok: obstructions.length === 0 && testedPoints > 0,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      testedPoints,
      obstructions,
    };
  }, sampleRatios);

  if (!report.ok) {
    if (report.reason === 'zero-size') {
      throw new Error(`顶层可点击断言失败：目标元素「${targetName}」尺寸为 0 ${formatRect(report.rect)}`);
    }
    const details = report.obstructions
      .slice(0, 5)
      .map((item) => {
        if (item.outOfViewport) {
          return `采样点 (${item.point.x}, ${item.point.y}) 超出视口 ${item.viewport.width}×${item.viewport.height}`;
        }
        const widgetInfo = item.blockerWidget
          ? `（所属卡片 ${item.blockerWidget.summary}, z-index=${item.blockerWidget.zIndex}）`
          : '';
        return `采样点 (${item.point.x}, ${item.point.y}) 被 ${item.hit?.summary ?? 'null'} (z-index=${item.hit?.zIndex ?? 'unknown'}) 遮挡${widgetInfo}`;
      })
      .join('；');
    throw new Error(
      `顶层可点击断言失败：「${targetName}」${formatRect(report.rect)} 未处于最顶层，共 ${report.obstructions.length} 个采样点受阻：${details}`,
    );
  }

  return report;
}

/**
 * Verifies that two visible overlays or controls have zero bounding-box intersection.
 */
export async function assertNoBoundingBoxOverlap(page, locatorA, locatorB, options = {}) {
  const { labelA, labelB, tolerance = 0, waitVisibleTimeout = 5_000 } = options;

  const nameA = describeTarget(locatorA, labelA);
  const nameB = describeTarget(locatorB, labelB);
  const locA = toLocator(page, locatorA);
  const locB = toLocator(page, locatorB);

  try {
    await locA.waitFor({ state: 'visible', timeout: waitVisibleTimeout });
  } catch {
    throw new Error(`防重叠断言失败：元素「${nameA}」不可见或未挂载`);
  }
  try {
    await locB.waitFor({ state: 'visible', timeout: waitVisibleTimeout });
  } catch {
    throw new Error(`防重叠断言失败：元素「${nameB}」不可见或未挂载`);
  }

  const [boxA, boxB] = await Promise.all([locA.boundingBox(), locB.boundingBox()]);
  if (!boxA || boxA.width <= 0 || boxA.height <= 0) {
    throw new Error(`防重叠断言失败：元素「${nameA}」边界框为空 ${formatRect(boxA)}`);
  }
  if (!boxB || boxB.width <= 0 || boxB.height <= 0) {
    throw new Error(`防重叠断言失败：元素「${nameB}」边界框为空 ${formatRect(boxB)}`);
  }

  const overlapX = Math.min(boxA.x + boxA.width, boxB.x + boxB.width) - Math.max(boxA.x, boxB.x);
  const overlapY = Math.min(boxA.y + boxA.height, boxB.y + boxB.height) - Math.max(boxA.y, boxB.y);

  if (overlapX > tolerance && overlapY > tolerance) {
    throw new Error(
      `防重叠断言失败：「${nameA}」${formatRect(boxA)} 与「${nameB}」${formatRect(boxB)} 发生重叠，重叠区域 ${Math.round(overlapX)}×${Math.round(overlapY)}px（允许误差 ${tolerance}px）`,
    );
  }

  return { boxA, boxB, overlapX: Math.max(0, overlapX), overlapY: Math.max(0, overlapY) };
}

/**
 * Verifies computed surface styles (backgroundColor, backdropFilter/backdropBlurPx,
 * borderRadius, color, borderColor) on a rendered element rather than root inline CSS variables.
 */
export async function assertComputedSurfaceToken(page, locator, expectedChecks, options = {}) {
  const {
    label,
    colorTolerance = 2,
    alphaTolerance = 0.03,
    pxTolerance = 0.5,
    waitVisibleTimeout = 5_000,
  } = options;

  if (!expectedChecks || typeof expectedChecks !== 'object' || Object.keys(expectedChecks).length === 0) {
    throw new Error('计算样式断言失败：expectedChecks 不能为空');
  }

  const targetName = describeTarget(locator, label);
  const loc = toLocator(page, locator);

  try {
    await loc.waitFor({ state: 'visible', timeout: waitVisibleTimeout });
  } catch {
    throw new Error(`计算样式断言失败：目标元素「${targetName}」不可见或未挂载`);
  }

  // Extract serializable expectations (RegExp / functions are evaluated in Node after reading computed styles).
  const colorInputs = {};
  const matchesRootToken = expectedChecks.matchesRootToken ?? {};

  const recordColorInput = (key, value) => {
    if (typeof value === 'string') {
      colorInputs[key] = value;
    }
  };
  recordColorInput('backgroundColor', expectedChecks.backgroundColor);
  recordColorInput('color', expectedChecks.color);
  recordColorInput('borderColor', expectedChecks.borderColor);
  if (matchesRootToken.backgroundColor) colorInputs.rootBackgroundColor = `var(${matchesRootToken.backgroundColor})`;
  if (matchesRootToken.color) colorInputs.rootColor = `var(${matchesRootToken.color})`;
  if (matchesRootToken.borderColor) colorInputs.rootBorderColor = `var(${matchesRootToken.borderColor})`;

  const snapshot = await loc.evaluate((el, inputs) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const parseCssColorToRgba = (cssColor) => {
      if (!cssColor) return null;
      if (cssColor === 'transparent') return { r: 0, g: 0, b: 0, a: 0, raw: cssColor };
      const rgbMatch = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(cssColor);
      if (rgbMatch) {
        return {
          r: Number(rgbMatch[1]),
          g: Number(rgbMatch[2]),
          b: Number(rgbMatch[3]),
          a: rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1,
          raw: cssColor,
        };
      }
      if (!ctx) return null;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, alphaByte] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: alphaByte / 255, raw: cssColor };
    };

    const resolveCssColor = (rawValue) => {
      if (!rawValue) return null;
      const probe = document.createElement('span');
      probe.style.display = 'none';
      probe.style.color = rawValue;
      document.documentElement.appendChild(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return parseCssColorToRgba(resolved);
    };

    const parseBlurPx = (filterValue) => {
      if (!filterValue || filterValue === 'none') return 0;
      const match = /blur\(\s*([\d.]+)px\s*\)/i.exec(filterValue);
      return match ? Number(match[1]) : null;
    };

    const parsePx = (value) => {
      if (!value) return null;
      const match = /^([\d.]+)px$/i.exec(String(value).trim());
      return match ? Number(match[1]) : null;
    };

    const style = getComputedStyle(el);
    const rootStyle = getComputedStyle(document.documentElement);
    const rootTokens = {
      '--glass-bg': rootStyle.getPropertyValue('--glass-bg').trim(),
      '--glass-blur': rootStyle.getPropertyValue('--glass-blur').trim(),
      '--widget-radius': rootStyle.getPropertyValue('--widget-radius').trim(),
      '--accent': rootStyle.getPropertyValue('--accent').trim(),
      '--accent-soft': rootStyle.getPropertyValue('--accent-soft').trim(),
    };

    const backdropFilter =
      style.backdropFilter && style.backdropFilter !== 'none'
        ? style.backdropFilter
        : style.webkitBackdropFilter || style.backdropFilter || 'none';

    const resolvedExpectedColors = {};
    for (const [key, value] of Object.entries(inputs)) {
      resolvedExpectedColors[key] = resolveCssColor(value);
    }

    return {
      isDark: document.documentElement.classList.contains('dark'),
      rootTokens,
      computed: {
        backgroundColor: style.backgroundColor,
        backgroundColorRgba: parseCssColorToRgba(style.backgroundColor),
        color: style.color,
        colorRgba: parseCssColorToRgba(style.color),
        borderColor: style.borderColor,
        borderColorRgba: parseCssColorToRgba(style.borderColor),
        backdropFilter,
        backdropBlurPx: parseBlurPx(backdropFilter),
        borderRadius: style.borderRadius,
        borderRadiusPx: parsePx(style.borderTopLeftRadius || style.borderRadius),
      },
      resolvedExpectedColors,
    };
  }, colorInputs);

  const colorsMatch = (actualRgba, expectedRgba) => {
    if (!actualRgba || !expectedRgba) return false;
    return (
      Math.abs(actualRgba.r - expectedRgba.r) <= colorTolerance &&
      Math.abs(actualRgba.g - expectedRgba.g) <= colorTolerance &&
      Math.abs(actualRgba.b - expectedRgba.b) <= colorTolerance &&
      Math.abs(actualRgba.a - expectedRgba.a) <= alphaTolerance
    );
  };

  const failures = [];

  const checkColorProp = (propName, expected, resolvedKey, actualStr, actualRgba) => {
    if (expected === undefined) return;
    if (typeof expected === 'function') {
      if (!expected(actualStr, snapshot)) {
        failures.push(`${propName} 自定义校验未通过（实际 ${actualStr}）`);
      }
      return;
    }
    if (expected instanceof RegExp) {
      if (!expected.test(actualStr)) {
        failures.push(`${propName} 不匹配 ${expected}（实际 ${actualStr}）`);
      }
      return;
    }
    const expectedRgba = snapshot.resolvedExpectedColors[resolvedKey];
    if (!colorsMatch(actualRgba, expectedRgba)) {
      failures.push(
        `${propName} 不一致：期望 ${expected}（解析为 ${expectedRgba?.raw ?? '无法解析'}），实际 ${actualStr}`,
      );
    }
  };

  checkColorProp(
    'backgroundColor',
    expectedChecks.backgroundColor,
    'backgroundColor',
    snapshot.computed.backgroundColor,
    snapshot.computed.backgroundColorRgba,
  );
  checkColorProp(
    'color',
    expectedChecks.color,
    'color',
    snapshot.computed.color,
    snapshot.computed.colorRgba,
  );
  checkColorProp(
    'borderColor',
    expectedChecks.borderColor,
    'borderColor',
    snapshot.computed.borderColor,
    snapshot.computed.borderColorRgba,
  );

  if (matchesRootToken.backgroundColor) {
    checkColorProp(
      `backgroundColor (${matchesRootToken.backgroundColor})`,
      `var(${matchesRootToken.backgroundColor})`,
      'rootBackgroundColor',
      snapshot.computed.backgroundColor,
      snapshot.computed.backgroundColorRgba,
    );
  }
  if (matchesRootToken.color) {
    checkColorProp(
      `color (${matchesRootToken.color})`,
      `var(${matchesRootToken.color})`,
      'rootColor',
      snapshot.computed.color,
      snapshot.computed.colorRgba,
    );
  }
  if (matchesRootToken.borderColor) {
    checkColorProp(
      `borderColor (${matchesRootToken.borderColor})`,
      `var(${matchesRootToken.borderColor})`,
      'rootBorderColor',
      snapshot.computed.borderColor,
      snapshot.computed.borderColorRgba,
    );
  }

  if (expectedChecks.backdropFilter !== undefined) {
    const expected = expectedChecks.backdropFilter;
    const actual = snapshot.computed.backdropFilter;
    if (typeof expected === 'function') {
      if (!expected(actual, snapshot)) {
        failures.push(`backdropFilter 自定义校验未通过（实际 ${actual}）`);
      }
    } else if (expected instanceof RegExp) {
      if (!expected.test(actual)) {
        failures.push(`backdropFilter 不匹配 ${expected}（实际 ${actual}）`);
      }
    } else if (String(actual).trim() !== String(expected).trim()) {
      failures.push(`backdropFilter 不一致：期望 ${expected}，实际 ${actual}`);
    }
  }

  const checkBlurNumber = (expectedBlurPx, labelSuffix = '') => {
    const actualBlurPx = snapshot.computed.backdropBlurPx;
    if (actualBlurPx === null || Math.abs(actualBlurPx - expectedBlurPx) > pxTolerance) {
      failures.push(
        `backdrop-filter blur${labelSuffix} 不一致：期望 ${expectedBlurPx}px，实际 ${snapshot.computed.backdropFilter}（解析为 ${actualBlurPx}px）`,
      );
    }
  };

  if (expectedChecks.backdropBlurPx !== undefined) {
    const raw = expectedChecks.backdropBlurPx;
    const expectedNum =
      typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw.startsWith('var(')
          ? Number.parseFloat(snapshot.rootTokens[raw.slice(4, -1).trim()] ?? '')
          : Number.parseFloat(String(raw));
    checkBlurNumber(expectedNum);
  }

  if (matchesRootToken.backdropBlur) {
    const tokenName = matchesRootToken.backdropBlur;
    const tokenVal = snapshot.rootTokens[tokenName];
    const expectedNum = Number.parseFloat(tokenVal ?? '');
    checkBlurNumber(expectedNum, ` (${tokenName}=${tokenVal})`);
  }

  const checkRadius = (expectedRadius, labelSuffix = '') => {
    if (expectedRadius instanceof RegExp) {
      if (!expectedRadius.test(snapshot.computed.borderRadius)) {
        failures.push(`borderRadius${labelSuffix} 不匹配 ${expectedRadius}（实际 ${snapshot.computed.borderRadius}）`);
      }
      return;
    }
    const expectedNum =
      typeof expectedRadius === 'number'
        ? expectedRadius
        : Number.parseFloat(String(expectedRadius));
    const actualNum = snapshot.computed.borderRadiusPx;
    if (
      !Number.isFinite(expectedNum) ||
      actualNum === null ||
      Math.abs(actualNum - expectedNum) > pxTolerance
    ) {
      failures.push(
        `borderRadius${labelSuffix} 不一致：期望 ${expectedRadius}，实际 ${snapshot.computed.borderRadius}`,
      );
    }
  };

  if (expectedChecks.borderRadius !== undefined) {
    checkRadius(expectedChecks.borderRadius);
  }
  if (matchesRootToken.borderRadius) {
    const tokenName = matchesRootToken.borderRadius;
    const tokenVal = snapshot.rootTokens[tokenName];
    checkRadius(tokenVal, ` (${tokenName}=${tokenVal})`);
  }

  if (failures.length > 0) {
    throw new Error(
      `计算样式令牌断言失败：「${targetName}」（${snapshot.isDark ? '深色模式' : '浅色模式'}）${failures.join('；')}。当前根变量：${JSON.stringify(snapshot.rootTokens)}`,
    );
  }

  return snapshot;
}

/**
 * Verifies that inner text labels matching childSelector inside containerLocator
 * fit within their rendered bounds without horizontal clipping or ellipsis truncation.
 */
export async function assertNoTextTruncation(page, containerLocator, childSelector, options = {}) {
  const {
    label,
    tolerance = 1,
    checkVertical = false,
    checkContainerBounds = true,
    minMatches = 1,
    waitVisibleTimeout = 5_000,
  } = options;

  const containerName = describeTarget(containerLocator, label);
  const container = toLocator(page, containerLocator);

  try {
    await container.waitFor({ state: 'visible', timeout: waitVisibleTimeout });
  } catch {
    throw new Error(`文本防截断断言失败：容器「${containerName}」不可见或未挂载`);
  }

  const report = await container.evaluate(
    (root, cfg) => {
      const rootRect = root.getBoundingClientRect();
      const nodes = [...root.querySelectorAll(cfg.childSelector)];
      const truncated = [];
      let checkedCount = 0;

      for (const node of nodes) {
        if (!(node instanceof HTMLElement)) continue;
        const text = (node.innerText || node.textContent || '').trim();
        if (!text) continue;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = node.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        checkedCount += 1;

        const horizontalOverflow = node.scrollWidth - node.clientWidth;
        const verticalOverflow = node.scrollHeight - node.clientHeight;
        const exceedsContainerRight = cfg.checkContainerBounds && rect.right > rootRect.right + cfg.tolerance;
        const exceedsContainerLeft = cfg.checkContainerBounds && rect.left < rootRect.left - cfg.tolerance;

        const isHorizontallyTruncated = horizontalOverflow > cfg.tolerance;
        const isVerticallyTruncated = cfg.checkVertical && verticalOverflow > cfg.tolerance;

        if (isHorizontallyTruncated || isVerticallyTruncated || exceedsContainerRight || exceedsContainerLeft) {
          const parentDate = node.closest('[data-calendar-date]')?.getAttribute('data-calendar-date') ?? null;
          truncated.push({
            text: text.slice(0, 40),
            parentDate,
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth,
            scrollHeight: node.scrollHeight,
            clientHeight: node.clientHeight,
            textOverflow: style.textOverflow,
            overflowX: style.overflowX,
            exceedsContainer: exceedsContainerRight || exceedsContainerLeft,
          });
        }
      }

      return {
        checkedCount,
        truncated,
      };
    },
    { childSelector, tolerance, checkVertical, checkContainerBounds },
  );

  if (report.checkedCount < minMatches) {
    throw new Error(
      `文本防截断断言失败：容器「${containerName}」中匹配「${childSelector}」的可见文本元素仅 ${report.checkedCount} 个（至少需要 ${minMatches} 个）`,
    );
  }

  if (report.truncated.length > 0) {
    const samples = report.truncated
      .slice(0, 8)
      .map((item) => {
        const prefix = item.parentDate ? `[${item.parentDate}] ` : '';
        const reasons = [];
        if (item.scrollWidth > item.clientWidth + tolerance) {
          reasons.push(`横向溢出 scrollWidth=${item.scrollWidth} > clientWidth=${item.clientWidth} (${item.textOverflow}/${item.overflowX})`);
        }
        if (checkVertical && item.scrollHeight > item.clientHeight + tolerance) {
          reasons.push(`纵向溢出 scrollHeight=${item.scrollHeight} > clientHeight=${item.clientHeight}`);
        }
        if (item.exceedsContainer) {
          reasons.push('超出父容器水平边界');
        }
        return `${prefix}「${item.text}」(${reasons.join(', ')})`;
      })
      .join('；');

    throw new Error(
      `文本防截断断言失败：容器「${containerName}」共检查 ${report.checkedCount} 个文本元素，发现 ${report.truncated.length} 处截断或溢出：${samples}`,
    );
  }

  return report;
}
