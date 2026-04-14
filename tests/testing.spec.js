import { test, expect } from '../fixtures/BaseFixture/loginApplicationWithTokenId.fixture.js';
import { CampaignTablePage } from '../pages/BYOT/campaignTable.page.js';
import { BrowserUtils } from '../utils/playwrightUtils/browserUtils.js';

const TARGET_COLUMN = 'Total Product Orders';

test('Verify Add Filter on "Total Product Orders" — iterate all operators and assert', async ({ loginWithToken }) => {
  test.setTimeout(600000);

  const campaignTable = new CampaignTablePage(loginWithToken);

  // Step 1: Open a duplicate tab (used to read raw column data independently)
  const duplicatePage = await BrowserUtils.openDuplicateTab(loginWithToken);

  // Step 2: On duplicate tab — ensure every column is visible
  await BrowserUtils.switchToTab(duplicatePage);
  const campaignTableDuplicate = new CampaignTablePage(duplicatePage);
  await campaignTableDuplicate.addRemoveColumnsAndCheckAll();

  // Step 3: Switch back to original tab — ensure every column is visible
  await BrowserUtils.switchToTab(loginWithToken);
  await campaignTable.addRemoveColumnsAndCheckAll();

  // Step 4: Open Add Filter → column dropdown
  await campaignTable.filter.clickAddFilter();
  await campaignTable.filter.clickFilterSelectedColumnName();

  // Step 5: Select TARGET_COLUMN by visible text.
  // The dropdown is virtualized — selecting by index is unsafe because
  // scrollIntoView re-renders the option list and shifts what `nth(i)`
  // resolves to. Use a strict text match plus scrollIntoViewIfNeeded so
  // the click always lands on the intended option.
  await campaignTable.filter.dropdownOptions.first().waitFor();
  const targetOption = campaignTable.filter.dropdownOptions
    .filter({ hasText: new RegExp(`^\\s*${TARGET_COLUMN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) })
    .first();

  // Scroll the option into view inside the virtualized list, then click.
  // Repeat scroll-to-bottom until the option becomes visible (handles long lists).
  const maxScrollAttempts = 20;
  for (let attempt = 0; attempt < maxScrollAttempts; attempt++) {
    if (await targetOption.isVisible().catch(() => false)) break;
    await campaignTable.filter.scrollDropdownToBottom();
    await new Promise(r => setTimeout(r, 200));
  }
  await targetOption.scrollIntoViewIfNeeded();
  await targetOption.click();

  const columnName = (await campaignTable.filter.filterSelectedColumnName.innerText()).trim();
  expect(columnName).toBe(TARGET_COLUMN);

  // Step 7: Fetch raw column data from the duplicate tab to classify BLANK vs DATA_PRESENT
  await BrowserUtils.switchToTab(campaignTableDuplicate.page);
  const columnData = await campaignTableDuplicate.getCampaignTableColumnDataRaw(TARGET_COLUMN);
  const columnStatus = campaignTable.filter.getColumnDataStatus(TARGET_COLUMN, columnData);
  await BrowserUtils.switchToTab(loginWithToken);

  // Step 8: Open operator dropdown and iterate ALL operators — call
  //         processOneOperator() on the filter component so that the
  //         existing assertFilterResult() logic runs (including the
  //         "No Data Available" exact-match check for BLANK columns).
  await campaignTable.filter.clickFilterOperator();
  const operatorCount = await campaignTable.filter.getDropdownOptionsCount();
  expect(operatorCount, `No operators found for "${TARGET_COLUMN}"`).toBeGreaterThan(0);

  for (let j = 0; j < operatorCount; j++) {
    await campaignTable.filter.processOneOperator(j, operatorCount, columnStatus);
  }

  console.log(`Column Status for "${TARGET_COLUMN}":`, JSON.stringify(columnStatus, null, 2));
});
