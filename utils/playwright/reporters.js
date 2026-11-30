export const reporters = [
  ['list'],
  ['html', { open: 'never' }],
  ['allure-playwright'],
  ['./utils/playwright/failed-suite-reporter.js']
]
