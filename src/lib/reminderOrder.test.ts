import { expect, test } from 'vitest';
import { arrange, move } from './reminderOrder';

const ts = (n: number) => ({ toMillis: () => n });
const r = (id: string, o: object = {}) => ({ id, done: false, createdAt: ts(0), ...o });

test('Importante first; within a level manual order, then by date', () => {
  const { high, normal, done } = arrange([
    r('late', { at: '2026-12-20T10:00' }),
    r('soon', { at: '2026-12-19T10:00' }),
    r('placed2', { order: 1 }),
    r('placed1', { order: 0 }),
    r('vip', { priority: 'high' }),
    r('old', { done: true, doneAt: ts(1) }),
  ]);
  expect(high.map((x) => x.id)).toEqual(['vip']);
  expect(normal.map((x) => x.id)).toEqual(['placed1', 'placed2', 'soon', 'late']);
  expect(done.map((x) => x.id)).toEqual(['old']);
});

test('move one place up or down', () => {
  expect(move(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
  expect(move(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
});
