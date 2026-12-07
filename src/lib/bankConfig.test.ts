import { bankConfig } from './bankConfig';

test('the bank is reached over https at a Supabase address', () => {
  expect(bankConfig.url).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co$/);
});

// A secret key would open the whole bank to anyone who reads the app (rule 5).
test('the only key the app may carry is a publishable one', () => {
  const key = bankConfig.publishableKey;
  expect(key === null || /^sb_publishable_[A-Za-z0-9_-]+$/.test(key)).toBe(true);
});
