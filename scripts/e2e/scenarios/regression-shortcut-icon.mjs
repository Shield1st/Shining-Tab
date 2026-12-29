// B11 回归：扩展 CSP 的 img-src 允许 https:，快捷方式图标回退不再被拦截。
export default async function regressionShortcutIcon(t) {
  const ICON = 'scripts/e2e/fixtures/test-wallpaper.png';
  await t.route('**/faviconV2*', () => ({ path: ICON, contentType: 'image/png' }));
  await t.route('https://icon.example.com/favicon.ico', () => ({ path: ICON, contentType: 'image/png' }));

  await t.clearAll();
  await t.reload();
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(300);
  await t.page.mouse.click(300, 700, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();
  const dialog = t.page.getByRole('dialog');
  const inputs = dialog.locator('input[type="text"]');
  await inputs.nth(0).fill('icon.example.com');
  await inputs.nth(1).fill('https 图标测试');
  await dialog.getByText('确认添加', { exact: true }).click();
  await t.page.waitForTimeout(500);

  const img = t.page.locator('[data-widget-type="shortcut"] img').last();
  await img.waitFor({ state: 'visible', timeout: 15_000 });
  await t.page.waitForFunction(
    () => {
      const element = [...document.querySelectorAll('[data-widget-type="shortcut"] img')].at(-1);
      return Boolean(element) && element.complete && element.naturalWidth > 0;
    },
    undefined,
    { timeout: 15_000 },
  );
  const details = await img.evaluate((element) => ({
    src: element.getAttribute('src')?.slice(0, 120),
    naturalWidth: element.naturalWidth,
    naturalHeight: element.naturalHeight,
  }));
  t.log('SHORTCUT ICON', JSON.stringify(details));
  t.assert(details.naturalWidth > 0, `快捷方式图标应加载成功，实际 ${JSON.stringify(details)}`);

  const cspErrors = t.consoleErrors.filter((message) =>
    /Content Security Policy|Refused to load|violates the following/im.test(message),
  );
  t.log('CSP ERRORS', JSON.stringify(cspErrors));
  t.assert(cspErrors.length === 0, `控制台不应有 CSP 错误：${JSON.stringify(cspErrors)}`);
  await t.shot('10-shortcut-icon');
}
