/**
 * ESLint (flat config) for the whole repository.
 *
 * The most important rule here is `no-undef`: every module must import what it
 * uses, so a missing import is caught by `npm run lint` instead of at runtime.
 */
import js from '@eslint/js';
import globals from 'globals';

export default [
  // .github holds other tools' scripts (git-ignored runtimes among them), not the game's code;
  // .claude/worktrees holds agents' temporary copies of the repo
  { ignores: ['**/node_modules/**', '**/dist/**', '.github/**', '.claude/worktrees/**'] },
  js.configs.recommended,
  {
    files: ['client/**/*.js'],
    languageOptions: { globals: globals.browser }
  },
  {
    files: ['server/**/*.js', 'scripts/**/*.js', '*.js', 'client/vite.config.js'],
    languageOptions: { globals: globals.node }
  },
  {
    // test harnesses: Node, with browser code inside page.evaluate
    files: ['tools/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  },
  {
    files: ['shared/**/*.js'],
    languageOptions: { globals: globals['shared-node-browser'] }
  },
  {
    // Supabase Edge Functions (Deno); their tests run in Node
    files: ['supabase/**/*.js'],
    languageOptions: { globals: { ...globals.node, Deno: 'readonly', EdgeRuntime: 'readonly' } }
  },
  {
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-import-assign': 'error',
      'no-use-before-define': ['error', { functions: false, classes: false, variables: false }],
      'prefer-const': ['warn', { destructuring: 'all' }],
      eqeqeq: ['error', 'smart']
    }
  }
];
