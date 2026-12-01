const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const storage = {
  name: '@react-native-async-storage/async-storage',
  message: 'Saved progress goes through src/lib/progressStore.ts (CLAUDE.md rule 9).',
};
const notifications = {
  name: 'expo-notifications',
  message: 'Reminders go through src/lib/reminder.ts (CLAUDE.md rule 12).',
};

const oneWayIn = { rules: { 'no-restricted-imports': ['error', { paths: [storage, notifications] }] } };

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*'] },
  oneWayIn,
  // The store and the reminder module are each the only way to what they wrap.
  { files: ['src/lib/progressStore.ts'], rules: { 'no-restricted-imports': ['error', { paths: [notifications] }] } },
  { files: ['src/lib/reminder.ts'], rules: { 'no-restricted-imports': ['error', { paths: [storage] }] } },
  // Tests seed and mock both, and the jest mock stands in for storage.
  {
    files: ['src/**/*.test.ts', 'src/**/*.test.tsx', '__mocks__/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
]);
