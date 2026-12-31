const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['dist/**', 'dist-ios/**', '.expo/**'] },
  { files: ['src/demo/**/*.tsx', 'src/app/**/*.tsx'], rules: { 'react/jsx-no-leaked-render': ['error', { validStrategies: ['coerce', 'ternary'] }] } },
]);
