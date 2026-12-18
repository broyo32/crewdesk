import { expect, test } from 'vitest';
import { KID_COLORS, looksOf, nextColor } from './kidLook';

const kid = (id: string, o: object = {}) => ({ id, name: id, status: 'born' as const, stage: 'kid' as const, ...o });

test('kids without a colour get different ones, skipping chosen colours', () => {
  const looks = looksOf([kid('b'), kid('a', { color: KID_COLORS[0] }), kid('c')]);
  const colors = Object.fromEntries(looks.map((l) => [l.id, l.color]));
  expect(colors).toEqual({ a: KID_COLORS[0], b: KID_COLORS[1], c: KID_COLORS[2] });
});

test('default emoji by stage, older kids take turns, chosen emoji wins', () => {
  const looks = looksOf([kid('a'), kid('b', { stage: 'baby' }), kid('c', { emoji: '🦊' }), kid('d')]);
  expect(looks.map((l) => l.emoji)).toEqual(['🧒', '👶', '🦊', '👧']);
});

test('next colour for a new kid is one nobody has', () => {
  expect(nextColor([kid('a'), kid('b')])).toBe(KID_COLORS[2]);
});

test('babies without an emoji take turns too (twins)', () => {
  const looks = looksOf([kid('a', { stage: 'baby' }), kid('b', { stage: 'baby' }), kid('c', { status: 'pregnancy' })]);
  expect(looks.map((l) => l.emoji)).toEqual(['👶', '🧸', '🤰']);
});
