// components/CampaignFilter.component.js
//
// Reusable filter component for any table that uses the common Pendo
// "Add Filter" pill UI. Owns filter locators, filter actions, the shared
// react-select dropdown helpers, and the date/time pickers that the filter
// value input drives into. Also owns the column x operator walk and the
// post-apply assertion, since those are filter-flow concerns.
//
// The constructor takes the table root XPath so the same component works
// against different tables (primary tab, duplicate tab, other dashboards).

import { expect } from '@playwright/test';
import logger from '../utils/logger.js';
import { WaitHelper } from '../utils/playwrightUtils/wait.helper.js';
import { TableUtils } from '../utils/playwrightUtils/tableUtils.js';
import { BrowserUtils } from '../utils/playwrightUtils/browserUtils.js';
import { TestDataUtils } from '../utils/playwrightUtils/testDataUtils.js';
import {
  parseDateTimeForPicker,
  formatTodayAsTableDateTime,
} from '../utils/playwrightUtils/datepickerUtils.js';

export class CampaignFilterComponent {
  /**
   * @param {import('@playwright/test').Page} page
   * @param {string} tableRoot  XPath of the table root (e.g. "//div[@id='BYOT_DASHBOARD_CAMPAIGN_TABLE']")
   */
  constructor(page, tableRoot) {
    this.page = page;
    this.tableRoot = tableRoot;

    // ── Filter UI locators ────────────────────────────────────────────
    this.addFilterButton = page.locator(`${tableRoot}//button[contains(@class,'pill-filter-add-button')]`);
    this.filterSelectedColumnName = page.locator(
      "//div[contains(@class,'pendo-event-tracker-common-form-component-filters-0-key')]//button[contains(@type,'button')]"
    );
    this.filterOperator = page.locator(
      "//div[contains(@class,'pendo-event-tracker-common-form-component-filters-0-operator')]"
    );
    this.filterValueInput = page.locator(
      "//div[contains(@class,'input-wrapper  undefined false false false border-padding')]//input"
    );
    this.filterValueDropdownButton = page.locator(
      "//div[contains(@class,'pendo-event-tracker-common-form-component-filters-0-value')]//button"
    );
    this.filterValueDropdownOptions = page.locator(
      '//div[contains(@class,"Select__menu")]//div[contains(@class,"Select__menu-list--is-multi")]/descendant::span'
    );
    this.filterValueDropdownOptionsSingle = page.locator(
      '//div[contains(@class,"Select__menu")]//div[contains(@class,"Select__menu-list") and not(contains(@class,"is-multi"))]//div[contains(@class,"Select__option")]'
    );
    this.filterApplyButton = page.locator("//button[contains(@class,'filter-apply-btn')]");
    this.appliedFilterPill = page.locator(
      "//div[contains(@class,'pill-list undefined')]//span[contains(@class,'undefined')]"
    );

    // ── Shared react-select dropdown (column/operator/value menus) ────
    this.dropdownOptions = page.locator(
      "//div[contains(@id,'react-select') and contains(@id,'listbox')]//div[contains(@class,'option')]"
    );
    this.dropdownScrollbar = page.locator("//div[contains(@class,'Select__menu-list')]");

    // ── Date picker ───────────────────────────────────────────────────
    this.datepickerInput = page.locator("//div[contains(@class,'date-picker-input-wrapper')]");
    this.monthDropdown = page.locator(
      "//div[@class='os-select-dropdown select-dropdown os-mr month-dropdown css-b62m3t-container']//div[@class='Select__indicators css-1wy0on6']"
    );
    this.monthOptions = page.locator(
      "//div[@class='os-select-dropdown select-dropdown os-mr month-dropdown css-b62m3t-container']//div[@class='Select__menu-list css-qr46ko']//div"
    );
    this.yearDropdown = page.locator(
      "//div[@class='os-select-dropdown select-dropdown year-dropdown css-b62m3t-container']//div[@class='Select__indicator Select__dropdown-indicator css-1xc3v61-indicatorContainer']"
    );
    this.yearOptions = page.locator(
      "//div[@class='os-select-dropdown select-dropdown year-dropdown css-b62m3t-container']//div[@class='Select__menu css-1nmdiq5-menu']//div//div"
    );
    this.datePickerDays = page.locator(
      "//div[contains(@class,'react-datepicker__day react-datepicker__day')]"
    );
    this.datepickerApplyButton = page.locator("//button[contains(@class,'pendo-track-time-picker-apply-button')]");

    // ── Time picker (24h) ─────────────────────────────────────────────
    this.timepickerHourDropdown = page.locator(
      "//div[contains(@class,'pendo-track-time-picker-hour-dropdown')]"
    );
    this.timepickerMinuteDropdown = page.locator(
      "//div[contains(@class,'pendo-track-time-picker-minute-dropdown')]"
    );

    // ── Table locators needed by assertFilterResult ───────────────────
    this.campaignTableColumnHeaders = page.locator(`${tableRoot}//thead//tr//th`);
    this.campaignTableRows = page.locator(`${tableRoot}//tbody//tr`);
    this.tableScrollContainer = page.locator(`${tableRoot}//table/parent::div`);
    this.noDataMessage = page.locator("//div[@class='d-flex-column gap-10']/descendant::span[@class='inner-label']//span");
    this.noDataText = page.locator("text='No Data Available'");
  }

