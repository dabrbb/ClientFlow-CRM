import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // components/ui (shadcn CLI) and api/schema.ts (openapi-typescript) are generated and
  // re-generated; do not lint their output.
  { ignores: ['dist', 'node_modules', 'src/components/ui', 'src/api/schema.ts'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Build tooling and tests run in Node, not in the browser.
    files: ['vite.config.ts', 'eslint.config.js', 'src/**/*.test.ts', 'src/test/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // An ApiError keeps the original AxiosError as `cause`, and that holds the request config
    // (including the Authorization header once sign-in exists). Nothing in the API layer may log.
    files: ['src/lib/api/**/*.ts', 'src/lib/auth/**/*.ts'],
    rules: { 'no-console': 'error' },
  },
);
