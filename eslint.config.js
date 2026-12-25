import js from '@eslint/js';
import angular from 'angular-eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Names that exist in a page or a worker, but not in plain JavaScript. */
const webOnly = [...new Set([...Object.keys(globals.browser), ...Object.keys(globals.worker)])].filter((name) => !(name in globals.builtin));

export default tseslint.config(
  { ignores: ['**/node_modules/', '**/dist/', 'reference/', 'own-models/', 'public/', 'coverage/', '**/.angular/', 'playwright-report/', 'test-results/'] },
  { files: ['**/*.{js,ts}'], extends: [js.configs.recommended, ...tseslint.configs.recommended] },
  { files: ['apps/web/e2e/*.js', 'tools/*.js'], languageOptions: { globals: globals.node } },
  { files: ['tools/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['apps/web/src/**/*.ts'],
    extends: angular.configs.tsRecommended,
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-class-suffix': 'off',
      '@angular-eslint/directive-class-suffix': 'off',
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'wp', style: 'kebab-case' }],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'wp', style: 'camelCase' }],
    },
  },
  { files: ['apps/web/src/**/*.html'], extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility] },
  { files: ['packages/game-files/src/read/wtlz.js'], linterOptions: { reportUnusedDisableDirectives: 'off' }, rules: { 'no-var': 'off', 'prefer-const': 'off', 'no-unused-vars': 'off', '@typescript-eslint/no-unused-vars': 'off' } },
  {
    files: ['packages/game-files/src/**/*.ts'],
    rules: { 'no-restricted-globals': ['error', ...webOnly.filter((name) => !['TextDecoder', 'TextEncoder'].includes(name)).map((name) => ({ name, message: 'This package takes bytes and returns bytes. It knows nothing about the web.' }))] },
  },
  {
    /* AC-001-8: the engine takes arrays and returns arrays. It knows nothing about the web. */
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...webOnly.map((name) => ({ name, message: 'The engine has no DOM and no web APIs.' }))],
      'no-restricted-imports': ['error', { patterns: [{ regex: '^[^.]', message: 'The engine imports nothing from outside its own folder.' }] }],
    },
  },
);