  // ════════════════════════════════════════
  //  SIMPLE UI ACTIONS
  // ════════════════════════════════════════

  async clickAddFilter() {
    await this.addFilterButton.click();
  }

  async clickFilterSelectedColumnName() {
    await this.filterSelectedColumnName.click();
  }

  async clickFilterOperator() {
    await this.filterOperator.click();
  }

  async clickFilterValueDropdownButton() {
    await this.filterValueDropdownButton.click();
  }

  // Scroll the open react-select menu to the bottom to load all options
  async scrollDropdownToBottom() {
    await this.dropdownScrollbar.evaluate(el => el.scrollTop = el.scrollHeight);
  }

  async getDropdownOptionsCount() {
    await this.dropdownOptions.first().waitFor();
    return await this.dropdownOptions.count();
  }

  // Click a dropdown option by index; scrolls into view if virtualized out
  async selectDropdownOptionByIndex(index) {
    await this.dropdownOptions.first().waitFor();
    const visibleCount = await this.dropdownOptions.count();
    if (index >= visibleCount) {
      await this.scrollDropdownToBottom();
      await WaitHelper.waitForTimeout(120);
    }
    await this.dropdownOptions.nth(index).evaluate(el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await WaitHelper.waitForTimeout(60);
    await this.dropdownOptions.nth(index).click();
  }

  // Wait until the table has either hydrated non-empty rows or shown the empty state
  async waitForTableToSettle() {
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

    // networkidle can fire before cells hydrate — poll until row text appears or No Data shows
    const rootId = this._extractRootIdFromXPath();
    await this.page.waitForFunction((id) => {
      const root = id
        ? document.querySelector(`div#${id}`)
        : document.querySelector('tbody');
      if (!root) return false;

      const noData = Array.from(root.querySelectorAll('div'))
        .some(d => (d.textContent || '').trim() === 'No Data Available');
      if (noData) return true;

      const firstRow = root.querySelector('tbody tr');
      if (!firstRow) return false;
      const text = (firstRow.textContent || '').replace(/\s+/g, '').trim();
      return text.length > 0;
    }, rootId, { timeout: 10000 }).catch(() => {});

    // Settle tick for late re-renders
    await WaitHelper.waitForTimeout(120);
  }

  // Extract the @id from the tableRoot XPath, e.g. "BYOT_DASHBOARD_CAMPAIGN_TABLE"
  _extractRootIdFromXPath() {
    const match = this.tableRoot.match(/@id\s*=\s*'([^']+)'/);
    return match ? match[1] : null;
  }

  // ════════════════════════════════════════
  //  DATE PICKER
  // ════════════════════════════════════════

