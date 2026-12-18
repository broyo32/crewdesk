import { expect, test } from 'vitest';
import { computeAccess, rights } from './sharing';

test('no shares: nobody outside the home CrewDesk', () => {
  const { access, viewerIds } = computeAccess('children', undefined);
  expect(viewerIds).toEqual([]);
  expect(access.daily).toEqual({ read: [], write: [] });
  expect(access.info).toEqual({ read: [], write: [] });
});

test('family sees appointments only (no parts), grandma can see the profile', () => {
  const { access, viewerIds } = computeAccess('children', { fam: { parts: [], edit: false, uids: ['me', 'grandma'] } });
  expect(viewerIds).toEqual(['grandma', 'me']);
  expect(access.health!.read).toEqual([]);
});

test('parts and edit are per shared CrewDesk', () => {
  const { access } = computeAccess('children', {
    fam: { parts: ['daily', 'health'], edit: true, uids: ['me', 'grandma'] },
    sitter: { parts: ['daily'], edit: false, uids: ['me', 'lucia'] },
  });
  expect(access.daily).toEqual({ read: ['grandma', 'lucia', 'me'], write: ['grandma', 'me'] });
  expect(access.health).toEqual({ read: ['grandma', 'me'], write: ['grandma', 'me'] });
  expect(access.info).toEqual({ read: [], write: [] });
  expect(rights(access, 'daily', 'lucia', false)).toEqual({ read: true, write: false });
  expect(rights(access, 'info', 'grandma', false)).toEqual({ read: false, write: false });
  expect(rights(access, 'info', 'anyone', true)).toEqual({ read: true, write: true });
});

test('pets: cares part', () => {
  const { access } = computeAccess('pets', { fam: { parts: ['cares'], edit: true, uids: ['a'] } });
  expect(access.cares).toEqual({ read: ['a'], write: ['a'] });
  expect(access.daily).toBeUndefined();
});
