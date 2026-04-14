// pages/campaignTable.page.js
//
// Page model for the BYOT Campaign dashboard table.
// Owns ONLY table-level concerns: table reads, the Add/Remove Columns menu,
// and the No-Data state. All filter-flow concerns (filter UI, date/time
// pickers, column × operator walk, assertions) live in CampaignFilterComponent
// and are exposed here via `this.filter` for reuse across other tables.

import logger from '../../utils/logger.js';
import { WaitHelper } from '../../utils/playwrightUtils/wait.helper.js';
import { TableUtils } from '../../utils/playwrightUtils/tableUtils.js';
import { CampaignFilterComponent } from '../../components/CampaignFilter.component.js';

const TABLE_ROOT = "//div[@id='BYOT_DASHBOARD_CAMPAIGN_TABLE']";

export class CampaignTablePage {
  constructor(page) {
    this.page = page;

    // ── Table locators ────────────────────────────────────────────────
    this.campaignTableColumnHeaders = page.locator(`${TABLE_ROOT}//thead//tr//th`);
    this.campaignTableRows = page.locator(`${TABLE_ROOT}//tbody//tr`);
    this.tableScrollContainer = page.locator(`${TABLE_ROOT}//table/parent::div`);

    // ── Add/Remove Columns locators ───────────────────────────────────
    this.addRemoveColumnsButton = page.locator(`${TABLE_ROOT}//div//span[@class='icon dynamic-col-icon fs-20']`);
    this.addRemoveColumnOptions = page.locator(
      "//div[contains(@class,'Select__menu-list')]//div[contains(@class,'Select__option')]//span"
    );
    // Shared react-select scroll container — used by the Add/Remove Columns menu
    this.dropdownScrollbar = page.locator("//div[contains(@class,'Select__menu-list')]");

    // ── Empty-state locator ───────────────────────────────────────────
    this.noDataText = page.locator("text='No Data Available'");

    // ── Filter component (owns all filter-flow concerns) ──────────────
    this.filter = new CampaignFilterComponent(page, TABLE_ROOT);
  }

  // ════════════════════════════════════════
  //  ADD/REMOVE COLUMNS
  // ════════════════════════════════════════

  async clickAddRemoveColumns() {
    await this.addRemoveColumnsButton.click();
  }

  // Scroll the open react-select menu to the bottom to load all options
  async scrollDropdownToBottom() {
    await this.dropdownScrollbar.evaluate(el => el.scrollTop = el.scrollHeight);
  }

  // Open the Add/Remove Columns menu and enable every column option
  async addRemoveColumnsAndCheckAll() {
    await this.clickAddRemoveColumns();
    await this.checkAllUncheckedColumnOptions();
  }

  // Click every option that isn't already selected or disabled
  async checkAllUncheckedColumnOptions() {
    await this.addRemoveColumnOptions.first().waitFor();
    await this.scrollDropdownToBottom();
    await WaitHelper.waitForTimeout(120);
    const count = await this.addRemoveColumnOptions.count();
    for (let i = 0; i < count; i++) {
      const option = this.addRemoveColumnOptions.nth(i);
      const optionClass = await option.locator('xpath=ancestor::div[contains(@class,"Select__option")]').getAttribute('class');
      if (optionClass.includes('selected') || optionClass.includes('disabled')) continue;
      await option.click();
      await WaitHelper.waitForTimeout(120);
    }
  }

  // ════════════════════════════════════════
  //  TABLE DATA
  // ════════════════════════════════════════

  // Read column values with empty cells normalized
  async getCampaignTableColumnData(columnName) {
    const columnValues = await TableUtils.getColumnData({
      headerLocator: this.campaignTableColumnHeaders,
      rowLocator: this.campaignTableRows,
      columnName,
      scrollContainerLocator: this.tableScrollContainer,
      normalizeEmpty: true
    });
    logger.info(`Campaign Table [${columnName}] Data: ${JSON.stringify(columnValues)}`);
    return columnValues;
  }

  // Read raw column values (no empty-cell normalization)
  async getCampaignTableColumnDataRaw(columnName) {
    const columnValues = await TableUtils.getColumnData({
      headerLocator: this.campaignTableColumnHeaders,
      rowLocator: this.campaignTableRows,
      columnName,
      scrollContainerLocator: this.tableScrollContainer,
      normalizeEmpty: false
    });
    logger.info(`Campaign Table [${columnName}] Raw Data: ${JSON.stringify(columnValues)}`);
    return columnValues;
  }

  // ════════════════════════════════════════
  //  EMPTY STATE
  // ════════════════════════════════════════

  async isNoDataVisible() {
    try {
      return await this.noDataText.isVisible({ timeout: 3000 });
    } catch {
      return false;
    }
  }
}
