import { describe as suite, expect, it } from 'vitest';
import { occurrencesBetween, nextReminder, truncateBefore, describe, reminderTime } from './recurrence';
import { addMonths, wallToDate, dateToWall } from './time';

suite('occurrencesBetween', () => {
  it('single event', () => {
    expect(occurrencesBetween('2026-12-20T10:00', null, [], '2026-12-01', '2026-12-31')).toEqual(['2026-12-20T10:00']);
    expect(occurrencesBetween('2026-12-20T10:00', null, ['2026-12-20'], '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('every 3 days', () => {
    expect(occurrencesBetween('2026-12-30T08:00', { freq: 'daily', interval: 3 }, [], '2026-12-30', '2027-01-08')).toEqual([
      '2026-12-30T08:00',
      '2027-01-02T08:00',
      '2027-01-05T08:00',
      '2027-01-08T08:00',
    ]);
  });

  it('weekly on Tuesday and Thursday, every 2 weeks', () => {
    // 2026-12-15 is a Tuesday
    const occ = occurrencesBetween('2026-12-15T18:30', { freq: 'weekly', interval: 2, byWeekday: [1, 3] }, [], '2026-12-01', '2027-01-10');
    expect(occ).toEqual(['2026-12-15T18:30', '2026-12-17T18:30', '2026-12-29T18:30', '2026-12-31T18:30']);
  });

  it('weekly skips weekdays before the start in the first week', () => {
    // 2026-12-17 is a Thursday; Monday of that week must not appear
    const occ = occurrencesBetween('2026-12-17T09:00', { freq: 'weekly', interval: 1, byWeekday: [0, 3] }, [], '2026-12-14', '2026-12-22');
    expect(occ).toEqual(['2026-12-17T09:00', '2026-12-21T09:00']);
  });

  it('monthly on the 31st clamps to the last day and returns to 31', () => {
    const occ = occurrencesBetween('2027-01-31T12:00', { freq: 'monthly', interval: 1 }, [], '2027-01-01', '2027-04-30');
    expect(occ).toEqual(['2027-01-31T12:00', '2027-02-28T12:00', '2027-03-31T12:00', '2027-04-30T12:00']);
  });

  it('yearly anniversary on 29 Feb', () => {
    const occ = occurrencesBetween('2028-02-29T00:00', { freq: 'yearly', interval: 1 }, [], '2028-01-01', '2032-12-31');
    expect(occ.map((o) => o.slice(0, 10))).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });

  it('count and until', () => {
    expect(occurrencesBetween('2026-12-01T10:00', { freq: 'daily', interval: 1, count: 3 }, [], '2026-12-01', '2026-12-31')).toHaveLength(3);
    expect(occurrencesBetween('2026-12-01T10:00', { freq: 'daily', interval: 1, until: '2026-12-04' }, [], '2026-12-01', '2026-12-31')).toHaveLength(4);
  });

  it('count includes skipped exceptions', () => {
    const occ = occurrencesBetween('2026-12-01T10:00', { freq: 'daily', interval: 1, count: 3 }, ['2026-12-02'], '2026-12-01', '2026-12-31');
    expect(occ).toEqual(['2026-12-01T10:00', '2026-12-03T10:00']);
  });
});

suite('time zone', () => {
  it('handles daylight saving time (Madrid)', () => {
    expect(wallToDate('2027-01-15T10:00').toISOString()).toBe('2027-01-15T09:00:00.000Z');
    expect(wallToDate('2027-07-15T10:00').toISOString()).toBe('2027-07-15T08:00:00.000Z');
    expect(dateToWall(new Date('2027-07-15T08:00:00Z'))).toBe('2027-07-15T10:00');
  });

  it('addMonths clamps', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  });
});

suite('reminders', () => {
  it('all-day events remind relative to 09:00', () => {
    expect(dateToWall(reminderTime('2027-01-15T00:00', true, 60))).toBe('2027-01-15T08:00');
  });

  it('next reminder after now', () => {
    const now = wallToDate('2027-01-02T07:00');
    const next = nextReminder('2026-12-30T08:00', { freq: 'daily', interval: 3 }, [], false, 30, now);
    expect(next?.occurrence).toBe('2027-01-02T08:00');
    expect(dateToWall(next!.at)).toBe('2027-01-02T07:30');
  });

  it('no reminder once the series has ended', () => {
    const now = wallToDate('2027-01-10T00:00');
    expect(nextReminder('2027-01-01T08:00', { freq: 'daily', interval: 1, count: 2 }, [], false, 0, now)).toBeNull();
  });
});

suite('series editing', () => {
  it('truncates before a day', () => {
    expect(truncateBefore('2026-12-01T10:00', { freq: 'daily', interval: 1 }, '2026-12-10')).toEqual({ freq: 'daily', interval: 1, until: '2026-12-09', count: null });
    expect(truncateBefore('2026-12-01T10:00', { freq: 'daily', interval: 1 }, '2026-12-01')).toBeNull();
  });

  it('describes in Spanish', () => {
    expect(describe({ freq: 'daily', interval: 3 })).toBe('Cada 3 días');
    expect(describe({ freq: 'weekly', interval: 1, byWeekday: [0, 3] })).toBe('Cada semana: lunes y jueves');
    expect(describe(null)).toBe('No se repite');
  });
});
