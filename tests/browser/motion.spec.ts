import { test, expect } from '@playwright/test';

test('快速切换指示器、退出浮层与恢复焦点', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/showcase/');
  const group = page.getByRole('group', { name: '运行方式', exact: true });
  await group.scrollIntoViewIfNeeded();
  for (const name of ['手动', '离线', '自动', '离线'])
    await group.getByRole('button', { name, exact: true }).click({ force: true });
  await expect(group.getByRole('button', { name: '离线', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(() =>
      group.evaluate(
        (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      ),
    )
    .toBe(0);
  const rects = await group.evaluate((el) => {
    const a = el.querySelector('.active')!.getBoundingClientRect(),
      b = el.querySelector('.selection-track-indicator')!.getBoundingClientRect();
    return Math.abs(a.x - b.x) + Math.abs(a.width - b.width);
  });
  expect(rects).toBeLessThan(2);
  await page.getByRole('button', { name: '打开对话框', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '删除示例项目？' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: '打开对话框', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '打开计划日期选择' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '打开计划日期选择' }).click();
  await expect(page.getByRole('dialog', { name: '计划日期选择' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('减少动效即时反馈、压力场景停止后不再更新', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/showcase/performance.html');
  await page.getByRole('button', { name: '开始更新' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).qsPerformance.readingTicks))
    .toBeGreaterThan(5);
  await page.getByRole('button', { name: '停止更新' }).click();
  const before = await page.evaluate(() => ({ ...(window as any).qsPerformance }));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => ({ ...(window as any).qsPerformance }))).toEqual(before);
  await page.getByRole('button', { name: '打开秒精度时间选择' }).click();
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    ),
  ).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('菜单悬停只叠状态层、键盘导航保留焦点环；进度条按比例平移；主题经视图过渡切换', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/showcase/');
  await page.getByRole('button', { name: '更多操作' }).click();
  const copy = page.getByRole('menuitem', { name: '创建副本' });
  await copy.hover();
  await expect(copy).toBeFocused();
  await expect(copy).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('ArrowDown');
  const remove = page.getByRole('menuitem', { name: '删除项目' });
  await expect(remove).toBeFocused();
  await expect(remove).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  const ratio = () =>
    page
      .locator('#feedback .qs-progress:not(.qs-indeterminate)')
      .first()
      .evaluate((track) => {
        const box = track.getBoundingClientRect();
        const fill = track.querySelector('i')!.getBoundingClientRect();
        return {
          expected: Number(getComputedStyle(track).getPropertyValue('--v')),
          actual: (fill.right - box.left) / box.width,
          left: fill.left - box.left,
        };
      });
  await expect
    .poll(async () => Math.abs((await ratio()).actual - (await ratio()).expected))
    .toBeLessThan(0.01);
  expect((await ratio()).left).toBeLessThan(0);
  const transitions = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let seen = 0;
        const started = performance.now();
        const poll = () => {
          seen = Math.max(
            seen,
            document
              .getAnimations()
              .filter((animation) =>
                (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith(
                  '::view-transition',
                ),
              ).length,
          );
          if (!seen && performance.now() - started < 5000) requestAnimationFrame(poll);
          else resolve(seen);
        };
        poll();
      }),
  );
  await page.getByRole('combobox', { name: '主题', exact: true }).click();
  await page.getByRole('option', { name: '浅色主题', exact: true }).click();
  await expect(page.locator('.qs-root')).toHaveAttribute('data-theme', 'light');
  expect(await transitions).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