  // Open the datepicker and pick the given day/month/year
  async selectDateFromPicker({ day, month, year }) {
    logger.info(`Selecting date from picker: ${day} ${month} ${year}`);

    await this.datepickerInput.click();
    await WaitHelper.waitForTimeout(120);

    await this.monthDropdown.click();
    await WaitHelper.waitForTimeout(80);
    await this.monthOptions.filter({ hasText: month }).first().click();
    await WaitHelper.waitForTimeout(80);

    await this.yearDropdown.click();
    await WaitHelper.waitForTimeout(80);
    await this.yearOptions.filter({ hasText: year }).first().click();
    await WaitHelper.waitForTimeout(80);

    const dayCell = this.datePickerDays.filter({
      hasNotText: /^\s*$/,
    }).locator(`xpath=self::div[not(contains(@class,'outside-month')) and normalize-space(text())='${day}']`);
    await dayCell.click();
    await WaitHelper.waitForTimeout(80);

    logger.info(`Date selected: ${day} ${month} ${year}`);
  }

  /**
   * Pick hour24 (0-23) and minute (zero-padded) in the 24-hour time picker.
   * Minute options are discrete; the requested minute is snapped to the
   * nearest-lower available option. Returns the actually-selected values.
   *
   * @param {{ hour24: string, minute: string }} args
   */
  async selectTimeFromPicker({ hour24, minute }) {
    logger.info(`Selecting time from picker (24h): ${hour24}:${minute}`);

    // Hour — open and click matching option scoped inside the wrapper
    await this.timepickerHourDropdown.click();
    await WaitHelper.waitForTimeout(80);
    await this.timepickerHourDropdown
      .locator(`xpath=.//div[contains(@class,'Select__option') and normalize-space(text())='${hour24}']`)
      .first()
      .click();
    await WaitHelper.waitForTimeout(60);

    // Minute — snap requested minute to nearest-lower available option
    await this.timepickerMinuteDropdown.click();
    await WaitHelper.waitForTimeout(120);

    const minuteOptionLoc = this.timepickerMinuteDropdown
      .locator(`xpath=.//div[contains(@class,'Select__option')]`);
    await minuteOptionLoc.first().waitFor({ timeout: 5000 });

    const availableTexts = await minuteOptionLoc.allInnerTexts();
    const availableMinutes = availableTexts
      .map(s => s.trim())
      .filter(s => /^\d+$/.test(s))
      .map(s => parseInt(s, 10))
      .sort((a, b) => a - b);

    const requested = parseInt(minute, 10);
    let snapped = availableMinutes.filter(m => m <= requested).pop();
    if (snapped === undefined) snapped = availableMinutes[0];
    const snappedStr = snapped.toString().padStart(2, '0');

    if (snappedStr !== minute) {
      logger.info(`Minute "${minute}" not in picker options [${availableMinutes.join(',')}] — snapped to "${snappedStr}"`);
    }

    await this.timepickerMinuteDropdown
      .locator(`xpath=.//div[contains(@class,'Select__option') and normalize-space(text())='${snappedStr}']`)
      .first()
      .click();
    await WaitHelper.waitForTimeout(60);

    logger.info(`Time selected (24h): ${hour24}:${snappedStr}`);
    return { hour24, minute: snappedStr };
  }

  // ════════════════════════════════════════
  //  TABLE READ (for assertion only)
  // ════════════════════════════════════════

  // Read raw column values (no empty-cell normalization) — used by assertFilterResult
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
  //  COLUMN DATA STATUS
  // ════════════════════════════════════════

  // Classify a column as DATA_PRESENT or BLANK and return a sample value
  getColumnDataStatus(columnName, columnData) {
    const isBlank = (val) => !val || val.trim() === '' || val.trim() === '-';
    const realValues = columnData.filter(val => !isBlank(val));

    const status = realValues.length > 0 ? 'DATA_PRESENT' : 'BLANK';
    const [randomValue] = realValues.length > 0
      ? TestDataUtils.getRandomValues(realValues, 1)
      : ['0'];

    // realValues is kept so _pickValueForOperator can avoid min/max for < and >
    const result = { columnName, status, randomValue, realValues };
    logger.info(`Column Status: [${columnName}] → ${status} | randomValue="${randomValue}" | realValuesCount=${realValues.length}`);
    return result;
  }

