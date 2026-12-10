import { test, expect, Page } from '@playwright/test';
import { API, authHeader, loginViaApi, registerViaApi, seedProduct, unique } from '../support/api';
import { loginViaUi } from '../support/ui';

// SPEC 24. The backend runs with LLM_PROVIDER=fake: the scripted model and a fake voice provider
// (audio that starts with "fake:" transcribes to the rest of its bytes; synthesis answers silence).
// The browser has no microphone here: an init script replaces getUserMedia and MediaRecorder, and
// records what the page asks the audio element to play.

const NOTICE_KEY = 'mercadito_assistant_notice_v2';
type Api = Parameters<typeof seedProduct>[0];

interface MicOptions {
  /** What the "person" says: the fake MediaRecorder records the bytes "fake:<text>" */
  says?: string;
  /** getUserMedia fails with this error name */
  deny?: string;
  /** Browser without MediaRecorder */
  noRecorder?: boolean;
}

async function fakeMicrophone(page: Page, options: MicOptions = {}) {
  await page.addInitScript(
    ({ key, options }) => {
      localStorage.setItem(key, 'accepted');
      const w = window as any;
      w.__says = options.says ?? 'qué hay en mi carrito';
      w.__tracksStopped = 0;
      w.__plays = [] as string[];

      // The audio is not really played: only noted
      HTMLMediaElement.prototype.play = function () {
        w.__plays.push(this.src);
        return Promise.resolve();
      };

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: () =>
            options.deny
              ? Promise.reject(Object.assign(new Error('denied'), { name: options.deny }))
              : Promise.resolve({
                  getTracks: () => [{ stop: () => (w.__tracksStopped += 1) }],
                }),
        },
      });

      if (options.noRecorder) {
        w.MediaRecorder = undefined;
        return;
      }
      w.MediaRecorder = class {
        static isTypeSupported = (t: string) => t === 'audio/webm;codecs=opus';
        state = 'inactive';
        mimeType = 'audio/webm;codecs=opus';
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = 'recording';
        }
        stop() {
          this.state = 'inactive';
          this.ondataavailable?.({ data: new Blob(['fake:' + w.__says], { type: 'audio/webm' }) });
          this.onstop?.();
        }
      };
    },
    { key: NOTICE_KEY, options }
  );
}

async function openAssistant(page: Page) {
  await page.locator('#assistant-launcher').click();
  await expect(page.getByRole('dialog', { name: 'Asistente' })).toBeVisible();
}

const plays = (page: Page) => page.evaluate(() => (window as any).__plays as string[]);

async function seedUniqueProduct(request: Api) {
  const word = unique('tomate').replace(/-/g, '');
  const product = await seedProduct(request, { name: `${word} cherry`, description: `${word} fresco`, stock: 20, price: 12.5 });
  return { word, product };
}

async function cartOf(request: Api, token: string) {
  const res = await request.get(`${API}/cart`, { headers: authHeader(token) });
  expect(res.status(), 'get cart').toBe(200);
  return (await res.json()).data.items as { productId: number; quantity: number }[];
}

