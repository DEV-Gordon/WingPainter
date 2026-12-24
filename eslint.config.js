import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Names that exist in a page or a worker, but not in plain JavaScript. */
const webOnly = [...new Set([...Object.keys(globals.browser), ...Object.keys(globals.worker)])].filter((name) => !(name in globals.builtin));

export default tseslint.config(
  { ignores: ['**/node_modules/', '**/dist/', 'reference/', 'own-models/', 'public/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    /* AC-001-8: the engine takes arrays and returns arrays. It knows nothing about the web. */
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...webOnly.map((name) => ({ name, message: 'The engine has no DOM and no web APIs.' }))],
      'no-restricted-imports': ['error', { patterns: [{ regex: '^[^.]', message: 'The engine imports nothing from outside its own folder.' }] }],
    },
  },
);