  /**
   * Pick a random real value that is safe for the given operator:
   *   `<` excludes the column minimum, `>` excludes the column maximum,
   *   every other operator accepts any real value.
   * Non-numeric/date columns return any real value.
   */
  _pickValueForOperator(realValues, operatorText) {
    if (!Array.isArray(realValues) || realValues.length === 0) return '0';
    if (realValues.length === 1) return realValues[0];

    const toNum = (s) => {
      const str = (s || '').trim();
      if (/^-?\d+(\.\d+)?$/.test(str)) return parseFloat(str);
      if (/\d{1,2}\s+[A-Za-z]{3,}\s+\d{2,4}/.test(str)) {
        const ms = Date.parse(str);
        if (!isNaN(ms)) return ms;
      }
      return NaN;
    };

    const numbered = realValues
      .map(v => ({ v, n: toNum(v) }))
      .filter(x => !isNaN(x.n));

    // Non-numeric column → any value is safe
    if (numbered.length !== realValues.length) {
      const pick = realValues[Math.floor(Math.random() * realValues.length)];
      return pick;
    }

    const sorted = [...numbered].sort((a, b) => a.n - b.n);
    const minN = sorted[0].n;
    const maxN = sorted[sorted.length - 1].n;

    let pool = numbered;
    if (operatorText === 'less than (<)') {
      pool = numbered.filter(x => x.n > minN);
    } else if (operatorText === 'greater than (>)') {
      pool = numbered.filter(x => x.n < maxN);
    }
    if (pool.length === 0) pool = numbered; // all values equal → nothing to avoid

    const picked = pool[Math.floor(Math.random() * pool.length)].v;
    return picked;
  }

  // ════════════════════════════════════════
  //  FILTER FLOW
  // ════════════════════════════════════════

  // Open the filter-value dropdown and click a random option (multi or single select)
  async selectFilterValueFromDropdown() {
    await this.clickFilterValueDropdownButton();
    await WaitHelper.waitForTimeout(120);

    const isMulti = await this.filterValueDropdownOptions.first().isVisible({ timeout: 1200 }).catch(() => false);
    if (isMulti) {
      const count = await this.filterValueDropdownOptions.count();
      if (count > 0) {
        const idx = Math.floor(Math.random() * count);
        const text = (await this.filterValueDropdownOptions.nth(idx).innerText()).trim();
        logger.info(`[Multi-select] Selected dropdown option: ${text}`);
        await this.filterValueDropdownOptions.nth(idx).click();
        await WaitHelper.waitForTimeout(120);
        return text;
      }
    }

    const isSingle = await this.filterValueDropdownOptionsSingle.first().isVisible({ timeout: 1200 }).catch(() => false);
    if (isSingle) {
      const count = await this.filterValueDropdownOptionsSingle.count();
      if (count > 0) {
        const idx = Math.floor(Math.random() * count);
        const text = (await this.filterValueDropdownOptionsSingle.nth(idx).innerText()).trim();
        logger.info(`[Single-select] Selected dropdown option: ${text}`);
        await this.filterValueDropdownOptionsSingle.nth(idx).click();
        await WaitHelper.waitForTimeout(120);
        return text;
      }
    }

    logger.warn('No dropdown options found');
    return null;
  }

