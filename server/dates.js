import { Temporal as PolyfillTemporal } from 'temporal-polyfill';

export const TemporalAPI = typeof globalThis.Temporal !== 'undefined'
  ? globalThis.Temporal
  : PolyfillTemporal;

export function parsePlainDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  try {
    return TemporalAPI.PlainDate.from(value);
  } catch {
    return null;
  }
}

export function parseYearMonth(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) {
    return null;
  }
  try {
    return TemporalAPI.PlainYearMonth.from(value);
  } catch {
    return null;
  }
}

export function getTodayISO() {
  return TemporalAPI.Now.plainDateISO().toString();
}

export function getCurrentYearMonth() {
  return TemporalAPI.Now.plainDateISO().toPlainYearMonth().toString();
}

export function computeAge(birthDate, ageManual = null) {
  const parsed = parsePlainDate(birthDate);
  if (!parsed) {
    return Number.isInteger(ageManual) && ageManual >= 0 ? ageManual : null;
  }
  const today = TemporalAPI.Now.plainDateISO();
  const years = today.year - parsed.year;
  const hadBirthdayThisYear =
    today.month > parsed.month ||
    (today.month === parsed.month && today.day >= parsed.day);
  const age = hadBirthdayThisYear ? years : years - 1;
  return age >= 0 ? age : 0;
}

export function getRecentMonths(endMonth, count = 6) {
  const ym = parseYearMonth(endMonth) ?? TemporalAPI.Now.plainDateISO().toPlainYearMonth();
  const months = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(ym.subtract({ months: i }).toString());
  }
  return months;
}

export function listMonthRange(startYM, endYM) {
  const start = parseYearMonth(startYM);
  const end = parseYearMonth(endYM);
  if (!start || !end) return [];
  if (TemporalAPI.PlainYearMonth.compare(start, end) > 0) return [];
  const result = [];
  let cursor = start;
  let guard = 0;
  while (TemporalAPI.PlainYearMonth.compare(cursor, end) <= 0 && guard < 240) {
    result.push(cursor.toString());
    cursor = cursor.add({ months: 1 });
    guard += 1;
  }
  return result;
}
