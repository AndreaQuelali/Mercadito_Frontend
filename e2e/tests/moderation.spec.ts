import { test, expect, APIRequestContext } from '@playwright/test';
import {
  API,
  authHeader,
  checkoutViaApi,
  listNotifications,
  loginViaApi,
  newUser,
  promoteToAdmin,
  registerViaApi,
  seedProduct,
} from '../support/api';
import { loginViaUi } from '../support/ui';

/** The user id travels in the token (`sub`) */
const subOf = (token: string) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub as string;

async function adminSession(request: APIRequestContext) {
  const admin = await registerViaApi(request, newUser('admin'));
  promoteToAdmin(admin.email);
  return { admin, token: (await loginViaApi(request, admin)).token };
}

test.describe('Moderation', () => {
  test('an admin hides a product with a reason and the seller sees why', async ({ page, request }) => {
    const { admin } = await adminSession(request);
    const product = await seedProduct(request, { name: `Queso ${Date.now()}` });
    await loginViaUi(page, admin);

    await page.goto('/admin/products');
    await page.locator('#products-q').fill(product.name);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.locator(`#product-action-${product.id}`).click();
    await page.getByLabel('Motivo (queda en el registro)').fill('Foto inapropiada');
    await page.getByRole('button', { name: 'Ocultar producto' }).click();
    await expect(page.locator(`tr[data-product="${product.name}"]`)).toContainText('Oculto');

    // Gone from the public catalog and the public detail
    const catalog = await (await request.get(`${API}/product`)).json();
    expect(catalog.data.some((p: { id: number }) => p.id === product.id)).toBe(false);
    expect((await request.get(`${API}/product/${product.id}`)).status()).toBe(404);

    // The seller still sees it, with the reason, and got a notification
    const mine = await (await request.get(`${API}/product/mine`, { headers: authHeader(product.sellerToken) })).json();
    expect(mine.data.find((p: { id: number }) => p.id === product.id)).toMatchObject({ hidden: true, hiddenReason: 'Foto inapropiada' });
    const notes = await listNotifications(request, product.sellerToken);
    expect(notes.some((n) => n.type === 'product:hidden' && n.payload['reason'] === 'Foto inapropiada')).toBe(true);

    // And can be shown again
    await page.locator(`#product-action-${product.id}`).click();
    await page.getByLabel('Motivo (queda en el registro)').fill('Era un error');
    await page.getByRole('button', { name: 'Mostrar producto' }).click();
    await expect(page.locator(`tr[data-product="${product.name}"]`)).toContainText('Visible');
    expect((await request.get(`${API}/product/${product.id}`)).status()).toBe(200);

    // Both actions are in the audit log
    await page.goto('/admin/audit');
    await expect(page.locator('#audit-table')).toContainText('Ocultó un producto');
    await expect(page.locator('#audit-table')).toContainText('Foto inapropiada');
    await expect(page.locator('#audit-table')).toContainText('Mostró un producto');
  });

  test('a suspended user cannot sign in, refresh or keep using the open session', async ({ page, request }) => {
    const { admin } = await adminSession(request);
    const victim = await registerViaApi(request, newUser('victim'));
    const session = await (await request.post(`${API}/auth/login`, { data: { email: victim.email, password: victim.password } })).json();
    const { token, refreshToken } = session.data;
    expect((await request.get(`${API}/notification`, { headers: authHeader(token) })).status()).toBe(200);
    const victimId = subOf(token);

    await loginViaUi(page, admin);
    await page.goto('/admin/users');
    await page.locator('#users-q').fill(victim.email);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.locator(`#user-action-${victimId}`).click();
    await page.getByLabel('Motivo (queda en el registro)').fill('Estafas repetidas');
    await page.getByRole('button', { name: 'Suspender cuenta' }).click();
    await expect(page.locator(`tr[data-user="${victim.email}"]`)).toContainText('Suspendido');

    // Open session, refresh and a new login are all refused
    expect((await request.get(`${API}/notification`, { headers: authHeader(token) })).status()).toBe(403);
    expect((await request.post(`${API}/auth/refresh`, { data: { refreshToken } })).status()).toBe(401);
    expect((await request.post(`${API}/auth/login`, { data: { email: victim.email, password: victim.password } })).status()).toBe(403);

    // Reactivated: signing in works again
    await page.locator(`#user-action-${victimId}`).click();
    await page.getByLabel('Motivo (queda en el registro)').fill('Error nuestro');
    await page.getByRole('button', { name: 'Reactivar cuenta' }).click();
    await expect(page.locator(`tr[data-user="${victim.email}"]`)).toContainText('Activo');
    expect((await request.post(`${API}/auth/login`, { data: { email: victim.email, password: victim.password } })).status()).toBe(200);
  });

  test('an admin cannot suspend themselves; a regular user is kept out of /admin', async ({ page, request }) => {
    const { admin, token } = await adminSession(request);
    const myId = subOf(token);
    const self = await request.patch(`${API}/admin/users/${myId}/status`, {
      headers: authHeader(token),
      data: { status: 'suspended', reason: 'x' },
    });
    expect(self.status()).toBe(409);

    const regular = await registerViaApi(request);
    const regularToken = (await loginViaApi(request, regular)).token;
    expect((await request.get(`${API}/admin/users`, { headers: authHeader(regularToken) })).status()).toBe(403);
    await loginViaUi(page, regular);
    await page.goto('/admin/users');
    await expect(page).not.toHaveURL(/\/admin\/users/);
    void admin;
  });

  test('deleting a review recalculates the average and is logged', async ({ request }) => {
    const { token: adminToken } = await adminSession(request);
    const product = await seedProduct(request, { stock: 5 });
    const buyer = await registerViaApi(request);
    const { token } = await loginViaApi(request, buyer);
    const bought = await checkoutViaApi(request, token, [product.id], { fulfillment: 'pickup' });
    const orderId = bought.json.data.orders[0].id as number;
    for (const status of ['confirmed', 'shipped', 'delivered']) {
      const res = await request.patch(`${API}/order/${orderId}/status`, { headers: authHeader(product.sellerToken), data: { status } });
      expect(res.status()).toBe(200);
    }
    const review = await request.post(`${API}/review`, { headers: authHeader(token), data: { productId: product.id, rating: 1, comment: 'Pésimo' } });
    expect(review.status()).toBe(201);
    const reviewId = (await review.json()).data.id as number;
    const before = (await (await request.get(`${API}/product/${product.id}`)).json()).data;
    expect(before.ratingAverage).toBe(1);

    const del = await request.delete(`${API}/admin/reviews/${reviewId}`, { headers: authHeader(adminToken), data: { reason: 'Lenguaje abusivo' } });
    expect(del.status()).toBe(200);

    const after = (await (await request.get(`${API}/product/${product.id}`)).json()).data;
    expect(after.ratingAverage).toBeNull();
    expect(after.ratingCount).toBe(0);
    const audit = await (await request.get(`${API}/admin/audit`, { headers: authHeader(adminToken) })).json();
    expect(audit.data.items[0]).toMatchObject({ action: 'review:delete', targetId: String(reviewId), reason: 'Lenguaje abusivo' });
  });
});