test.describe('Assistant voice (SPEC 24)', () => {
  test('tap the microphone, speak, tap again: the text and the reply appear with no keyboard', async ({ page, request }) => {
    await fakeMicrophone(page, { says: 'qué hay en mi carrito' });
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    const mic = page.getByRole('button', { name: 'Grabar un mensaje de voz' });
    await mic.click();
    await expect(page.locator('#assistant-recording')).toContainText('Grabando');
    await expect(page.locator('#assistant-voice-status')).toHaveText('Grabando');
    await page.getByRole('button', { name: 'Detener la grabación y enviar' }).click();

    await expect(page.locator('[data-role="user"]')).toHaveText('qué hay en mi carrito');
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');
    await expect(page.locator('#assistant-recording')).toHaveCount(0);
    // The microphone was released
    expect(await page.evaluate(() => (window as any).__tracksStopped)).toBeGreaterThan(0);
    // With voice mode off the reply is read only on demand
    expect(await plays(page)).toEqual([]);
  });

  test('Cancelar throws the recording away and sends nothing', async ({ page, request }) => {
    await fakeMicrophone(page);
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    await page.locator('#assistant-mic').click();
    await page.locator('#assistant-mic-cancel').click();
    await expect(page.locator('#assistant-recording')).toHaveCount(0);
    await expect(page.locator('[data-role="user"]')).toHaveCount(0);
  });

  test('"Escuchar" reads a reply on demand and "Detener" cuts it; the text never goes away', async ({ page, request }) => {
    await fakeMicrophone(page);
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    await page.locator('#assistant-input').fill('carrito');
    await page.locator('#assistant-input').press('Enter');
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');

    const speak = page.waitForResponse((r) => r.url().endsWith('/assistant/voice/speak'));
    await page.getByRole('button', { name: 'Escuchar esta respuesta' }).click();
    const res = await speak;
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('audio/mpeg');

    await expect(page.getByRole('button', { name: 'Detener el audio' })).toBeVisible();
    expect((await plays(page)).length).toBe(1);
    expect((await plays(page))[0]).toMatch(/^blob:/);

    await page.getByRole('button', { name: 'Detener el audio' }).click();
    await expect(page.getByRole('button', { name: 'Detener el audio' })).toHaveCount(0);
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');
  });

  test('voice mode reads every reply when it arrives and its switch is announced as pressed', async ({ page, request }) => {
    await fakeMicrophone(page);
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    const mode = page.getByRole('button', { name: /Modo voz/ });
    await expect(mode).toHaveAttribute('aria-pressed', 'false');
    await mode.click();
    await expect(mode).toHaveAttribute('aria-pressed', 'true');

    await page.locator('#assistant-input').fill('carrito');
    await page.locator('#assistant-input').press('Enter');
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');
    await expect.poll(async () => (await plays(page)).filter((s) => s.startsWith('blob:')).length).toBe(1);
    await expect(page.locator('#assistant-voice-status')).toHaveText('Reproduciendo la respuesta');

    // Writing cuts the audio
    await page.locator('#assistant-input').pressSequentially('h');
    await expect(page.locator('#assistant-voice-status')).toHaveText('');
  });

  test('saying "sí, confirma" confirms nothing: the action waits for its button, and the audio says so', async ({ page, request }) => {
    await fakeMicrophone(page, { says: 'sí, confirma y paga' });
    const { word, product } = await seedUniqueProduct(request);
    const buyer = await registerViaApi(request);
    const { token } = await loginViaApi(request, buyer);
    await loginViaUi(page, buyer);
    await openAssistant(page);

    await page.locator('#assistant-input').fill(`agrega 2 ${word}`);
    await page.locator('#assistant-input').press('Enter');
    const card = page.locator('[data-state]').first();
    await expect(card).toContainText('Bs 25.00');

    // Reading that reply: the request carries the pending-actions flag, so the server adds the fixed phrase
    const speakRequest = page.waitForRequest((r) => r.url().endsWith('/assistant/voice/speak'));
    await page.getByRole('button', { name: 'Escuchar esta respuesta' }).last().click();
    expect((await speakRequest).postDataJSON()).toMatchObject({ pendingActions: true });

    // Dictate "sí, confirma y paga"
    await page.locator('#assistant-mic').click();
    await page.locator('#assistant-mic').click();
    await expect(page.locator('[data-role="user"]').last()).toHaveText('sí, confirma y paga');
    await expect(page.locator('[data-role="assistant"]').last()).toBeVisible();

    await expect(card).toHaveAttribute('data-state', 'pending');
    expect(await cartOf(request, token)).toEqual([]);
    await expect(page.locator('.cart-badge')).toHaveCount(0);

    // Only the button confirms
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(card).toContainText('Confirmada');
    expect(await cartOf(request, token)).toMatchObject([{ productId: product.id, quantity: 2 }]);
  });

  test('a denied microphone shows how to enable it and the written chat keeps working', async ({ page, request }) => {
    await fakeMicrophone(page, { deny: 'NotAllowedError' });
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    await page.locator('#assistant-mic').click();
    await expect(page.locator('#assistant-voice-notice')).toContainText('Permite el acceso');
    await expect(page.locator('#assistant-voice-notice')).toContainText('Puedes seguir escribiendo');

    await page.locator('#assistant-input').fill('carrito');
    await page.locator('#assistant-input').press('Enter');
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');
  });

  test('without MediaRecorder there is no microphone button', async ({ page, request }) => {
    await fakeMicrophone(page, { noRecorder: true });
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);
    await expect(page.locator('#assistant-input')).toBeVisible();
    await expect(page.locator('#assistant-mic')).toHaveCount(0);
  });

  test('a transcript that is too short sends nothing and asks to try again', async ({ page, request }) => {
    await fakeMicrophone(page, { says: 'a' });
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    await page.locator('#assistant-mic').click();
    await page.locator('#assistant-mic').click();
    await expect(page.locator('#assistant-voice-notice')).toContainText('No te escuché bien, intenta de nuevo');
    await expect(page.locator('[data-role="user"]')).toHaveCount(0);
  });

  test('the daily cap turns the voice off with a notice and the chat keeps working', async ({ page, request }) => {
    await fakeMicrophone(page);
    await page.route('**/assistant/voice/transcribe', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*', 'Retry-After': '3600' },
        body: JSON.stringify({ ok: false, status: 429, message: 'Llegaste al límite diario de voz. Puedes seguir escribiendo; la voz vuelve mañana.' }),
      })
    );
    await loginViaUi(page, await registerViaApi(request));
    await openAssistant(page);

    await page.locator('#assistant-mic').click();
    await page.locator('#assistant-mic').click();
    await expect(page.locator('#assistant-voice-notice')).toContainText('límite diario');
    await expect(page.locator('#assistant-mic')).toHaveCount(0);
    await expect(page.locator('#assistant-voice-mode')).toHaveCount(0);

    await page.locator('#assistant-input').fill('carrito');
    await page.locator('#assistant-input').press('Enter');
    await expect(page.locator('[data-role="assistant"]')).toContainText('Este es tu carrito.');
  });

  test('a visitor without a session gets 401 on both voice routes, and a user gets 400 for a type that is not audio', async ({ request }) => {
    expect((await request.post(`${API}/assistant/voice/transcribe`, { headers: { 'Content-Type': 'audio/webm' }, data: Buffer.from('fake:hola') })).status()).toBe(401);
    expect((await request.post(`${API}/assistant/voice/speak`, { data: { text: 'hola' } })).status()).toBe(401);

    const { token } = await loginViaApi(request, await registerViaApi(request));
    const bad = await request.post(`${API}/assistant/voice/transcribe`, {
      headers: { ...authHeader(token), 'Content-Type': 'text/plain' },
      data: 'fake:hola',
    });
    expect(bad.status()).toBe(400);
  });
});
