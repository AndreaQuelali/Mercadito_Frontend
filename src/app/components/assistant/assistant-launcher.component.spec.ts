import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AssistantLauncherComponent, isMarketplacePath } from './assistant-launcher.component';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { AssistantService, CONVERSATION_KEY, NOTICE_KEY, SUGGESTIONS, VOICE_MODE_KEY } from '../../services/assistant.service';
import { environment } from '../../../environments/environment';

const BASE = `${environment.apiUrl}/assistant`;
const ID = '11111111-1111-4111-8111-111111111111';
const PRODUCT = { id: 7, name: 'Tomate', description: '', price: 12.5, unit: 'kg', stock: 4, image: 'x.jpg' };
const ACTION = {
  id: 'a1',
  type: 'add_to_cart',
  summary: 'Agregar 2 kg de Tomate (Bs 25.00)',
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
};

@Component({ standalone: true, template: '' })
class PageStub {}

describe('isMarketplacePath', () => {
  it('matches the marketplace pages, with or without query and trailing slash', () => {
    for (const url of ['/home', '/products', '/products?q=pan', '/product/12', '/cart', '/checkout', '/orders/', '/orders#top']) {
      expect(isMarketplacePath(url)).withContext(url).toBeTrue();
    }
  });

  it('does not match the landing, auth, seller or unknown pages', () => {
    for (const url of ['/', '', '/auth/login', '/auth/register', '/reset-password', '/dashboard', '/dashboard/products', '/seller/onboarding', '/admin/sellers', '/product', '/product/1/extra']) {
      expect(isMarketplacePath(url)).withContext(url).toBeFalse();
    }
  });
});

const originalMediaRecorder = (window as unknown as Record<string, unknown>)['MediaRecorder'];

