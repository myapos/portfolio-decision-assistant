import { expect, test } from './support/test';

test('should require authentication before displaying portfolio data', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Portfolio positions' }),
  ).not.toBeVisible();
});
