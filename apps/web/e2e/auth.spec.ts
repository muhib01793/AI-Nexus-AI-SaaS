import { test, expect } from '@playwright/test';
test('unauthenticated visitor can reach the sign-in page', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
});
