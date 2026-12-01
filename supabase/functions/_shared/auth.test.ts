import { hasKey } from './auth.ts';

const key = 'k'.repeat(40);

test('only the exact key is let in', async () => {
  expect(await hasKey(`Bearer ${key}`, key)).toBe(true);
  expect(await hasKey(`bearer ${key}`, key)).toBe(true);
  expect(await hasKey(`BEARER  ${key}`, key)).toBe(true);
  expect(await hasKey(`Bearer ${key.toUpperCase()}`, key)).toBe(false);
  expect(await hasKey(`Basic ${key}`, key)).toBe(false);
  expect(await hasKey(`Bearer ${key}x`, key)).toBe(false);
  expect(await hasKey(key, key)).toBe(false);
  expect(await hasKey(null, key)).toBe(false);
});

test('a missing or short key lets nobody in', async () => {
  expect(await hasKey('Bearer undefined', undefined)).toBe(false);
  expect(await hasKey('Bearer short', 'short')).toBe(false);
  expect(await hasKey('Bearer ', '')).toBe(false);
});
