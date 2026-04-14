import { test as base, expect } from '@playwright/test';

// Determine environment
let envName;

if (process.env.TEST_ENV) {
  envName = process.env.TEST_ENV.toLowerCase();
} else {
  const { CONFIG } = await import('../../config/config.js');
  envName = CONFIG.environment.toLowerCase();
}

// Map environment
const envMap = {
  dev: () => import('../../config/env.dev.js'),
  qa: () => import('../../config/env.qa.js'),
};

// Validate environment
if (!envMap[envName]) {
  throw new Error(`Environment "${envName}" not found. Use dev or qa`);
}

// Load ENV
const { ENV } = await envMap[envName]();

export const test = base.extend({

  env: async ({}, use) => {
    await use(ENV);
  },

  loginWithToken: async ({ page }, use) => {

    // ✅ Step 1: Navigate to base URL to establish the origin
    await page.goto(ENV.BASE_URL, { waitUntil: 'domcontentloaded' });

    // ✅ Step 2: Inject token into localStorage on the correct origin
    await page.evaluate((token) => {
      window.localStorage.setItem('UA_TOKEN', token);
    }, ENV.UA_TOKEN);

    // ✅ Step 3: Now navigate to the protected BYOT page
    await page.goto(`${ENV.BASE_URL}/campaigns/byot`, {
      waitUntil: 'domcontentloaded',
    });

    await page.waitForLoadState('load');

    // ✅ Token validation — check URL redirect and page text (case-insensitive)
    const currentUrl = page.url();
    const isRedirectedToLogin =
      currentUrl.includes('/login') ||
      currentUrl.includes('/auth') ||
      !currentUrl.includes('/campaigns/byot');

    const isTokenExpiredText =
      (await page.locator('text=token expired').first().isVisible().catch(() => false)) ||
      (await page.locator('text=unauthorized').first().isVisible().catch(() => false)) ||
      (await page.locator('text=invalid token').first().isVisible().catch(() => false)) ||
      (await page.locator('text=session expired').first().isVisible().catch(() => false)) ||
      (await page.locator('text=sign in').first().isVisible().catch(() => false)) ||
      (await page.locator('text=log in').first().isVisible().catch(() => false));

    if (isRedirectedToLogin || isTokenExpiredText) {
      throw new Error(`Token expired or invalid. Please update UA_TOKEN. (Current URL: ${currentUrl})`);
    }

    // ✅ Step 5: Verify authenticated content is actually loaded
    try {
      await page.waitForResponse(
        (response) => response.status() === 200 && response.url().includes('/campaign'),
        { timeout: 15000 }
      );
    } catch {
      // If no API response, fallback: check that authenticated UI element is present
      const hasAuthenticatedContent = await page.locator('[class*="campaign"], [class*="table"], [data-testid]').first().isVisible({ timeout: 10000 }).catch(() => false);
      if (!hasAuthenticatedContent) {
        throw new Error(`Token may be invalid — no authenticated content loaded. (Current URL: ${page.url()})`);
      }
    }

    await use(page);
  },
});

export { expect };