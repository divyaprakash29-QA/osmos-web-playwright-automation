export class TestDataUtils {
  /** Returns {@link count} random unique values from the given {@link list} array */
  static getRandomValues(list, count) {
    if (count > list.length) {
      throw new Error(`Cannot pick ${count} unique values from an array of ${list.length}`);
    }
    const shuffled = [...list].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }
}
