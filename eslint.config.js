import js from '@eslint/js';
import globals from 'globals';

export default [
  // The archived renderer sources require the external artwork kit. They
  // are kept byte-identical to the art handoff and never shipped as app code.
  { ignores: ['artwork-lab/**', 'vendor/**', 'node_modules/**', 'build-apk/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  {
    files: ['supabase/functions/**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser, Deno: 'readonly' } },
  },
  {
    files: ['js/**/*.js', 'dev-panel.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
  },
  {
    files: ['sw.js', 'firebase-messaging-sw.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  {
    files: ['cloud-config*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    files: ['tools/**/*.mjs', 'tools/**/*.js', 'tests/**/*.js', '*.config.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
];