  // Fill the filter value via the matching input type (dropdown / datepicker / text input)
  async fillFilterValue(filterValue, isRealValue) {
    let actualFilterValue = filterValue;
    let effectiveIsRealValue = isRealValue;

    // Dropdown path
    const isDropdown = await this.filterValueDropdownButton.isVisible({ timeout: 1000 }).catch(() => false);
    if (isDropdown) {
      const selectedOption = await this.selectFilterValueFromDropdown();
      if (selectedOption) {
        actualFilterValue = selectedOption;
        effectiveIsRealValue = true;
      }
      return { actualFilterValue, effectiveIsRealValue };
    }

    // Date/time picker path
    const isDatePicker = await this.datepickerInput.isVisible({ timeout: 1000 }).catch(() => false);
    if (isDatePicker) {
      // BLANK columns pass '0' → fall back to today in table's display format
      const dateValue = filterValue === '0'
        ? formatTodayAsTableDateTime()
        : filterValue;

      const parsed = parseDateTimeForPicker(dateValue);

      // Pick date, then time (24h), then apply
      await this.selectDateFromPicker(parsed);
      const picked = await this.selectTimeFromPicker({ hour24: parsed.hour24, minute: parsed.minute });
      await this.datepickerApplyButton.click();
      await WaitHelper.waitForTimeout(120);

      // Rebuild the value using the snapped minute so downstream assertions match exactly
      const monthShort = parsed.month.substring(0, 3);
      const day2d      = parsed.day.padStart(2, '0');
      const year2d     = parsed.year.slice(-2);
      const pickedMinute = picked.minute;
      actualFilterValue = `${day2d} ${monthShort} ${year2d}, ${parsed.hour12}:${pickedMinute} ${parsed.ampm}`;
      return { actualFilterValue, effectiveIsRealValue };
    }

    // Plain text input path
    const isInput = await this.filterValueInput.isVisible({ timeout: 1000 }).catch(() => false);
    if (isInput) {
      await this.filterValueInput.fill(filterValue);
      return { actualFilterValue: filterValue, effectiveIsRealValue };
    }

    return { actualFilterValue: '', effectiveIsRealValue: false };
  }

  /**
   * Walk every column x every operator.
   * When `stepRunner` is Playwright's `test.step`, each column/operator
   * becomes a named branch in the report. Soft assertions keep the loop
   * going so one run surfaces every broken combination.
   *
   * @param {CampaignFilterComponent} duplicateFilter  Filter component bound to the duplicate tab (used as baseline).
   * @param {(name:string, fn:() => Promise<any>) => Promise<any>} [stepRunner]  Optional wrapper; no-op by default.
   */
  async iterateAllColumnAndOperatorOptions(duplicateFilter, stepRunner) {
    const runStep = stepRunner || ((_name, fn) => fn());
    const columnCount = await this.getDropdownOptionsCount();
    const columnStatusMap = {};

    for (let i = 0; i < columnCount; i++) {
      await this.selectDropdownOptionByIndex(i);
      const columnName = (await this.filterSelectedColumnName.innerText()).trim();
      logger.info(`Selected filter column: ${columnName}`);

      await runStep(`Column: ${columnName}`, async () => {
        // Read baseline column data from duplicate tab, then classify it
        await BrowserUtils.switchToTab(duplicateFilter.page);
        const columnData = await duplicateFilter.getCampaignTableColumnDataRaw(columnName);
        const columnStatus = this.getColumnDataStatus(columnName, columnData);
        columnStatusMap[columnName] = columnStatus;
        await BrowserUtils.switchToTab(this.page);

        await this.clickFilterOperator();
        const operatorCount = await this.getDropdownOptionsCount();

        for (let j = 0; j < operatorCount; j++) {
          // Read operator text before entering the step so the step name is meaningful
          const operatorText = (await this.dropdownOptions.nth(j).innerText()).trim();
          await runStep(`Operator: ${operatorText}`, async () => {
            await this.processOneOperator(j, operatorCount, columnStatus);
          });
        }
      });
    }

    logger.info(`Column Status Map: ${JSON.stringify(columnStatusMap)}`);
    return columnStatusMap;
  }