describe('AssistantLauncherComponent', () => {
  let fixture: ComponentFixture<AssistantLauncherComponent>;
  let http: HttpTestingController;
  let router: Router;
  let loggedIn: ReturnType<typeof signal<boolean>>;
  let el: HTMLElement;

  const q = <T extends HTMLElement = HTMLElement>(selector: string) => el.querySelector<T>(selector);
  const qa = (selector: string) => Array.from(el.querySelectorAll<HTMLElement>(selector));

  /** Lets the effects, the focus timers and the DOM settle */
  async function settle() {
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
  }

  async function setup(opts: { url?: string; enabled?: boolean; logged?: boolean; stored?: string; notice?: boolean; voice?: { stt: boolean; tts: boolean }; recorder?: boolean } = {}) {
    sessionStorage.clear();
    localStorage.removeItem(NOTICE_KEY);
    if (opts.notice !== false) localStorage.setItem(NOTICE_KEY, 'accepted');
    if (opts.stored) sessionStorage.setItem(CONVERSATION_KEY, opts.stored);
    loggedIn = signal(opts.logged ?? true);
    localStorage.removeItem(VOICE_MODE_KEY);
    // A browser that can record (the spec never touches a real microphone)
    (window as unknown as Record<string, unknown>)['MediaRecorder'] = opts.recorder === false ? undefined : class {};

    TestBed.configureTestingModule({
      imports: [AssistantLauncherComponent, HttpClientTestingModule, RouterTestingModule.withRoutes([{ path: '**', component: PageStub }])],
      providers: [
        { provide: AuthService, useValue: { isLoggedIn: loggedIn } },
        { provide: CartService, useValue: { load: () => of({ id: 1, items: [] }) } },
      ],
    });
    router = TestBed.inject(Router);
    http = TestBed.inject(HttpTestingController);
    await router.navigateByUrl(opts.url ?? '/home');

    fixture = TestBed.createComponent(AssistantLauncherComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${BASE}/status`).flush({ ok: true, message: '', data: { enabled: opts.enabled ?? true, model: 'm', ...(opts.voice ? { voice: opts.voice } : {}) } });
    await settle();
  }

  async function openPanel() {
    q('#assistant-launcher')!.click();
    await settle();
    // The panel is a lazy chunk: wait for it to be created
    for (let i = 0; i < 100 && !q('#assistant-panel'); i++) {
      await new Promise((r) => setTimeout(r, 10));
      await settle();
    }
  }

  async function sendReply(body: object = {}) {
    await settle();
    http.expectOne(`${BASE}/messages`).flush({
      ok: true,
      message: '',
      data: { conversationId: ID, reply: 'Hola', products: [], pendingActions: [], ...body },
    });
    await settle();
  }

  afterEach(() => {
    http.verify();
    localStorage.removeItem(VOICE_MODE_KEY);
    (window as unknown as Record<string, unknown>)['MediaRecorder'] = originalMediaRecorder;
    sessionStorage.clear();
    localStorage.removeItem(NOTICE_KEY);
    document.body.classList.remove('assistant-open');
  });

  describe('visibility', () => {
    it('shows the button on a marketplace page', async () => {
      await setup({ url: '/products' });
      expect(q('#assistant-launcher')).not.toBeNull();
    });

    it('hides it on the landing, auth and dashboard pages', async () => {
      await setup({ url: '/' });
      expect(q('#assistant-launcher')).toBeNull();

      await router.navigateByUrl('/auth/login');
      await settle();
      expect(q('#assistant-launcher')).toBeNull();

      await router.navigateByUrl('/dashboard/sales');
      await settle();
      expect(q('#assistant-launcher')).toBeNull();

      await router.navigateByUrl('/cart');
      await settle();
      expect(q('#assistant-launcher')).not.toBeNull();
    });

    it('is hidden everywhere when the assistant is disabled', async () => {
      await setup({ enabled: false });
      expect(q('#assistant-launcher')).toBeNull();
    });

    it('a guest sees the button', async () => {
      await setup({ logged: false });
      expect(q('#assistant-launcher')).not.toBeNull();
    });
  });

  describe('guest', () => {
    it('explains that a session is needed and links to the login with the current page', async () => {
      await setup({ logged: false, url: '/product/12' });
      await openPanel();

      expect(q('#assistant-guest')).not.toBeNull();
      expect(q('#assistant-input')).toBeNull();
      const link = q<HTMLAnchorElement>('#assistant-login-link')!;
      expect(link.getAttribute('href')).toBe('/auth/login?returnUrl=%2Fproduct%2F12');
    });
  });

  describe('dialog', () => {
    it('is a labelled dialog and moves the focus to the text box', async () => {
      await setup();
      await openPanel();

      const dialog = q('#assistant-panel')!;
      expect(dialog.getAttribute('role')).toBe('dialog');
      expect(q(`#${dialog.getAttribute('aria-labelledby')}`)!.textContent).toContain('Asistente');
      for (let i = 0; i < 100 && document.activeElement !== q('#assistant-input'); i++) {
        await new Promise((r) => setTimeout(r, 10));
        await settle();
      }
      expect(document.activeElement).toBe(q('#assistant-input'));
      expect(q('#assistant-messages')!.getAttribute('aria-live')).toBe('polite');
      expect(document.body.classList.contains('assistant-open')).toBeTrue();
    });

    it('Esc closes the panel and returns the focus to the button', async () => {
      await setup();
      await openPanel();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle();

      expect(q('#assistant-panel')).toBeNull();
      expect(document.activeElement).toBe(q('#assistant-launcher'));
      expect(document.body.classList.contains('assistant-open')).toBeFalse();
    });
  });

  describe('privacy notice', () => {
    it('shows the notice the first time, hides the chat until accepted and never again after', async () => {
      await setup({ notice: false });
      await openPanel();
      expect(q('#assistant-notice')!.textContent).toContain('OpenAI');
      expect(q('#assistant-input')).toBeNull();
      expect(q('#assistant-privacy-line')).not.toBeNull();

      q('#assistant-notice-accept')!.click();
      await settle();
      expect(q('#assistant-notice')).toBeNull();
      expect(q('#assistant-input')).not.toBeNull();
      expect(localStorage.getItem(NOTICE_KEY)).toBe('accepted');

      q('#assistant-close')!.click();
      await settle();
      await openPanel();
      expect(q('#assistant-notice')).toBeNull();
      expect(q('#assistant-privacy-line')).not.toBeNull();
    });
  });

  describe('conversation', () => {
    it('shows the 4 suggestions on an empty conversation and a chip sends its text', async () => {
      await setup();
      await openPanel();

      const chips = qa('[id^="assistant-chip-"]');
      expect(chips.map((c) => c.textContent!.trim())).toEqual(SUGGESTIONS);

      chips[1].click();
      expect(http.expectOne(`${BASE}/messages`).request.body.message).toBe('¿Qué tengo en mi carrito?');
      await settle();
      expect(q('[data-role="user"]')!.textContent).toContain('¿Qué tengo en mi carrito?');
    });

    it('disables the box while waiting, shows the typing indicator and re-enables on the reply', async () => {
      await setup();
      await openPanel();
      const input = q<HTMLTextAreaElement>('#assistant-input')!;
      input.value = 'hola';
      input.dispatchEvent(new Event('input'));
      await settle();
      q('#assistant-send')!.click();
      await settle();

      expect(q<HTMLTextAreaElement>('#assistant-input')!.disabled).toBeTrue();
      expect(q('#assistant-typing')).not.toBeNull();

      await sendReply({ reply: 'Hola, ¿qué buscas?' });
      expect(q<HTMLTextAreaElement>('#assistant-input')!.disabled).toBeFalse();
      expect(q('#assistant-typing')).toBeNull();
      expect(q('[data-role="assistant"]')!.textContent).toContain('Hola, ¿qué buscas?');
      expect(document.activeElement).toBe(q('#assistant-input'));
    });

    it('Enter sends and Shift+Enter does not', async () => {
      await setup();
      await openPanel();
      const input = q<HTMLTextAreaElement>('#assistant-input')!;
      input.value = 'hola';
      input.dispatchEvent(new Event('input'));

      const shift = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, cancelable: true });
      input.dispatchEvent(shift);
      expect(shift.defaultPrevented).toBeFalse();
      http.expectNone(`${BASE}/messages`);

      const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      input.dispatchEvent(enter);
      expect(enter.defaultPrevented).toBeTrue();
      http.expectOne(`${BASE}/messages`);
    });

    it('counts up to 1000 characters and refuses to send more', async () => {
      await setup();
      await openPanel();
      const input = q<HTMLTextAreaElement>('#assistant-input')!;

      input.value = 'x'.repeat(1000);
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(q('#assistant-counter')!.textContent!.trim()).toBe('1000/1000');
      expect(q<HTMLButtonElement>('#assistant-send')!.disabled).toBeFalse();

      input.value = 'x'.repeat(1001);
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(q('#assistant-counter')!.textContent!.trim()).toBe('1001/1000');
      expect(q<HTMLButtonElement>('#assistant-send')!.disabled).toBeTrue();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      http.expectNone(`${BASE}/messages`);
    });

    it('products show as cards that link to the detail, with no add button', async () => {
      await setup();
      await openPanel();
      qa('[id^="assistant-chip-"]')[0].click();
      await sendReply({ products: [PRODUCT] });

      const card = q<HTMLAnchorElement>('#assistant-product-7')!;
      expect(card.getAttribute('href')).toBe('/product/7');
      expect(card.textContent).toContain('Tomate');
      expect(card.textContent).toContain('Bs 12.50');
      expect(card.textContent).toContain('4 disponibles');
      expect(card.querySelector('img')!.getAttribute('alt')).toBe('Tomate');
      expect(card.querySelector('button')).toBeNull();
      expect(qa('[data-role="assistant"] button').length).toBe(0);
    });

    it('a 503 shows the error with a retry button that resends the message', async () => {
      await setup();
      await openPanel();
      qa('[id^="assistant-chip-"]')[0].click();
      http.expectOne(`${BASE}/messages`).flush({ message: 'x' }, { status: 503, statusText: 'x' });
      await settle();

      expect(q('[data-role="error"]')!.textContent).toContain('El asistente no está disponible ahora');
      q('#assistant-retry')!.click();
      const retried = http.expectOne(`${BASE}/messages`);
      expect(retried.request.body.message).toBe(SUGGESTIONS[0]);
      retried.flush({ ok: true, message: '', data: { conversationId: ID, reply: 'Hola', products: [], pendingActions: [] } });
      await settle();
      expect(q('[data-role="error"]')).toBeNull();
    });

    it('resumes the stored conversation when the panel opens', async () => {
      await setup({ stored: ID });
      q('#assistant-launcher')!.click();
      http.expectOne(`${BASE}/conversations/${ID}`).flush({
        ok: true,
        message: '',
        data: {
          conversationId: ID,
          messages: [
            { role: 'user', content: 'busca pan', at: '' },
            { role: 'assistant', content: 'Esto encontré', at: '' },
          ],
          pendingActions: [ACTION],
        },
      });
      await settle();

      expect(q('[data-role="user"]')!.textContent).toContain('busca pan');
      expect(q('#assistant-action-a1')).not.toBeNull();
      expect(q('#assistant-empty')).toBeNull();
    });

    it('"Nueva conversación" empties the panel', async () => {
      await setup();
      await openPanel();
      qa('[id^="assistant-chip-"]')[0].click();
      await sendReply();
      expect(q('#assistant-empty')).toBeNull();

      q('#assistant-new')!.click();
      await settle();
      expect(q('#assistant-empty')).not.toBeNull();
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBeNull();
    });

    it('logging out discards the conversation and closes the panel', async () => {
      await setup();
      await openPanel();
      qa('[id^="assistant-chip-"]')[0].click();
      await sendReply();

      loggedIn.set(false);
      await settle();

      expect(q('#assistant-panel')).toBeNull();
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBeNull();
    });
  });

  describe('pending actions', () => {
    async function withAction(type = 'add_to_cart') {
      await setup();
      await openPanel();
      qa('[id^="assistant-chip-"]')[0].click();
      await sendReply({ pendingActions: [{ ...ACTION, type }] });
    }

    it('shows the summary, both buttons and the countdown', async () => {
      await withAction();
      expect(q('#assistant-action-summary-a1')!.textContent).toContain('Agregar 2 kg de Tomate');
      expect(q('#assistant-confirm-a1')).not.toBeNull();
      expect(q('#assistant-reject-a1')).not.toBeNull();
      expect(q('#assistant-action-timer-a1')!.textContent).toMatch(/Vence en (9|10):\d\d/);
    });

    it('disables both buttons while confirming and shows "Confirmada" afterwards', async () => {
      await withAction();
      q('#assistant-confirm-a1')!.click();
      await settle();
      expect(q<HTMLButtonElement>('#assistant-confirm-a1')!.disabled).toBeTrue();
      expect(q<HTMLButtonElement>('#assistant-reject-a1')!.disabled).toBeTrue();

      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: true, message: '', data: { action: {}, result: {} } });
      await settle();
      expect(q('#assistant-confirm-a1')).toBeNull();
      expect(q('#assistant-action-status-a1')!.textContent).toContain('Confirmada');
    });

    it('confirming an order adds the order number with a link to /orders', async () => {
      await withAction('checkout');
      q('#assistant-confirm-a1')!.click();
      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: true, message: '', data: { action: {}, result: { checkoutId: 'c', orders: [{ id: 42 }] } } });
      await settle();

      expect(q('[data-role="event"]')!.textContent).toContain('Pedido #42 creado.');
      expect(q<HTMLAnchorElement>('#assistant-event-link')!.getAttribute('href')).toBe('/orders');
    });

    it('rejecting leaves a "Rechazada" card', async () => {
      await withAction();
      q('#assistant-reject-a1')!.click();
      http.expectOne(`${BASE}/actions/a1/reject`).flush({ ok: true, message: '', data: {} });
      await settle();
      expect(q('#assistant-action-status-a1')!.textContent).toContain('Rechazada');
      expect(q('#assistant-confirm-a1')).toBeNull();
    });

    it('a final error removes the buttons and shows its text', async () => {
      await withAction();
      q('#assistant-confirm-a1')!.click();
      http
        .expectOne(`${BASE}/actions/a1/confirm`)
        .flush({ ok: false, status: 409, message: 'Tu carrito cambió desde que se propuso el pedido.' }, { status: 409, statusText: 'x' });
      await settle();

      expect(q('#assistant-action-status-a1')!.textContent).toContain('Tu carrito cambió desde la propuesta');
      expect(q('#assistant-confirm-a1')).toBeNull();
      expect(q('#assistant-reject-a1')).toBeNull();
    });
  });

  describe('voice (SPEC 24)', () => {
    const VOICE = { stt: true, tts: true };

    it('shows no voice control when the server says the voice is off or does not mention it', async () => {
      for (const voice of [undefined, { stt: false, tts: false }]) {
        TestBed.resetTestingModule();
        await setup({ voice });
        await openPanel();
        expect(q('#assistant-mic')).toBeNull();
        expect(q('#assistant-voice-mode')).toBeNull();
        expect(q('.assistant-listen')).toBeNull();
      }
    });

    it('shows the microphone and the voice-mode switch, both with an accessible name', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      const mic = q('#assistant-mic')!;
      expect(mic.getAttribute('aria-label')).toBe('Grabar un mensaje de voz');
      expect(mic.getAttribute('aria-pressed')).toBe('false');
      const mode = q('#assistant-voice-mode')!;
      expect(mode.getAttribute('aria-label')).toContain('Modo voz');
      expect(mode.getAttribute('aria-pressed')).toBe('false');
    });

    it('hides the microphone in a browser that cannot record, but keeps listening', async () => {
      await setup({ voice: VOICE, recorder: false });
      await openPanel();
      expect(q('#assistant-mic')).toBeNull();
      expect(q('#assistant-voice-mode')).not.toBeNull();
    });

    it('does not ask for the microphone when the panel opens', async () => {
      const getUserMedia = jasmine.createSpy('getUserMedia');
      spyOnProperty(navigator, 'mediaDevices', 'get').and.returnValue({ getUserMedia } as unknown as MediaDevices);
      await setup({ voice: VOICE });
      await openPanel();
      expect(getUserMedia).not.toHaveBeenCalled();
    });

    it('the voice-mode switch toggles aria-pressed and is remembered', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      q('#assistant-voice-mode')!.click();
      await settle();
      expect(q('#assistant-voice-mode')!.getAttribute('aria-pressed')).toBe('true');
      expect(localStorage.getItem(VOICE_MODE_KEY)).toBe('on');
    });

    it('with voice mode off every reply has an Escuchar button; turning the mode on takes it away', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      q<HTMLTextAreaElement>('#assistant-input')!.value = 'hola';
      q<HTMLTextAreaElement>('#assistant-input')!.dispatchEvent(new Event('input'));
      q<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
      await sendReply({ reply: 'Hola, ¿qué buscas?' });

      const listen = q('.assistant-listen')!;
      expect(listen.getAttribute('aria-label')).toBe('Escuchar esta respuesta');
      expect(q('[data-role="assistant"]')!.textContent).toContain('Hola, ¿qué buscas?'); // the text is still there

      q('#assistant-voice-mode')!.click();
      await settle();
      expect(q('.assistant-listen')).toBeNull();
    });

    it('shows the recording indicator with a Cancelar button and announces "Grabando"', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      const svc = TestBed.inject(AssistantService);
      svc.voice.state.set('recording');
      await settle();

      expect(q('#assistant-recording')!.textContent).toContain('Grabando');
      expect(q('#assistant-recording-time')!.textContent).toContain('0:00 / 0:30');
      expect(q('#assistant-voice-status')!.textContent).toContain('Grabando');
      expect(q('#assistant-mic')!.getAttribute('aria-label')).toBe('Detener la grabación y enviar');

      const cancel = spyOn(svc, 'cancelRecording');
      q('#assistant-mic-cancel')!.click();
      expect(cancel).toHaveBeenCalled();
      svc.voice.state.set('idle');
    });

    it('shows the voice notice and lets it be closed, without blocking the written chat', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      const svc = TestBed.inject(AssistantService);
      svc.voiceNotice.set('No pudimos usar el micrófono.');
      await settle();
      expect(q('#assistant-voice-notice')!.getAttribute('role')).toBe('alert');
      expect(q<HTMLTextAreaElement>('#assistant-input')!.disabled).toBeFalse();

      q('#assistant-voice-notice button')!.click();
      await settle();
      expect(q('#assistant-voice-notice')).toBeNull();
    });

    it('closing the panel turns the microphone off and silences the audio', async () => {
      await setup({ voice: VOICE });
      await openPanel();
      const release = spyOn(TestBed.inject(AssistantService).voice, 'release').and.callThrough();
      q('#assistant-close')!.click();
      await settle();
      expect(release).toHaveBeenCalled();
    });

    it('the notice mentions the voice', async () => {
      await setup({ notice: false, voice: VOICE });
      await openPanel();
      expect(q('#assistant-notice')!.textContent).toContain('tu voz');
      expect(q('#assistant-privacy-line')!.textContent).toContain('tu voz');
    });
  });
});
