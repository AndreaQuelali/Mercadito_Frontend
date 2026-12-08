import { test, expect } from '@playwright/test';
import { newUser } from '../support/api';

test.describe('legal and help pages', () => {
  test('terms, privacy and help are public and linked from the footer', async ({ page }) => {
    await page.goto('/products');
    await page.getByRole('link', { name: 'Términos' }).click();
    await expect(page.getByRole('heading', { name: 'Términos y condiciones' })).toBeVisible();
    await page.goto('/privacidad');
    await expect(page.getByRole('heading', { name: 'Política de privacidad' })).toBeVisible();
    await page.goto('/ayuda');
    await expect(page.getByRole('heading', { name: 'Centro de ayuda' })).toBeVisible();
  });

  test('the contact form sends a message', async ({ page }) => {
    await page.goto('/ayuda');
    await page.getByLabel('Nombre').fill('Ana Prueba');
    await page.getByLabel('Correo').fill('ana@e2e.test');
    await page.getByLabel('Asunto').fill('Una duda');
    await page.getByLabel('Mensaje').fill('Quisiera saber más sobre los puestos.');
    await page.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(page.getByTestId('contact-ok')).toBeVisible();
  });

  test('an unknown route shows the 404 page', async ({ page }) => {
    await page.goto('/no-existe-esta-ruta');
    await expect(page.getByRole('heading', { name: 'No encontramos esta página' })).toBeVisible();
  });

  test('registering requires accepting the terms', async ({ page }) => {
    const user = newUser();
    await page.goto('/auth/register');
    await page.getByLabel('Nombre', { exact: true }).fill(user.firstName);
    await page.getByLabel('Apellido').fill(user.lastName);
    await page.getByLabel('Correo electrónico').fill(user.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(user.password);
    await page.getByLabel('Confirmar contraseña').fill(user.password);
    await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
    await page.getByLabel(/Acepto los/).check();
    await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeEnabled();
  });
});
