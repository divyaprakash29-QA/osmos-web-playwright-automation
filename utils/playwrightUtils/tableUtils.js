import logger from '../logger.js';
import { WaitHelper } from './wait.helper.js';

export class TableUtils {
  // Find column index by column name (returns -1 if not found, does not throw)
  static async findColumnIndex(headerLocator, columnName) {
    const count = await headerLocator.count();
    for (let i = 0; i < count; i++) {
      const text = await headerLocator.nth(i).innerText();
      if (text.trim() === columnName) return i;
    }
    return -1;
  }

  // Get column index with horizontal scroll support
  // Scrolls table container to find the column if it is not currently visible
  static async getColumnIndexWithScroll(headerLocator, columnName, scrollContainerLocator) {
    // First try to find without scrolling
    let colIndex = await TableUtils.findColumnIndex(headerLocator, columnName);
    if (colIndex !== -1) return colIndex;

    if (!scrollContainerLocator) {
      throw new Error(`Column not found: ${columnName}`);
    }

    // Reset scroll to the beginning
    await scrollContainerLocator.evaluate(el => el.scrollLeft = 0);
    await WaitHelper.waitForTimeout(300);

    colIndex = await TableUtils.findColumnIndex(headerLocator, columnName);
    if (colIndex !== -1) return colIndex;

    // Scroll right step by step until column is found or end of scroll is reached
    const scrollStep = 300;
    const maxAttempts = 50;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const prevScrollLeft = await scrollContainerLocator.evaluate(el => el.scrollLeft);
      await scrollContainerLocator.evaluate((el, step) => el.scrollLeft += step, scrollStep);
      await WaitHelper.waitForTimeout(300);

      colIndex = await TableUtils.findColumnIndex(headerLocator, columnName);
      if (colIndex !== -1) {
        logger.info(`Column [${columnName}] found after ${attempt + 1} horizontal scroll(s)`);
        return colIndex;
      }

      // If scroll position did not change, we have reached the end
      const currentScrollLeft = await scrollContainerLocator.evaluate(el => el.scrollLeft);
      if (currentScrollLeft === prevScrollLeft) break;
    }

    throw new Error(`Column not found after horizontal scroll: ${columnName}`);
  }

  // Get all values of a specific column with horizontal scroll support
  // Params: headerLocator, rowLocator, columnName, scrollContainerLocator (optional), normalizeEmpty (optional)
  static async getColumnData({ headerLocator, rowLocator, columnName, scrollContainerLocator, normalizeEmpty = false }) {
    const colIndex = await TableUtils.getColumnIndexWithScroll(
      headerLocator, columnName, scrollContainerLocator
    );
    const cellLocator = rowLocator.locator(`td:nth-child(${colIndex + 1})`);
    await cellLocator.first().waitFor();
    const rawValues = await cellLocator.allInnerTexts();
    if (normalizeEmpty) {
      return rawValues.map(val => (!val || val.trim() === '-' || val.trim() === '') ? '0' : val);
    }
    return rawValues.map(val => val.trim());
  }
}
