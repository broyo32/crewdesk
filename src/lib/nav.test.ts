import { expect, test } from 'vitest';
import { navLayout } from './nav';

const S = ['calendar', 'shopping', 'kids', 'pets', 'tasks', 'expenses'].map((key) => ({ key }));
const keys = (l: { key: string }[]) => l.map((s) => s.key);

test('everything fits: no "Más"', () => {
  const l = navLayout(S.slice(0, 4), undefined);
  expect(keys(l.bar)).toEqual(['calendar', 'shopping', 'kids', 'pets']);
  expect(l.more).toEqual([]);
});

test('too many and nothing chosen: first 4 in the bar', () => {
  const l = navLayout(S, undefined);
  expect(keys(l.bar)).toEqual(['calendar', 'shopping', 'kids', 'pets']);
  expect(keys(l.more)).toEqual(['tasks', 'expenses']);
});

test('chosen ones stay in the bar, in default order', () => {
  const l = navLayout(S, ['expenses', 'pets', 'calendar', 'tasks']);
  expect(keys(l.bar)).toEqual(['calendar', 'pets', 'tasks', 'expenses']);
  expect(keys(l.more)).toEqual(['shopping', 'kids']);
});

test('fewer than 4 chosen: the bar holds just those', () => {
  const l = navLayout(S, ['expenses']);
  expect(keys(l.bar)).toEqual(['expenses']);
  expect(keys(l.more)).toEqual(['calendar', 'shopping', 'kids', 'pets', 'tasks']);
});

test('a chosen section that was switched off is ignored', () => {
  const l = navLayout(S.slice(0, 5), ['expenses', 'tasks']);
  expect(keys(l.bar)).toEqual(['tasks']);
  expect(keys(l.more)).toEqual(['calendar', 'shopping', 'kids', 'pets']);
});
