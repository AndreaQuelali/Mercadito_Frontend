import { test, expect, APIRequestContext } from '@playwright/test';
import { API, authHeader, checkoutViaApi, loginViaApi, registerViaApi, seedProduct } from '../support/api';
import { loginViaUi } from '../support/ui';

/** A buyer whose order of a fresh product reached `delivered` (the seller walks the whole flow) */
async function deliveredOrder(request: APIRequestContext) {
  const product = await seedProduct(request, { stock: 5 });
  const buyer = await registerViaApi(request);
  const { token } = await loginViaApi(request, buyer);
  const bought = await checkoutViaApi(request, token, [product.id], { fulfillment: 'pickup' });
  expect(bought.status).toBe(201);
  const orderId = bought.json.data.orders[0].id as number;
  for (const status of ['confirmed', 'shipped', 'delivered']) {
    const res = await request.patch(`${API}/order/${orderId}/status`, { headers: authHeader(product.sellerToken), data: { status } });
    expect(res.status(), status).toBe(200);
  }
  return { product, buyer, token };
}

test.describe('Product reviews (UI)', () => {
  test('a buyer rates a delivered product, edits the review and deletes it', async ({ page, request }) => {
    const { product, buyer } = await deliveredOrder(request);
    await loginViaUi(page, buyer);

    // From the order: "Calificar" leads to the reviews of that product
    await page.goto('/orders');
    await page.getByRole('link', { name: `Calificar ${product.name}` }).click();
    await expect(page).toHaveURL(new RegExp(`/product/${product.id}`));
    await expect(page.locator('#review-form')).toBeVisible();

    // The stars work with the keyboard only: focus the group and move with the arrows
    await page.getByRole('radio', { name: '1 estrella' }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: '5 estrellas' })).toBeChecked();

    await page.locator('#review-comment').fill('Muy fresco y llegó a tiempo');
    await expect(page.locator('#review-counter')).toContainText('27 / 500');
    await page.locator('#review-submit').click();

    // It shows up at once in the list, with the average and the count
    await expect(page.locator('.review-item')).toContainText('Muy fresco y llegó a tiempo');
    await expect(page.locator('#reviews-title')).toContainText('(1)');
    await expect(page.locator('#reviews-summary [role="img"]')).toHaveAttribute('aria-label', /5 de 5 estrellas, 1 reseña/);

    // The form is gone: one review per product, but it can be edited
    await expect(page.locator('#review-form')).toHaveCount(0);
    await page.locator('#review-edit').click();
    await page.locator('#review-form label', { hasText: '3 estrellas' }).click();
    await expect(page.getByRole('radio', { name: '3 estrellas' })).toBeChecked();
    await page.locator('#review-comment').fill('Estaba bien');
    await page.locator('#review-submit').click();
    await expect(page.locator('.review-item')).toContainText('Estaba bien');
    await expect(page.locator('#reviews-summary [role="img"]')).toHaveAttribute('aria-label', /3 de 5 estrellas/);

    // The catalog card shows the average
    await page.goto('/products');
    await page.locator('#catalog-search').fill(product.name);
    await expect(page.locator('app-product-card', { hasText: product.name }).getByRole('img', { name: /3 de 5 estrellas, 1 reseña/ })).toBeVisible();

    // Delete: asks first, then the average goes back to "Sin reseñas todavía"
    await page.goto(`/product/${product.id}`);
    await page.locator('#review-delete').click();
    await page.locator('#review-delete-confirm').click();
    await expect(page.locator('#no-reviews')).toBeVisible();
    await expect(page.locator('#review-form')).toBeVisible();
  });

  test('someone who has not received the product sees why they cannot rate it', async ({ page, request }) => {
    const product = await seedProduct(request, { stock: 5 });
    const buyer = await registerViaApi(request);
    await loginViaUi(page, buyer);

    await page.goto(`/product/${product.id}`);
    await expect(page.locator('#review-form')).toHaveCount(0);
    await expect(page.locator('#review-not-yet')).toContainText('Podrás calificarlo cuando recibas tu pedido');

    // The API agrees: it refuses the review
    const { token } = await loginViaApi(request, buyer);
    const res = await request.post(`${API}/review`, { headers: authHeader(token), data: { productId: product.id, rating: 5 } });
    expect(res.status()).toBe(400);
  });

  test("another buyer cannot edit or delete someone else's review", async ({ request }) => {
    const { product, token } = await deliveredOrder(request);
    const created = await request.post(`${API}/review`, { headers: authHeader(token), data: { productId: product.id, rating: 4 } });
    expect(created.status()).toBe(201);
    const reviewId = (await created.json()).data.id as number;

    const stranger = await loginViaApi(request, await registerViaApi(request));
    expect((await request.patch(`${API}/review/${reviewId}`, { headers: authHeader(stranger.token), data: { rating: 1 } })).status()).toBe(403);
    expect((await request.delete(`${API}/review/${reviewId}`, { headers: authHeader(stranger.token) })).status()).toBe(403);
    expect((await request.get(`${API}/review/product/${product.id}`)).status()).toBe(200);
  });

  test('the seller gets the new-review notification naming the product', async ({ request }) => {
    const { product, token } = await deliveredOrder(request);
    await request.post(`${API}/review`, { headers: authHeader(token), data: { productId: product.id, rating: 5 } });

    await expect
      .poll(async () => {
        const res = await request.get(`${API}/notification`, { headers: authHeader(product.sellerToken) });
        const items = (await res.json()).data.items as { type: string; payload: { name?: string; rating?: number } }[];
        return items.find((n) => n.type === 'review:new')?.payload;
      })
      .toMatchObject({ name: product.name, rating: 5 });
  });
});
