export type YearTick = { year: number; label: boolean };

/** Where a year sits between the first and the last one, from 0 to 1. */
export function getYearPosition(year: number, first: number, last: number): number {
  if (last <= first) return 0;
  return Math.min(1, Math.max(0, (year - first) / (last - first)));
}

/** One tick per year, labelled at both ends and at round years that leave the ends room. */
export function getYearTicks(first: number, last: number): YearTick[] {
  const span = last - first;
  if (!Number.isFinite(span) || span < 0) return [];

  const step = span <= 6 ? 1 : span <= 30 ? 5 : span <= 60 ? 10 : 20;
  const minDistance = step * 0.6;
  return Array.from({ length: span + 1 }, (_, index) => {
    const year = first + index;
    const isEnd = year === first || year === last;
    const hasRoom = year - first >= minDistance && last - year >= minDistance;
    return { year, label: isEnd || (year % step === 0 && hasRoom) };
  });
}

/** Expects the years in ascending order. For example "2005–2024, except 2020". */
export function describeCoverage(years: number[]): string {
  if (!years.length) return "none";
  const first = years[0];
  const last = years[years.length - 1];
  if (first === last) return `${first} only`;

  const available = new Set(years);
  const missing = Array.from({ length: last - first + 1 }, (_, index) => first + index).filter((year) => !available.has(year));
  const range = `${first}–${last}`;
  if (!missing.length) return range;
  return missing.length <= 2 ? `${range}, except ${missing.join(" and ")}` : `${range}, with gaps`;
}
