import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  {
    ignores: [
      'dist/',
      '.astro/',
      'node_modules/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      'src/types/database.ts',
      'supabase/functions/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...astro.configs.recommended,
  ...astro.configs['jsx-a11y-strict'],
  {
    files: ['**/*.{ts,tsx}'],
    ...jsxA11y.configs.strict,
    plugins: { ...jsxA11y.configs.strict.plugins, 'react-hooks': reactHooks },
    rules: {
      ...jsxA11y.configs.strict.rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}', '*.config.{js,mjs,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // The service-role key must never reach client code.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/supabase/server.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'astro:env/server',
              importNames: ['SUPABASE_SERVICE_ROLE_KEY'],
              message: 'Service-role key is only allowed in src/lib/supabase/server.ts.',
            },
          ],
        },
      ],
    },
  },
);