  // Run one operator: select → fill value → apply → assert → reopen next dropdown
  async processOneOperator(operatorIndex, operatorCount, columnStatus) {
    // 1. Select operator
    await this.dropdownOptions.first().waitFor();
    const operatorText = (await this.dropdownOptions.nth(operatorIndex).innerText()).trim();
    await this.selectDropdownOptionByIndex(operatorIndex);
    await WaitHelper.waitForTimeout(200);
    logger.info(`Selected operator: ${operatorText}`);

    // 2. Build filter value — boundary-safe pick for DATA_PRESENT, '0' for BLANK
    const isRealValue = columnStatus.status === 'DATA_PRESENT';
    const filterValue = isRealValue
      ? this._pickValueForOperator(columnStatus.realValues || [columnStatus.randomValue], operatorText)
      : '0';
    logger.info(`Filter input: [${columnStatus.columnName} | ${operatorText} | "${filterValue}" | status=${columnStatus.status}]`);
    const { actualFilterValue } = await this.fillFilterValue(filterValue, isRealValue);
    await WaitHelper.waitForTimeout(120);

    // 3. Apply, wait, assert (use actual value in case a picker snapped it)
    await this.filterApplyButton.click();
    await this.waitForTableToSettle();
    const effectiveFilterValue = actualFilterValue || filterValue;
    await this.assertFilterResult(columnStatus.columnName, operatorText, effectiveFilterValue, columnStatus.status);

    // 4. Log the pill and reopen the next dropdown (operator or column)
    const pillText = (await this.appliedFilterPill.last().innerText()).trim();
    logger.info(`Applied filter pill: ${pillText}`);

    await this.appliedFilterPill.last().click();
    await WaitHelper.waitForTimeout(120);

    if (operatorIndex < operatorCount - 1) {
      await this.clickFilterOperator();
      await WaitHelper.waitForTimeout(120);
    } else {
      await this.clickFilterSelectedColumnName();
      await WaitHelper.waitForTimeout(120);
    }
  }

  // ════════════════════════════════════════
  //  FILTER ASSERTION
  // ════════════════════════════════════════

