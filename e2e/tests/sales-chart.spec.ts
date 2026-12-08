import { test, expect } from '@playwright/test';
import { API, authHeader, checkoutViaApi, loginViaApi, registerViaApi, seedProduct } from '../support/api';
import { loginViaUi } from '../support/ui';

test.describe('Sales chart', () => {
  test('the seller sees the chart and the series adds up to the total', async ({ page, request }) => {
    const product = await seedProduct(request, { price: 12.5, stock: 10 });
    const buyer = await registerViaApi(request);
    const { token } = await loginViaApi(request, buyer);
    const bought = await checkoutViaApi(request, token, [product.id], { fulfillment: 'pickup' });
    expect(bought.status).toBe(201);
    const orderId = bought.json.data.orders[0].id as number;
    const confirmed = await request.patch(`${API}/order/${orderId}/status`, {
      headers: authHeader(product.sellerToken),
      data: { status: 'confirmed' },
    });
    expect(confirmed.status()).toBe(200);

    // API: a full range returns the series without gaps and a comparison
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).toISOString();
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
    const res = await request.get(`${API}/seller/sales`, {
      headers: authHeader(product.sellerToken),
      params: { from, to, tz: 'America/La_Paz' },
    });
    expect(res.status()).toBe(200);
    const data = (await res.json()).data;
    expect(data.series.bucket).toBe('day');
    expect(data.series.points.length).toBeGreaterThanOrEqual(7);
    const sum = data.series.points.reduce((acc: number, p: { total: string }) => acc + Number(p.total), 0);
    expect(sum.toFixed(2)).toBe(data.total);
    expect(data.total).toBe('12.50');
    expect(data.previous).toEqual({ total: '0.00', ordersCount: 0, unitsSold: 0 });

    // UI
    await loginViaUi(page, product.seller);
    await page.goto('/dashboard/sales');
    await expect(page.locator('#sales-total')).toContainText('12,50');
    await expect(page.locator('#sales-range')).toBeVisible();
    await expect(page.getByRole('img', { name: /Gráfico de ingresos/ })).toBeVisible();
    await expect(page.locator('svg rect[data-best="true"]')).toHaveCount(1);
    // the previous period was zero: no percentage is shown
    await expect(page.getByTestId('sales-delta')).toHaveCount(0);

    await page.locator('#sales-period-all').click();
    await expect(page.locator('#sales-total')).toContainText('12,50');
    await expect(page.locator('#sales-range')).toContainText('primera venta');
  });
});
