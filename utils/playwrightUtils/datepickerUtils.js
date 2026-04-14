/**
 * Parses a custom date string like "09 Apr 26 07:26:27 PM +05:30"
 * and returns extracted date parts ready for UI datepicker interaction.
 *
 * @param {string} dateStr - Date string in format "DD Mon YY HH:MM:SS AM/PM +TZ"
 * @returns {{ day: string, month: string, year: string }}
 */
function parseDateForPicker(dateStr) {
  // Step 1: Clean timezone offset and trim
  const cleaned = dateStr.replace(/[+-]\d{2}:\d{2}/, '').trim();

  // Step 2: Split and expand 2-digit year to 4-digit (26 → 2026)
  const parts = cleaned.split(' ');
  parts[2] = '20' + parts[2];

  // Step 3: Convert to JS Date object
  const newDateStr = parts.join(' ');
  const date = new Date(newDateStr);

  // Step 4: Return date parts needed for the datepicker UI
  return {
    day: date.getDate().toString(),
    month: date.toLocaleString('en-US', { month: 'long' }),
    year: date.getFullYear().toString(),
  };
}

/**
 * Parses a datetime string that includes time portion, returned by the
 * campaign table after the UI was updated to show HH:MM AM/PM.
 *
 * Accepts BOTH formats:
 *   • New short form   → "09 Apr 26, 05:31 PM"
 *   • Legacy long form → "09 Apr 26 07:26:27 PM +05:30"
 *
 * Returns BOTH the 24-hour value (used to drive the picker, which is a
 * 0–23 dropdown with NO AM/PM toggle) AND the original 12-hour parts
 * (used to rebuild the displayed table value as "HH:MM AM/PM").
 *
 * @param {string} dateStr
 * @returns {{ day: string, month: string, year: string,
 *             hour24: string, hour12: string, minute: string, ampm: string }}
 */
function parseDateTimeForPicker(dateStr) {
  // Step 1: Strip comma separator and timezone, collapse whitespace
  const cleaned = dateStr
    .replace(/,/g, ' ')
    .replace(/[+-]\d{2}:\d{2}/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // After cleaning we expect one of:
  //   "09 Apr 26 05:31 PM"       (new)
  //   "09 Apr 26 07:26:27 PM"    (legacy with seconds)
  const parts = cleaned.split(' ');
  const [dayRaw, monthRaw, yy, timeRaw, ampmRaw] = parts;

  // Step 2: Expand 2-digit year (26 → 2026) and build a real Date object
  const year4 = '20' + yy;
  const date  = new Date(`${dayRaw} ${monthRaw} ${year4}`);

  // Step 3: Split HH:MM[:SS] — we only keep HH and MM (picker has no seconds)
  const [hhRaw, mmRaw] = timeRaw.split(':');
  const hh12 = parseInt(hhRaw, 10);            // 1..12
  const ampm = (ampmRaw || 'AM').toUpperCase();

  // Step 4: Convert to 24-hour for the picker dropdown (0..23)
  //   12 AM → 0, 1–11 AM → 1–11, 12 PM → 12, 1–11 PM → 13–23
  let hh24 = hh12 % 12;            // 12 → 0, 1..11 → 1..11
  if (ampm === 'PM') hh24 += 12;   // PM offset

  return {
    day:    date.getDate().toString(),
    month:  date.toLocaleString('en-US', { month: 'long' }),
    year:   date.getFullYear().toString(),
    hour24: hh24.toString(),                       // unpadded — picker option text is "0".."23"
    hour12: hh12.toString().padStart(2, '0'),      // padded — for table-format rebuild
    minute: mmRaw.padStart(2, '0'),                // padded — both picker and table use "00".."59"
    ampm,
  };
}

/**
 * Fallback value used by the filter flow when the column has no real data.
 * Returns today's date with 12:00 AM in the NEW table format, e.g.
 *   "09 Apr 26, 12:00 AM"
 *
 * @returns {string}
 */
function formatTodayAsTableDateTime() {
  const d = new Date();
  const day2d    = d.getDate().toString().padStart(2, '0');
  const monthSh  = d.toLocaleString('en-US', { month: 'short' });
  const year2d   = d.getFullYear().toString().slice(-2);
  return `${day2d} ${monthSh} ${year2d}, 12:00 AM`;
}

export { parseDateForPicker, parseDateTimeForPicker, formatTodayAsTableDateTime };
