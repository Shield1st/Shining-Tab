// QA 真实网络：通过界面添加快捷方式后，图标是否成功加载（favicon / CSP）。
export default async function qaRealAddShortcut(t) {
  await t.clearAll();
  await t.reload();
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(300);
  await t.page.mouse.click(300, 700, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();
  const dialog = t.page.getByRole('dialog');
  const inputs = dialog.locator('input[type="text"]');
  await inputs.nth(0).fill('github.com');
  await inputs.nth(1).fill('GitHubReal');
  await dialog.getByText('确认添加', { exact: true }).click();
  await t.page.waitForTimeout(4000);
  const shortcut = await t.page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-widget-type="shortcut"]')].at(-1);
    if (!el) return null;
    const img = el.querySelector('img');
    const letter = [...el.querySelectorAll('span, div')].map((node) => node.textContent?.trim()).filter(Boolean).slice(0, 5);
    return {
      html: el.innerHTML.slice(0, 700),
      img: img ? { src: img.getAttribute('src')?.slice(0, 120), complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight } : null,
      texts: letter,
    };
  });
  t.log('REAL SHORTCUT', JSON.stringify(shortcut, null, 1));
  t.log('CONSOLE ERRORS', JSON.stringify(t.consoleErrors.slice(0, 8), null, 1));
  await t.shot('P0-real-shortcut');
}
