import { test, expect, APIRequestContext } from '@playwright/test';
import { API, authHeader, checkoutViaApi, loginViaApi, newUser, registerViaApi, seedProduct } from '../support/api';
import { loginViaUi } from '../support/ui';

/** A buyer called Ana buys the product: the seller gets an `order:new` */
async function buyFrom(request: APIRequestContext, productId: number) {
  const buyer = await registerViaApi(request, { ...newUser('buyer'), firstName: 'Ana' });
  const { token } = await loginViaApi(request, buyer);
  const bought = await checkoutViaApi(request, token, [productId], { fulfillment: 'pickup' });
  expect(bought.status).toBe(201);
  return { buyer, token, orderId: bought.json.data.orders[0].id as number };
}

/** The socket connects about a second after the page loads: wait so the notification really travels by it */
const socketReady = (page: import('@playwright/test').Page) => page.waitForTimeout(2500);

const setStatus = (request: APIRequestContext, token: string, orderId: number, status: string) =>
  request.patch(`${API}/order/${orderId}/status`, { headers: authHeader(token), data: { status } });

test.describe('Notification center (SPEC 17)', () => {
  test('a new order reaches the seller bell without reloading, and opening it marks it read', async ({ page, request }) => {
    const product = await seedProduct(request, { stock: 20 });
    await loginViaUi(page, product.seller);
    await page.goto('/dashboard');
    await expect(page.locator('#notif-bell')).toHaveAccessibleName('Notificaciones, sin avisos nuevos');
    await socketReady(page);

    const { orderId } = await buyFrom(request, product.id);

    // Arrives by socket: the counter and the label change on their own
    await expect(page.locator('#notif-count')).toHaveText('1');
    await expect(page.locator('#notif-bell')).toHaveAccessibleName('Notificaciones, 1 aviso sin leer');

    await page.locator('#notif-bell').click();
    const item = page.locator('.notif-item').first();
    await expect(item).toContainText(`Nuevo pedido #${orderId} de Ana`);
    await expect(item).toHaveClass(/is-unread/);

    await item.click();
    await expect(page).toHaveURL(/\/dashboard\/orders$/);
    await expect(page.locator('#notif-count')).toHaveCount(0);
    await expect(page.locator('#notif-panel')).toHaveCount(0);
  });

  test('the buyer sees each status change with a clear text', async ({ page, request }) => {
    const product = await seedProduct(request, { stock: 20 });
    const { buyer, orderId } = await buyFrom(request, product.id);
    await loginViaUi(page, buyer);
    await socketReady(page);

    expect((await setStatus(request, product.sellerToken, orderId, 'confirmed')).status()).toBe(200);
    expect((await setStatus(request, product.sellerToken, orderId, 'shipped')).status()).toBe(200);

    await expect(page.locator('#notif-count')).toHaveText('2');
    await page.locator('#notif-bell').click();
    const rows = page.locator('.notif-item');
    await expect(rows.first()).toContainText(`Tu pedido #${orderId} está en camino`);
    await expect(rows.nth(1)).toContainText(`Tu pedido #${orderId} fue confirmado`);
  });

  test('"Marcar todas como leídas" empties the counter, also in another open tab', async ({ page, context, request }) => {
    const product = await seedProduct(request, { stock: 20 });
    await loginViaUi(page, product.seller);
    await page.goto('/dashboard');
    const other = await context.newPage();
    await other.goto('/dashboard');
    await socketReady(page);

    await buyFrom(request, product.id);
    await buyFrom(request, product.id);
    await expect(page.locator('#notif-count')).toHaveText('2');
    await expect(other.locator('#notif-count')).toHaveText('2');

    await page.locator('#notif-bell').click();
    await page.locator('#notif-mark-all').click();
    await expect(page.locator('#notif-count')).toHaveCount(0);
    await expect(other.locator('#notif-count')).toHaveCount(0);
  });

  test('the panel is used with the keyboard: Esc closes it and the focus returns to the bell', async ({ page, request }) => {
    const product = await seedProduct(request, { stock: 20 });
    await loginViaUi(page, product.seller);
    await page.goto('/dashboard');
    await socketReady(page);
    await buyFrom(request, product.id);
    await expect(page.locator('#notif-count')).toHaveText('1');

    await page.locator('#notif-bell').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#notif-panel')).toBeVisible();
    await expect(page.locator('#notif-bell')).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Tab'); // "Marcar todas como leídas"
    await page.keyboard.press('Tab'); // the first notification
    await expect(page.locator('.notif-item').first()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    await expect(page.locator('#notif-bell')).toBeFocused();
  });

  test('the full list filters unread and reads them one by one', async ({ page, request }) => {
    const product = await seedProduct(request, { stock: 20 });
    await buyFrom(request, product.id);
    await buyFrom(request, product.id);
    await buyFrom(request, product.id);
    await loginViaUi(page, product.seller);

    await page.goto('/notifications');
    await expect(page.locator('.notif-row')).toHaveCount(3);

    // Read one without leaving: it was told to open the orders list, so go back to the page
    await page.locator('.notif-row').first().click();
    await expect(page).toHaveURL(/\/dashboard\/orders$/);
    await page.goto('/notifications');
    await expect(page.locator('#notif-count')).toHaveText('2');

    await page.locator('#notif-only-unread').check();
    await expect(page.locator('.notif-row')).toHaveCount(2);
    await page.locator('#notif-only-unread').uncheck();
    await expect(page.locator('.notif-row')).toHaveCount(3);
  });

  test('a visitor without notifications sees an empty panel', async ({ page, request }) => {
    const user = await registerViaApi(request);
    await loginViaUi(page, user);
    await page.locator('#notif-bell').click();
    await expect(page.locator('#notif-empty')).toBeVisible();
    await page.locator('#notif-view-all').click();
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(page.locator('#notif-page-empty')).toBeVisible();
  });
});
