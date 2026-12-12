import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { registerViaApi, seedProduct } from '../support/api';
import { loginViaUi } from '../support/ui';

// SPEC 23: no serious or critical accessibility violations and no sideways scrolling at 375 px
// on the main screens of the buyer and the seller.

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

async function overflowsSideways(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

const publicPages = ['/', '/products', '/auth/login', '/auth/register', '/auth/forgot-password', '/terminos', '/privacidad', '/ayuda'];

test.describe('Accessibility (axe) and mobile layout', () => {
  for (const path of publicPages) {
    test(`public ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await serious(page)).toEqual([]);

      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(200);
      expect(await overflowsSideways(page)).toBeLessThanOrEqual(0);
    });
  }

  test('buyer screens: home, product, cart, orders, account', async ({ page, request }) => {
    const product = await seedProduct(request, { price: 9.5, stock: 5 });
    const buyer = await registerViaApi(request);
    await loginViaUi(page, buyer);

    for (const path of ['/home', `/product/${product.id}`, '/cart', '/orders', '/account']) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await serious(page), `axe on ${path}`).toEqual([]);

      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(200);
      expect(await overflowsSideways(page), `overflow on ${path}`).toBeLessThanOrEqual(0);
    }
  });

  test('seller dashboard: sales, inventory, products, orders, store, settings', async ({ page, request }) => {
    const product = await seedProduct(request, { price: 9.5, stock: 3 });
    await loginViaUi(page, product.seller);

    for (const path of ['/dashboard', '/dashboard/products', '/dashboard/orders', '/dashboard/sales', '/dashboard/inventory', '/dashboard/store', '/dashboard/settings']) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await serious(page), `axe on ${path}`).toEqual([]);

      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(200);
      expect(await overflowsSideways(page), `overflow on ${path}`).toBeLessThanOrEqual(0);
    }
  });
});
