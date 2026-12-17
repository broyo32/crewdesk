import { describe, expect, test } from 'vitest';
import { careStatus, daysLate, dueDay, scheduleText, type CareTiming } from './cares';

// 2026-12-14 is a Monday.
const MON = '2026-12-14';

describe('every N days', () => {
  const c: CareTiming = { schedule: { kind: 'every', days: 2 }, startDay: '2026-12-10', lastDoneDay: MON };
  test('done Monday, every 2 days → due Wednesday', () => expect(dueDay(c)).toBe('2026-12-16'));
  test('Tuesday on track, Wednesday due today, Thursday late', () => {
    expect(careStatus(c, '2026-12-15')).toBe('ok');
    expect(careStatus(c, '2026-12-16')).toBe('today');
    expect(careStatus(c, '2026-12-17')).toBe('late');
    expect(daysLate(c, '2026-12-18')).toBe(2);
  });
  test('daily care done today is due tomorrow', () => {
    expect(dueDay({ schedule: { kind: 'every', days: 1 }, startDay: MON, lastDoneDay: MON })).toBe('2026-12-15');
  });
  test('never done: due from the day it was created', () => {
    const n: CareTiming = { schedule: { kind: 'every', days: 7 }, startDay: MON };
    expect(careStatus(n, MON)).toBe('today');
    expect(careStatus(n, '2026-12-15')).toBe('late');
  });
});

describe('weekdays', () => {
  const monThu = { kind: 'weekdays' as const, days: [0, 3] };
  test('done Monday → due Thursday, late on Friday', () => {
    const c: CareTiming = { schedule: monThu, startDay: '2026-12-01', lastDoneDay: MON };
    expect(dueDay(c)).toBe('2026-12-17');
    expect(careStatus(c, '2026-12-17')).toBe('today');
    expect(careStatus(c, '2026-12-18')).toBe('late');
  });
  test('Monday missed, done Tuesday → next is Thursday', () => {
    expect(dueDay({ schedule: monThu, startDay: '2026-12-01', lastDoneDay: '2026-12-15' })).toBe('2026-12-17');
  });
  test('created on Wednesday, never done → first due Thursday', () => {
    const c: CareTiming = { schedule: monThu, startDay: '2026-12-16' };
    expect(dueDay(c)).toBe('2026-12-17');
    expect(careStatus(c, '2026-12-16')).toBe('ok');
  });
  test('done Thursday → wraps to next Monday', () => {
    expect(dueDay({ schedule: monThu, startDay: '2026-12-01', lastDoneDay: '2026-12-17' })).toBe('2026-12-21');
  });
});

test('schedule text', () => {
  expect(scheduleText({ kind: 'every', days: 1 })).toBe('Cada día');
  expect(scheduleText({ kind: 'every', days: 3 })).toBe('Cada 3 días');
  expect(scheduleText({ kind: 'weekdays', days: [3, 0] })).toBe('Lunes y jueves');
  expect(scheduleText({ kind: 'weekdays', days: [0, 2, 4] })).toBe('Lunes, miércoles y viernes');
  expect(scheduleText({ kind: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('Todos los días');
});
