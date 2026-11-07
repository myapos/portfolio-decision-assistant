import {
  mockOwnedPortfolioResponse,
  mockPortfolioValuationResponse,
} from './support/mock-portfolio-response';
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
  await page.route('**/api/portfolio/**', (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === '/api/portfolio/accounts/positions') {
      return route.fulfill({ json: mockOwnedPortfolioResponse });
    }
    if (pathname === '/api/portfolio/valuation') {
      return route.fulfill({ json: mockPortfolioValuationResponse });
    }
    if (
      pathname === '/api/portfolio/synchronization' &&
      request.method() === 'POST'
    ) {
      return route.fulfill({
        status: 202,
        json: { disposition: 'started', status: { state: 'idle' } },
      });
    }
    return route.fulfill({ status: 404, json: { message: 'Not found' } });
  });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Portfolio positions' }),
  ).toBeVisible();
});

test('should restore the authenticated session after a page reload', async ({
  page,
}) => {
  await expect(page.getByText('ACME')).toBeVisible();

  await page.reload();

  await expect(
    page.getByRole('heading', { name: 'Portfolio positions' }),
  ).toBeVisible();
  await expect(page.getByText('ACME')).toBeVisible();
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

test('should remove protected content after sign out', async ({ page }) => {
  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Portfolio positions' }),
  ).not.toBeVisible();
});
