import fs from 'fs';
import path from 'path';

/**
 * Playwright globalSetup — runs BEFORE every test execution.
 * Works with both `npx playwright test` and `npm run test`.
 * Cleans old Allure results and reports so each run generates fresh data.
 */
async function globalSetup() {
  const dirsToClean = [
    path.resolve('reports/allure-results'),
    path.resolve('reports/allure-report'),
  ];

  for (const dir of dirsToClean) {
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
      console.log(`Cleaned: ${dir}`);
    }
  }
}

export default globalSetup;
