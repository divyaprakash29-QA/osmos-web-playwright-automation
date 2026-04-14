import { test, expect } from '../../fixtures/BaseFixture/loginApplicationWithTokenId.fixture.js';
import { CampaignTablePage } from '../../pages/BYOT/campaignTable.page.js';
import { BrowserUtils } from '../../utils/playwrightUtils/browserUtils.js';

test.describe('Campaign Table — Add Filter: per-column × all-operators walk', () => {

  test('Verify Add Filter returns correct results for every column × every operator', async ({ loginWithToken }) => {
    // Extended timeout for full column × operator matrix run
    test.setTimeout(2400000);

    // Page objects for the primary tab and its duplicate (used as baseline)
    const campaignTable = new CampaignTablePage(loginWithToken);
    let duplicatePage;
    let campaignTableDuplicate;

    // Setup: open a duplicate tab and enable all columns on both tabs
    await test.step('Setup: open duplicate tab and enable every column on both tabs', async () => {
      duplicatePage = await BrowserUtils.openDuplicateTab(loginWithToken);
      await BrowserUtils.switchToTab(duplicatePage);

      campaignTableDuplicate = new CampaignTablePage(duplicatePage);
      await campaignTableDuplicate.addRemoveColumnsAndCheckAll();

      await BrowserUtils.switchToTab(loginWithToken);
      await campaignTable.addRemoveColumnsAndCheckAll();
    });

    // Open the filter UI once before iterating
    await test.step('Open Add Filter and column dropdown', async () => {
      await campaignTable.filter.clickAddFilter();
      await campaignTable.filter.clickFilterSelectedColumnName();
    });

    // Iterate every column × every operator; each pair runs as a nested test.step
    // Soft assertions let the loop continue so all broken combinations surface in one run
    const columnStatusMap = await campaignTable.filter.iterateAllColumnAndOperatorOptions(
      campaignTableDuplicate.filter,
      test.step
    );

    // Summary of pass/fail status per column × operator
    console.log('Column Status Map:', JSON.stringify(columnStatusMap, null, 2));
  });

});
