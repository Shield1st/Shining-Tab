export default async function smoke(t) {
  await t.reload();
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });
  await t.page.waitForTimeout(500);

  const screenshot = await t.shot('home');
  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.log('home screenshot:', screenshot);

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const tabs = await t.page.getByRole('tab').allTextContents();
  t.assert(
    JSON.stringify(tabs) === JSON.stringify(['壁纸', '外观', '组件', '搜索', '数据']),
    `设置分栏文案异常: ${tabs}`,
  );
  await t.shot('settings');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
}
