export class BrowserUtils {
  // Open a duplicate tab in background and stay on the original tab
  static async openDuplicateTab(page) {
    const currentUrl = page.url();
    const newPage = await page.context().newPage();
    await newPage.goto(currentUrl);
    await page.bringToFront();
    return newPage;
  }

  // Switch to a specific tab by bringing it to front
  static async switchToTab(page) {
    await page.bringToFront();
  }
}
