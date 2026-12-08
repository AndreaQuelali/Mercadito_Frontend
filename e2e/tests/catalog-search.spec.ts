import { test, expect } from '@playwright/test';
import { seedProduct, unique } from '../support/api';

// SPEC 19: the catalog search bar uses the semantic search (EMBEDDINGS_PROVIDER=fake in e2e)
test.describe('Catalog search (UI)', () => {
  test('a visitor types a phrase and the catalog asks the search API once', async ({ page, request }) => {
    const word = unique('nabo').replace(/-/g, '');
    const product = await seedProduct(request, { name: `${word} blanco`, description: `${word} para sopa de invierno` });

    const searches: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/product/search')) searches.push(req.url());
    });

    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'Catálogo' })).toBeVisible();

    // Typing fast makes a single query once the debounce passes
    await page.locator('#catalog-search').pressSequentially(word, { delay: 40 });

    await expect(page.getByRole('heading', { name: product.name })).toBeVisible();
    await expect(page.locator('#catalog-results-line')).toContainText(`Resultados para «${word}»`);
    expect(searches).toHaveLength(1);
    expect(searches[0]).toContain('includeOutOfStock=true');

    // Clearing the text goes back to the plain catalog without another query
    await page.locator('#catalog-search').fill('');
    await expect(page.locator('#catalog-results-line')).toHaveCount(0);
    expect(searches).toHaveLength(1);
  });

  test('when the search API answers 429 the catalog keeps working with the simple filter', async ({ page, request }) => {
    const word = unique('rabano').replace(/-/g, '');
    const product = await seedProduct(request, { name: `${word} rojo` });

    await page.route('**/product/search**', (route) =>
      route.fulfill({ status: 429, headers: { 'Retry-After': '30' }, json: { message: 'Too many searches', status: 429, ok: false } })
    );

    await page.goto('/products');
    await page.locator('#catalog-search').fill(word);

    await expect(page.getByRole('heading', { name: product.name })).toBeVisible();
    await expect(page.locator('#catalog-search-notice')).toContainText('muchas búsquedas');
  });
});
