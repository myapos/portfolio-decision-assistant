import { expect, test } from './support/test';

test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: 'pda-e2e-authenticated',
      value: 'true',
      domain: 'portfolio-assistant.test',
      path: '/',
      secure: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Your portfolio' }),
  ).toBeVisible();
});

test('should restore the authenticated session after a page reload', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Current positions table' })
      .getByText('ACME'),
  ).toBeVisible();

  await page.reload();

  await expect(
    page.getByRole('heading', { name: 'Your portfolio' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/portfolio\/accounts$/);
  await expect(
    page
      .getByRole('region', { name: 'Current positions table' })
      .getByText('ACME'),
  ).toBeVisible();
});

test('should keep authentication tokens out of local storage', async ({
  page,
}) => {
  const entries = await page.evaluate(() => Object.entries(localStorage));

  expect(entries.map(([key]) => key)).not.toEqual(
    expect.arrayContaining([expect.stringMatching(/auth|token/i)]),
  );
  expect(entries.map(([, value]) => value)).not.toEqual(
    expect.arrayContaining([expect.stringMatching(/^eyJ/)]),
  );
});

test('shows cash-flow-adjusted performance and explains a skipped snapshot', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Performance', exact: true }).click();
  const performance = page.getByRole('region', {
    name: 'Portfolio performance',
  });
  await expect(performance.getByText('9.52%')).toBeVisible();
  await expect(performance.getByText(/1 external cash flow/i)).toBeVisible();
  await expect(performance.getByText(/not annualized/i)).toBeVisible();

  const theme = page.getByRole('combobox', { name: 'Color theme' });
  await theme.selectOption('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(performance.getByText('9.52%')).toBeVisible();
  await theme.selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(performance.getByText('9.52%')).toBeVisible();

  await performance.getByRole('button', { name: 'Capture snapshot' }).focus();
  await page.keyboard.press('Enter');

  await expect(
    performance.getByText(/snapshot skipped.*market value unavailable/i),
  ).toBeVisible();
});

test('uses compact navigation and record cards on a small screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });

  const sectionMenu = page.getByText('Portfolio section: Overview');
  await expect(sectionMenu).toBeVisible();
  await sectionMenu.click();
  await page.getByRole('link', { name: 'Accounts', exact: true }).click();

  await expect(page).toHaveURL(/\/portfolio\/accounts$/);
  await expect(
    page
      .getByRole('list', { name: 'Current positions', exact: true })
      .getByText('ACME'),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Current positions table' }),
  ).toBeHidden();
});

test('should remove protected content after sign out', async ({ page }) => {
  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Your portfolio', exact: true }),
  ).not.toBeVisible();
});
