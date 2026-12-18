import { describe, expect, test } from 'vitest';
import { nextSaturday, rouletteCandidates, sortPlans, spin, type PlanItem, type PlanList } from './plans';

const ts = (n: number) => ({ toMillis: () => n });
const item = (id: string, o: Partial<PlanItem> = {}): PlanItem => ({ id, listId: 'day', title: id, by: 'a', likes: [], done: false, createdAt: ts(0), ...o });
const lists: PlanList[] = [
  { id: 'trips', name: 'Excursiones', emoji: '🥾', kind: 'trips', order: 0 },
  { id: 'media', name: 'Pelis', emoji: '🎬', kind: 'media', order: 1 },
  { id: 'day', name: 'Planes', emoji: '☀️', kind: 'day', order: 2 },
];
const none = { listId: null, where: null, length: null, maxBudget: null };

describe('sortPlans', () => {
  test('both hearts first, then by hearts, then newest; done last', () => {
    const out = sortPlans([
      item('old', { createdAt: ts(1) }),
      item('new', { createdAt: ts(2) }),
      item('one', { likes: ['a'] }),
      item('both', { likes: ['a', 'b'] }),
      item('done', { done: true, likes: ['a', 'b'] }),
    ], ['a', 'b']);
    expect(out.map((i) => i.id)).toEqual(['both', 'one', 'new', 'old', 'done']);
  });
});

describe('roulette', () => {
  test('skips done plans and applies filters; missing fields still count', () => {
    const items = [
      item('done', { done: true }),
      item('film', { listId: 'media' }),
      item('trip', { listId: 'trips' }),
      item('dinner', { where: 'fuera', budget: 2, length: 'rato' }),
      item('blank'),
    ];
    expect(rouletteCandidates(items, lists, none).map((i) => i.id)).toEqual(['film', 'trip', 'dinner', 'blank']);
    expect(rouletteCandidates(items, lists, { ...none, where: 'casa' }).map((i) => i.id)).toEqual(['film', 'blank']);
    expect(rouletteCandidates(items, lists, { ...none, maxBudget: 1 }).map((i) => i.id)).toEqual(['film', 'trip', 'blank']);
    expect(rouletteCandidates(items, lists, { ...none, listId: 'trips' }).map((i) => i.id)).toEqual(['trip']);
  });
  test('hearts weigh more', () => {
    const c = [item('plain'), item('fav', { likes: ['a', 'b'] })]; // weights 1 and 5
    expect(spin(c, 0.1)?.id).toBe('plain');
    expect(spin(c, 0.25)?.id).toBe('fav');
    expect(spin([], 0.5)).toBeNull();
  });
});

test('nextSaturday', () => {
  expect(nextSaturday('2026-12-18')).toBe('2026-12-19'); // Friday
  expect(nextSaturday('2026-12-19')).toBe('2026-12-19'); // Saturday
  expect(nextSaturday('2026-12-20')).toBe('2026-12-26'); // Sunday
});
