import { expect, test } from 'vitest';
import { birthdayOn, birthdaysBetween, birthdayTitle, monthDayIn } from './birthdays';

test('birthday and age on a given day', () => {
  expect(birthdayOn('2017-03-12', '2027-03-12')).toBe(10);
  expect(birthdayOn('2017-03-12', '2027-03-13')).toBeNull();
  expect(birthdayOn('2026-12-18', '2026-12-18')).toBeNull(); // the day of birth isn't a birthday
  expect(birthdayOn(null, '2026-12-18')).toBeNull();
});

test('29 February falls on 28 February in non-leap years', () => {
  expect(birthdayOn('2024-02-29', '2027-02-28')).toBe(3);
  expect(birthdayOn('2024-02-29', '2028-02-29')).toBe(4);
  expect(birthdayOn('2024-02-29', '2028-02-28')).toBeNull();
});

test('birthdays in a range of years', () => {
  expect(birthdaysBetween('2025-06-01', 2024, 2027)).toEqual([
    { day: '2026-06-01', age: 1 },
    { day: '2027-06-01', age: 2 },
  ]);
  expect(birthdayTitle('Misi', 1)).toBe('Misi cumple 1 año');
});

test('member birthday from day and month only', () => {
  expect(monthDayIn('12-20', 2026)).toBe('2026-12-20');
  expect(monthDayIn('02-29', 2027)).toBe('2027-02-28');
});
