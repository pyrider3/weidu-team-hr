export function getTodayPlainDate(): string {
  return Temporal.Now.plainDateISO().toString();
}

export function getCurrentYearMonth(): string {
  return Temporal.Now.plainDateISO().toPlainYearMonth().toString();
}

export function computeAgeFromBirthDate(birthDateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return null;
  try {
    const birth = Temporal.PlainDate.from(birthDateStr);
    const today = Temporal.Now.plainDateISO();
    const years = today.year - birth.year;
    const hadBirthday =
      today.month > birth.month ||
      (today.month === birth.month && today.day >= birth.day);
    const age = hadBirthday ? years : years - 1;
    return age >= 0 ? age : null;
  } catch {
    return null;
  }
}

export function shiftYearMonth(ymStr: string, deltaMonths: number): string {
  const ym = Temporal.PlainYearMonth.from(ymStr);
  return deltaMonths >= 0
    ? ym.add({ months: deltaMonths }).toString()
    : ym.subtract({ months: -deltaMonths }).toString();
}

export function formatYearMonthLabel(ymStr: string): string {
  if (!/^\d{4}-\d{2}$/.test(ymStr)) return ymStr;
  const [y, m] = ymStr.split('-');
  return `${y} 年 ${Number.parseInt(m, 10)} 月`;
}
