import { expect, test } from './support/test';

test('should require authentication before displaying portfolio data', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Your portfolio', exact: true }),
  ).not.toBeVisible();
});

test('should create the test session from the sign-in action', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(
    page.getByRole('heading', { name: 'Your portfolio', exact: true }),
  ).toBeVisible();
});
