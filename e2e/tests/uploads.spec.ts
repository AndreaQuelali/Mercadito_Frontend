import { test, expect, APIRequestContext } from '@playwright/test';
import { API, TINY_PNG, authHeader, loginViaApi, registerViaApi, seedProduct, unique } from '../support/api';

const upload = (request: APIRequestContext, token: string, file: { name: string; mimeType: string; buffer: Buffer }) =>
  request.post(`${API}/upload/image`, { headers: authHeader(token), multipart: { file } });

const png = { name: 'foto.png', mimeType: 'image/png', buffer: TINY_PNG };

async function newUserToken(request: APIRequestContext) {
  return (await loginViaApi(request, await registerViaApi(request))).token;
}

/** A user with a store, so they can publish products */
async function sellerToken(request: APIRequestContext) {
  return (await seedProduct(request)).sellerToken;
}

const productBody = (image: string) => ({
  name: `Pan ${unique('p')}`,
  price: 5,
  stock: 3,
  unit: 'unidad',
  category: 'panaderia',
  description: 'Pan de la mañana',
  image,
});

test.describe('Image uploads (API)', () => {
  test('a real image is stored as WebP, with a thumbnail, and is served publicly', async ({ request }) => {
    const token = await newUserToken(request);
    const res = await upload(request, token, png);

    expect(res.status()).toBe(201);
    const { id, url, thumbUrl } = (await res.json()).data as { id: string; url: string; thumbUrl: string };
    expect(id).toBeTruthy();
    expect(url).toMatch(/\.webp$/);
    expect(thumbUrl).toMatch(/_thumb\.webp$/);

    for (const u of [url, thumbUrl]) {
      const file = await request.get(u);
      expect(file.status(), u).toBe(200);
      expect(file.headers()['content-type']).toContain('image/webp');
    }
  });

  test('a file that is not an image answers 400 even with an image name and type', async ({ request }) => {
    const token = await newUserToken(request);
    const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(3000, 7)]);

    const res = await upload(request, token, { name: 'virus.jpg', mimeType: 'image/jpeg', buffer: exe });

    expect(res.status()).toBe(400);
  });

  test('a file over 5 MB answers 413', async ({ request }) => {
    const token = await newUserToken(request);
    const big = Buffer.alloc(5 * 1024 * 1024 + 2048, 1);

    const res = await upload(request, token, { name: 'big.jpg', mimeType: 'image/jpeg', buffer: big });

    expect(res.status()).toBe(413);
  });

  test('it needs a session and answers 429 with Retry-After past the per-minute limit', async ({ request }) => {
    const anonymous = await request.post(`${API}/upload/image`, { multipart: { file: png } });
    expect(anonymous.status()).toBe(401);

    const token = await newUserToken(request);
    for (let i = 0; i < 5; i++) expect((await upload(request, token, png)).status(), `upload ${i + 1}`).toBe(201);
    const blocked = await upload(request, token, png);
    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()['retry-after'])).toBeGreaterThan(0);

    // Another user is not affected
    expect((await upload(request, await newUserToken(request), png)).status()).toBe(201);
  });

  test('a product can use my upload, an old external URL still works, and nobody can use an upload of someone else', async ({ request }) => {
    const mine = await sellerToken(request);
    const { url } = (await (await upload(request, mine, png)).json()).data as { url: string };

    const own = await request.post(`${API}/product`, { headers: authHeader(mine), data: productBody(url) });
    expect(own.status()).toBe(201);
    expect((await own.json()).data.image).toBe(url);

    const legacy = await request.post(`${API}/product`, { headers: authHeader(mine), data: productBody('https://example.com/viejo.jpg') });
    expect(legacy.status()).toBe(201);

    // Another seller tries to publish a product with MY image
    const other = await sellerToken(request);
    const stolen = await request.post(`${API}/product`, { headers: authHeader(other), data: productBody(url) });
    expect(stolen.status()).toBe(400);

    // ...or to use it as a store avatar or a QR
    const avatar = await request.patch(`${API}/seller/mine`, { headers: authHeader(other), data: { avatarUrl: url } });
    expect(avatar.status()).toBe(400);

    // An address that looks like ours but was never uploaded is refused too
    const fake = new URL(url);
    fake.pathname = fake.pathname.replace(/[^/]+$/, 'inventada.webp');
    const invented = await request.post(`${API}/product`, { headers: authHeader(mine), data: productBody(fake.toString()) });
    expect(invented.status()).toBe(400);
  });
});
