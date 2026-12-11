import { defineConfig } from 'eslint/config'
import js from '@eslint/js'
import globals from 'globals'
import eslintPluginPrettier from 'eslint-plugin-prettier'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import playwright from 'eslint-plugin-playwright'

export default defineConfig([
  {
    ignores: [
      'allure-results/',
      'allure-report/',
      'playwright-report/',
      'test-results/',
      '.features-gen/'
    ]
  },

  js.configs.recommended,

  playwright.configs['flat/recommended'],

  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node
      }
    },
    plugins: {
      prettier: eslintPluginPrettier
    },
    rules: {
      'prettier/prettier': 'error',
      'no-console': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  },

  eslintConfigPrettier,

  {
    // BDD steps run inside generated tests, which the rule cannot see
    files: ['steps/**/*.js'],
    rules: { 'playwright/no-standalone-expect': 'off' }
  },

  {
    // Database access goes through utils/db.js only, which offers reads only
    ignores: ['utils/db.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'mongodb',
              message: 'Use utils/db.js, which keeps database access read-only.'
            }
          ]
        }
      ]
    }
  }
])
