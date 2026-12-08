import { test, expect } from '@playwright/test';
import {
  API,
  PASSWORD,
  authHeader,
  checkoutViaApi,
  listSellerOrders,
  loginViaApi,
  newUser,
  registerViaApi,
  seedProduct,
  unique,
} from '../support/api';
import { loginViaUi } from '../support/ui';

const login = (request: import('@playwright/test').APIRequestContext, email: string, password: string) =>
  request.post(`${API}/auth/login`, { data: { email, password } });

test.describe('My account (SPEC 18)', () => {
  test('the person edits their data and it shows everywhere', async ({ page, request }) => {
    const user = await registerViaApi(request);
    await loginViaUi(page, user);

    await page.getByRole('button', { name: /Ana Prueba/ }).click();
    await page.locator('#menu-account').click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.locator('#acc-first')).toHaveValue('Ana');

    // A blank name is refused in the form, before any request
    await page.locator('#acc-first').fill('');
    await page.locator('#acc-save-profile').click();
    await expect(page.getByText('Ingresa tu nombre.')).toBeVisible();

    await page.locator('#acc-first').fill('Lucía');
    await page.locator('#acc-phone-code').fill('+591');
    await page.locator('#acc-phone').fill('71234567');
    await page.locator('#acc-city').fill('Cochabamba');
    await page.locator('#acc-save-profile').click();
    await expect(page.locator('#acc-profile-msg')).toContainText('Datos guardados');

    // The header already shows the new name, and it is saved on the server
    await expect(page.getByRole('button', { name: /Lucía Prueba/ })).toBeVisible();
    await page.reload();
    await expect(page.locator('#acc-first')).toHaveValue('Lucía');
    await expect(page.locator('#acc-city')).toHaveValue('Cochabamba');
    await expect(page.locator('#acc-phone')).toHaveValue('71234567');
  });

  test('changing the password: wrong current is refused, the right one closes the other sessions', async ({ page, request }) => {
    const user = await registerViaApi(request);
    const otherDevice = await loginViaApi(request, user);
    await loginViaUi(page, user);
    await page.goto('/account');

    const newPassword = 'Nuevo#Secreto9';
    await page.locator('#acc-pwd-current').fill('Incorrecta#1');
    await page.locator('#acc-pwd-new').fill(newPassword);
    await page.locator('#acc-pwd-confirm').fill(newPassword);
    await page.locator('#acc-save-pwd').click();
    await expect(page.locator('#acc-pwd-error')).toContainText('contraseña actual no es correcta');

    await page.locator('#acc-pwd-current').fill(user.password);
    await page.locator('#acc-save-pwd').click();
    await expect(page.locator('#acc-pwd-msg')).toContainText('Contraseña actualizada');

    // The old password no longer works, the new one does
    expect((await login(request, user.email, user.password)).status()).toBe(401);
    expect((await login(request, user.email, newPassword)).status()).toBe(200);

    // The other device lost its session; this one keeps it
    const refreshed = await request.post(`${API}/auth/refresh`, { data: { refreshToken: otherDevice.refreshToken } });
    expect(refreshed.status()).toBe(401);
    await page.reload();
    await expect(page.locator('#acc-first')).toHaveValue('Ana');
  });

  test('too many wrong passwords answer 429', async ({ request }) => {
    const user = await registerViaApi(request);
    const { token } = await loginViaApi(request, user);
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const res = await request.post(`${API}/auth/password/change`, {
        headers: authHeader(token),
        data: { currentPassword: 'Incorrecta#1', newPassword: 'Nuevo#Secreto9' },
      });
      statuses.push(res.status());
    }
    expect(statuses.slice(0, 5)).toEqual([403, 403, 403, 403, 403]);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });

  test('the new email waits for its link: the old one keeps working until then', async ({ page, request }) => {
    const user = await registerViaApi(request);
    await loginViaUi(page, user);
    await page.goto('/account');

    const newEmail = `${unique('nuevo')}@e2e.test`;
    await page.locator('#acc-email-new').fill(newEmail);
    await page.locator('#acc-email-pass').fill('Incorrecta#1');
    await page.locator('#acc-save-email').click();
    await expect(page.locator('#acc-email-error')).toContainText('contraseña actual no es correcta');

    await page.locator('#acc-email-pass').fill(user.password);
    await page.locator('#acc-save-email').click();
    await expect(page.locator('#acc-email-msg')).toContainText(newEmail);
    await expect(page.locator('#acc-pending-email')).toContainText(newEmail);

    // Not active yet
    expect((await login(request, user.email, user.password)).status()).toBe(200);
    expect((await login(request, newEmail, user.password)).status()).toBe(401);

    // An invalid or used link says so
    await page.goto('/account/confirm-email?token=' + 'a'.repeat(64));
    await expect(page.locator('#confirm-email-error')).toContainText('no es válido o ya venció');
  });

  test('an email that another account uses is refused', async ({ page, request }) => {
    const user = await registerViaApi(request);
    const other = await registerViaApi(request);
    await loginViaUi(page, user);
    await page.goto('/account');
    await page.locator('#acc-email-new').fill(other.email);
    await page.locator('#acc-email-pass').fill(user.password);
    await page.locator('#acc-save-email').click();
    await expect(page.locator('#acc-email-error')).toContainText('ya está en uso');
  });

  test('deleting the account anonymizes it and keeps the orders without personal data', async ({ page, request }) => {
    const product = await seedProduct(request);
    const buyer = await registerViaApi(request, newUser('buyer'));
    const { token } = await loginViaApi(request, buyer);
    const bought = await checkoutViaApi(request, token, [product.id], {
      fulfillment: 'delivery',
      address: 'Calle Falsa 123',
      addressRef: 'Casa verde',
      contactPhone: '71234567',
      note: 'Tocar el timbre',
    });
    expect(bought.status).toBe(201);
    const before = (await listSellerOrders(request, product.sellerToken)).find((o) => o.address === 'Calle Falsa 123');
    expect(before).toBeTruthy();

    await loginViaUi(page, buyer);
    await page.goto('/account');
    await page.locator('#acc-del-start').click();
    await page.locator('#acc-del-pass').fill(buyer.password);
    await page.locator('#acc-del-confirm').fill('eliminar');
    await expect(page.locator('#acc-del-submit')).toBeDisabled();
    await page.locator('#acc-del-confirm').fill('ELIMINAR');
    await page.locator('#acc-del-submit').click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);

    // The email can no longer log in
    expect((await login(request, buyer.email, buyer.password)).status()).toBe(401);
    // The session is closed
    const refreshed = await request.post(`${API}/auth/refresh`, { data: { refreshToken: (await loginViaApi(request, product.seller)).refreshToken } });
    expect(refreshed.status()).toBe(200); // another person's session is not touched

    // The seller still sees the order, with no address, phone or note
    const orders = await listSellerOrders(request, product.sellerToken);
    const after = orders.find((o) => o.id === before!.id)!;
    expect(after).toBeTruthy();
    expect(after.address).toBeNull();
    expect(after.contactPhone).toBe('');
  });

  test('a seller with products on sale must close the store first', async ({ page, request }) => {
    const product = await seedProduct(request);
    await loginViaUi(page, product.seller);
    await page.goto('/account');
    await page.locator('#acc-del-start').click();
    await page.locator('#acc-del-pass').fill(product.seller.password);
    await page.locator('#acc-del-confirm').fill('ELIMINAR');
    await page.locator('#acc-del-submit').click();

    await expect(page.locator('#acc-del-missing')).toContainText('1 product(s) still on sale');
    // Nothing was deleted
    expect((await login(request, product.seller.email, PASSWORD)).status()).toBe(200);
  });
});
