import { expect, test as base } from '@playwright/test';

interface DemoFixtures {
  readonly scenarioPause: void;
}

const scenarioPause = Number(process.env.PDA_E2E_SCENARIO_PAUSE ?? 0);

export const test = base.extend<DemoFixtures>({
  scenarioPause: [
    async ({ page }, use) => {
      await use();
      if (scenarioPause > 0) await page.waitForTimeout(scenarioPause);
    },
    { auto: true },
  ],
});

export { expect };
