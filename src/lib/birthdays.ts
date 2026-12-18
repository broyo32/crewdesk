// Birthdays of children and pets, worked out from their birth date. Shared by
// the web app and the Cloud Functions, so no browser or Firebase imports.

/** Day ("YYYY-MM-DD") of the birthday in a given year; 29 Feb falls on 28 Feb in other years. */
export function birthdayIn(birthDate: string, year: number): string {
  const md = birthDate.slice(5, 10);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${year}-${md === '02-29' && !leap ? '02-28' : md}`;
}

/** Age turned on `day` if it is the birthday, otherwise null. */
export function birthdayOn(birthDate: string | null | undefined, day: string): number | null {
  if (!birthDate || birthDate.length < 10) return null;
  const year = Number(day.slice(0, 4));
  const age = year - Number(birthDate.slice(0, 4));
  return age > 0 && birthdayIn(birthDate, year) === day ? age : null;
}

export function birthdayTitle(name: string, age: number): string {
  return `${name} cumple ${age} ${age === 1 ? 'año' : 'años'}`;
}

/** Birthdays from `fromYear` to `toYear` (inclusive), skipping the day of birth itself. */
export function birthdaysBetween(birthDate: string, fromYear: number, toYear: number): { day: string; age: number }[] {
  const born = Number(birthDate.slice(0, 4));
  const out: { day: string; age: number }[] = [];
  for (let y = Math.max(fromYear, born + 1); y <= toYear; y++) out.push({ day: birthdayIn(birthDate, y), age: y - born });
  return out;
}

/** Day of a "MM-DD" birthday in a given year (29 Feb → 28 Feb in other years). */
export function monthDayIn(md: string, year: number): string {
  return birthdayIn(`2000-${md}`, year);
}