  // Assert the filtered table result against the column/operator/value
  // Case 1: DATA_PRESENT + rows → every row must satisfy the operator
  // Case 2: BLANK → expect "No Data Available"
  // Case 3: DATA_PRESENT + no rows → fail (UI inconsistency)
  async assertFilterResult(columnName, operatorText, filterValue, columnDataStatus) {
    logger.info(`--- ASSERT: [${columnName} | ${operatorText} | "${filterValue}" | status=${columnDataStatus}] ---`);

    // Case 2 — BLANK column short-circuits on the No Data element
    if (columnDataStatus === 'BLANK') {
      const noDataVisible = await this.noDataMessage
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      if (noDataVisible) {
        const noDataMsg = (await this.noDataMessage.innerText()).trim();
        expect.soft(
          noDataMsg,
          `[${columnName} | ${operatorText}] Expected exact "No Data Available" message`
        ).toBe('No Data Available');
        logger.info(`PASS (Case 2): [${columnName} | ${operatorText}] — Column is BLANK, "No Data Available" displayed`);
        return;
      }
      // Fall through — generic path below will fail with a meaningful message
    }

    // Read filtered column data
    let filteredData = [];
    try {
      filteredData = await this.getCampaignTableColumnDataRaw(columnName);
    } catch (error) {
      logger.info(`Column [${columnName}] not readable after filter: ${error.message}`);
    }

    const hasRows = filteredData.length > 0;

    // Case 3 — DATA_PRESENT but no rows came back → UI inconsistency
    if (columnDataStatus === 'DATA_PRESENT' && !hasRows) {
      expect.soft(
        hasRows,
        `[${columnName} | ${operatorText} | "${filterValue}"] DATA_PRESENT but no rows displayed — UI inconsistency (Case 3)`
      ).toBe(true);
      return;
    }

    // Case 1 — assert every row against the operator
    expect.soft(filteredData.length, `[${columnName} | ${operatorText}] Expected rows to be displayed`).toBeGreaterThan(0);

    // Convert value to number (numeric) or ms (date-shape); NaN means "non-comparable"
    // Strip thousands-separator commas first so "1,404" parses as numeric
    const toComparable = (s) => {
      const str = (s || '').trim().replace(/,/g, '');
      if (/^-?\d+(\.\d+)?$/.test(str)) return parseFloat(str);
      if (/\d{1,2}\s+[A-Za-z]{3,}\s+\d{2,4}/.test(str)) {
        const ms = Date.parse(str);
        if (!isNaN(ms)) return ms;
      }
      return NaN;
    };

    for (const cellValue of filteredData) {
      const actual = (cellValue || '').trim().toLowerCase();
      const expected = (filterValue || '').trim().toLowerCase();
      const actualNum = toComparable(actual);
      const expectedNum = toComparable(expected);

      switch (operatorText) {
        case 'contains':
          expect.soft(actual, `[${columnName}] "${cellValue}" should contain "${filterValue}"`).toContain(expected);
          break;

        case 'does not contains':
          expect.soft(actual, `[${columnName}] "${cellValue}" should not contain "${filterValue}"`).not.toContain(expected);
          break;

        case 'is':
          expect.soft(actual, `[${columnName}] "${cellValue}" should be "${filterValue}"`).toBe(expected);
          break;

        case 'is not':
          expect.soft(actual, `[${columnName}] "${cellValue}" should not be "${filterValue}"`).not.toBe(expected);
          break;

        case 'has any of':
          expect.soft(
            expected.split(',').map(v => v.trim()).some(v => actual.includes(v)),
            `[${columnName}] "${cellValue}" should have any of "${filterValue}"`
          ).toBeTruthy();
          break;

        case 'has none of':
          expect.soft(
            expected.split(',').map(v => v.trim()).every(v => !actual.includes(v)),
            `[${columnName}] "${cellValue}" should have none of "${filterValue}"`
          ).toBeTruthy();
          break;

        case 'starts with':
          expect.soft(actual.startsWith(expected), `[${columnName}] "${cellValue}" should start with "${filterValue}"`).toBeTruthy();
          break;

        case 'ends with':
          expect.soft(actual.endsWith(expected), `[${columnName}] "${cellValue}" should end with "${filterValue}"`).toBeTruthy();
          break;

        case 'equals (=)':
          // Numeric/date → compare as numbers; else compare as strings (avoids NaN === NaN trap)
          if (!isNaN(actualNum) && !isNaN(expectedNum)) {
            expect.soft(actualNum, `[${columnName}] "${cellValue}" should equal ${filterValue}`).toBe(expectedNum);
          } else {
            expect.soft(actual, `[${columnName}] "${cellValue}" should equal "${filterValue}"`).toBe(expected);
          }
          break;

        case 'not equals (≠)':
          // String-fallback also avoids the NaN trap on non-numeric columns
          if (!isNaN(actualNum) && !isNaN(expectedNum)) {
            expect.soft(actualNum, `[${columnName}] "${cellValue}" should not equal ${filterValue}`).not.toBe(expectedNum);
          } else {
            expect.soft(actual, `[${columnName}] "${cellValue}" should not equal "${filterValue}"`).not.toBe(expected);
          }
          break;

        case 'less than (<)':
          expect.soft(actualNum, `[${columnName}] "${cellValue}" should be less than ${filterValue}`).toBeLessThan(expectedNum);
          break;

        case 'less than or equals (<=)':
          expect.soft(actualNum, `[${columnName}] "${cellValue}" should be less than or equal to ${filterValue}`).toBeLessThanOrEqual(expectedNum);
          break;

        case 'greater than (>)':
          expect.soft(actualNum, `[${columnName}] "${cellValue}" should be greater than ${filterValue}`).toBeGreaterThan(expectedNum);
          break;

        case 'greater than or equals (>=)':
          expect.soft(actualNum, `[${columnName}] "${cellValue}" should be greater than or equal to ${filterValue}`).toBeGreaterThanOrEqual(expectedNum);
          break;

        default:
          logger.warn(`Unknown operator: "${operatorText}" — skipping assertion`);
          break;
      }
    }

    logger.info(`PASS (Case 1): [${columnName} | ${operatorText} | "${filterValue}"] — ${filteredData.length} rows validated`);
  }
}
