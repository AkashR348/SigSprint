const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const storage = {
  name: '@react-native-async-storage/async-storage',
  message: 'The phone is written through src/lib/progressStore.ts (rule 9) or src/lib/bankStore.ts (rule 14).',
};
const notifications = {
  name: 'expo-notifications',
  message: 'Reminders go through src/lib/reminder.ts (CLAUDE.md rule 12).',
};

const modelSdk = {
  name: '@anthropic-ai/sdk',
  message: 'Model calls go through supabase/functions/_shared/model.ts (CLAUDE.md rule 6).',
};

const oneWayIn = { rules: { 'no-restricted-imports': ['error', { paths: [storage, notifications, modelSdk] }] } };

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*'] },
  oneWayIn,
  // The stores, the reminder module and the model module are each the only way to what they wrap.
  { files: ['src/lib/progressStore.ts', 'src/lib/bankStore.ts'], rules: { 'no-restricted-imports': ['error', { paths: [notifications, modelSdk] }] } },
  { files: ['src/lib/reminder.ts'], rules: { 'no-restricted-imports': ['error', { paths: [storage, modelSdk] }] } },
  {
    files: ['supabase/functions/_shared/model.ts'],
    rules: { 'no-restricted-imports': ['error', { paths: [storage, notifications] }] },
  },
  // Tests seed and mock both, and the jest mock stands in for storage.
  {
    files: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'supabase/**/*.test.ts', '__mocks__/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
]);
