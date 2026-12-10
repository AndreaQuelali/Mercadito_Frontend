import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { of } from 'rxjs';
import {
  AssistantService,
  CONVERSATION_KEY,
  MSG_CART_CHANGED,
  MSG_EXPIRED,
  MSG_RESOLVED,
  MSG_VOICE_DAILY,
  MSG_VOICE_DENIED,
  MSG_VOICE_NOT_HEARD,
  NOTICE_KEY,
  VOICE_MODE_KEY,
} from './assistant.service';
import { VoiceError } from './assistant-voice.service';
import { AuthService } from './auth.service';
import { CartService } from './cart.service';
import { ToastService } from './toast.service';
import { environment } from '../../environments/environment';

type ChatEntryForTest = import('./assistant.service').ChatEntry;
const BASE = `${environment.apiUrl}/assistant`;
const ID = '11111111-1111-4111-8111-111111111111';
const ACTION = {
  id: 'a1',
  type: 'add_to_cart' as const,
  summary: 'Agregar 2 kg de Tomate (Bs 25.00)',
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
};
const PRODUCT = { id: 7, name: 'Tomate', description: '', price: 12.5, unit: 'kg', stock: 4, image: 'x.jpg' };

@Component({ standalone: true, template: '' })
class HostStub {}

describe('AssistantService', () => {
  let svc: AssistantService;
  let http: HttpTestingController;
  let loggedIn: ReturnType<typeof signal<boolean>>;
  let cartLoad: jasmine.Spy;
  let toast: jasmine.SpyObj<ToastService>;

  // Angular 16 runs effects during change detection, so a host component drives them
  let host: ReturnType<typeof TestBed.createComponent<HostStub>>;
  const tick = () => host.detectChanges();

  function setup(opts: { stored?: string; logged?: boolean } = {}) {
    sessionStorage.clear();
    localStorage.removeItem(NOTICE_KEY);
    localStorage.removeItem(VOICE_MODE_KEY);
    if (opts.stored) sessionStorage.setItem(CONVERSATION_KEY, opts.stored);
    loggedIn = signal(opts.logged ?? true);
    cartLoad = jasmine.createSpy('load').and.returnValue(of({ id: 1, items: [] }));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, HostStub],
      providers: [
        { provide: AuthService, useValue: { isLoggedIn: loggedIn } },
        { provide: CartService, useValue: { load: cartLoad } },
        { provide: ToastService, useValue: toast },
      ],
    });
    host = TestBed.createComponent(HostStub);
    svc = TestBed.inject(AssistantService);
    http = TestBed.inject(HttpTestingController);
    tick();
  }

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.removeItem(NOTICE_KEY);
  });

  const reply = (over: object = {}) => ({
    ok: true,
    message: '',
    data: { conversationId: ID, reply: 'Hola', products: [], pendingActions: [], ...over },
  });

  describe('status', () => {
    it('is enabled when the backend says so', () => {
      setup();
      svc.loadStatus();
      http.expectOne(`${BASE}/status`).flush({ ok: true, message: '', data: { enabled: true, model: 'm' } });
      expect(svc.enabled()).toBeTrue();
    });

    it('stays off when the backend says no or fails', () => {
      setup();
      svc.loadStatus();
      http.expectOne(`${BASE}/status`).flush({ ok: true, message: '', data: { enabled: false, model: null } });
      expect(svc.enabled()).toBeFalse();

      svc.loadStatus();
      http.expectOne(`${BASE}/status`).flush('x', { status: 500, statusText: 'err' });
      expect(svc.enabled()).toBeFalse();
    });
  });

  describe('send', () => {
    it('posts the message and keeps products, actions and the conversation id', () => {
      setup();
      svc.send('  agrega 2 tomates ');
      const req = http.expectOne(`${BASE}/messages`);
      expect(req.request.body).toEqual({ message: 'agrega 2 tomates', conversationId: undefined });
      expect(svc.sending()).toBeTrue();
      req.flush(reply({ products: [PRODUCT], pendingActions: [ACTION] }));

      expect(svc.sending()).toBeFalse();
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBe(ID);
      const [user, assistant] = svc.entries();
      expect(user).toEqual({ kind: 'user', text: 'agrega 2 tomates' });
      expect(assistant.kind === 'assistant' && assistant.products.length).toBe(1);
      expect(assistant.kind === 'assistant' && assistant.actions[0].state).toBe('pending');
    });

    it('reuses the conversation on the next message', () => {
      setup({ stored: ID });
      svc.send('hola');
      expect(http.expectOne(`${BASE}/messages`).request.body.conversationId).toBe(ID);
    });

    it('does not send empty, over-long or concurrent messages', () => {
      setup();
      svc.send('   ');
      svc.send('x'.repeat(1001));
      http.expectNone(`${BASE}/messages`);

      svc.send('x'.repeat(1000));
      svc.send('otro');
      http.expectOne(`${BASE}/messages`);
    });

    it('503 shows "no disponible" and retry resends the same message once', () => {
      setup();
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush({ message: 'x' }, { status: 503, statusText: 'x' });
      const last = svc.entries()[1];
      expect(last).toEqual({ kind: 'error', text: 'El asistente no está disponible ahora', retryable: true });

      svc.retry();
      expect(svc.entries().length).toBe(1); // the error is gone, the user message is not duplicated
      const req = http.expectOne(`${BASE}/messages`);
      expect(req.request.body.message).toBe('hola');
      req.flush(reply());
      expect(svc.entries().map((e) => e.kind)).toEqual(['user', 'assistant']);
    });

    it('429 shows the wait given by Retry-After', () => {
      setup();
      svc.send('hola');
      http
        .expectOne(`${BASE}/messages`)
        .flush({ message: 'x' }, { status: 429, statusText: 'x', headers: { 'Retry-After': '42' } });
      const last = svc.entries()[1];
      expect(last.kind === 'error' && last.text).toContain('Vas muy rápido');
      expect(last.kind === 'error' && last.text).toContain('42');
    });

    it('a network error is retryable', () => {
      setup();
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).error(new ProgressEvent('error'));
      const last = svc.entries()[1];
      expect(last.kind === 'error' && last.retryable).toBeTrue();
    });

    it('an expired stored conversation silently starts a new one with the same message', () => {
      setup({ stored: ID });
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush({ message: 'x' }, { status: 404, statusText: 'x' });
      const again = http.expectOne(`${BASE}/messages`);
      expect(again.request.body.conversationId).toBeUndefined();
      again.flush(reply({ conversationId: 'new-id' }));

      expect(svc.entries().map((e) => e.kind)).toEqual(['user', 'assistant']);
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBe('new-id');
    });
  });

  describe('resume', () => {
    it('restores the messages and hangs pending actions from the last assistant message', () => {
      setup({ stored: ID });
      svc.resume();
      http.expectOne(`${BASE}/conversations/${ID}`).flush({
        ok: true,
        message: '',
        data: {
          conversationId: ID,
          messages: [
            { role: 'user', content: 'hola', at: '' },
            { role: 'assistant', content: 'Qué buscas', at: '' },
            { role: 'action_event', content: 'Agregar tomate', at: '' },
          ],
          pendingActions: [ACTION],
        },
      });
      expect(svc.entries().map((e) => e.kind)).toEqual(['user', 'assistant', 'event']);
      const assistant = svc.entries()[1];
      expect(assistant.kind === 'assistant' && assistant.actions[0].id).toBe('a1');
    });

    it('asks the server only once per page load', () => {
      setup({ stored: ID });
      svc.resume();
      http.expectOne(`${BASE}/conversations/${ID}`).flush({ ok: true, message: '', data: { conversationId: ID, messages: [], pendingActions: [] } });
      svc.resume();
      http.expectNone(`${BASE}/conversations/${ID}`);
    });

    it('a 404 starts a new conversation without showing an error', () => {
      setup({ stored: ID });
      svc.resume();
      http.expectOne(`${BASE}/conversations/${ID}`).flush({ message: 'x' }, { status: 404, statusText: 'x' });
      expect(svc.entries()).toEqual([]);
      expect(svc.conversationId()).toBeNull();
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBeNull();
    });

    it('does nothing for a guest or without a stored conversation', () => {
      setup({ stored: ID, logged: false });
      svc.resume();
      http.expectNone(`${BASE}/conversations/${ID}`);
    });
  });

  describe('new conversation and logout', () => {
    it('"Nueva conversación" empties the panel and forgets the id', () => {
      setup();
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush(reply());
      svc.newConversation();
      expect(svc.entries()).toEqual([]);
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBeNull();
    });

    it('logging out discards the conversation and closes the panel', () => {
      setup();
      svc.openPanel();
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush(reply());

      loggedIn.set(false);
      tick();

      expect(svc.entries()).toEqual([]);
      expect(svc.open()).toBeFalse();
      expect(sessionStorage.getItem(CONVERSATION_KEY)).toBeNull();
    });

    it('remembers the accepted privacy notice', () => {
      setup();
      expect(svc.noticeAccepted()).toBeFalse();
      svc.acceptNotice();
      expect(svc.noticeAccepted()).toBeTrue();
      expect(localStorage.getItem(NOTICE_KEY)).toBe('accepted');
    });
  });

  describe('pending actions', () => {
    const withAction = (type: typeof ACTION.type | 'checkout' = 'add_to_cart') => {
      svc.send('agrega');
      http.expectOne(`${BASE}/messages`).flush(reply({ pendingActions: [{ ...ACTION, type }] }));
    };
    const stateOf = () => {
      const e = svc.entries()[1];
      return e.kind === 'assistant' ? e.actions[0] : undefined;
    };

    it('confirm reloads the cart, shows a toast and marks it confirmed', () => {
      setup();
      withAction();
      svc.confirm('a1');
      expect(stateOf()?.state).toBe('confirming');
      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: true, message: '', data: { action: {}, result: {} } });

      expect(stateOf()?.state).toBe('confirmed');
      expect(cartLoad).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalled();
    });

    it('a double click sends one request', () => {
      setup();
      withAction();
      svc.confirm('a1');
      svc.confirm('a1');
      svc.reject('a1');
      http.expectOne(`${BASE}/actions/a1/confirm`);
      http.expectNone(`${BASE}/actions/a1/reject`);
    });

    it('confirming an order adds the order number and a link to /orders', () => {
      setup();
      withAction('checkout');
      svc.confirm('a1');
      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: true, message: '', data: { action: {}, result: { checkoutId: 'c', orders: [{ id: 42 }] } } });

      const event = svc.entries()[2];
      expect(event).toEqual({ kind: 'event', text: 'Pedido #42 creado.', link: { label: 'Ver mis pedidos', url: '/orders' } });
    });

    it('lists every order when the purchase was split between stands', () => {
      setup();
      withAction('checkout');
      svc.confirm('a1');
      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: true, message: '', data: { action: {}, result: { checkoutId: 'c', orders: [{ id: 42 }, { id: 43 }] } } });

      expect(svc.entries()[2]).toEqual({ kind: 'event', text: 'Pedidos #42, #43 creados.', link: { label: 'Ver mis pedidos', url: '/orders' } });
    });

    const failWith = (status: number, message: string) => {
      setup();
      withAction();
      svc.confirm('a1');
      http.expectOne(`${BASE}/actions/a1/confirm`).flush({ ok: false, message, status }, { status, statusText: 'x' });
    };

    it('409 because the cart changed', () => {
      failWith(409, 'Tu carrito cambió desde que se propuso el pedido. Pídeme el pedido de nuevo.');
      expect(stateOf()).toEqual(jasmine.objectContaining({ state: 'failed', error: MSG_CART_CHANGED }));
    });

    it('409 because it was already resolved elsewhere', () => {
      failWith(409, 'Esta acción ya fue resuelta');
      expect(stateOf()).toEqual(jasmine.objectContaining({ state: 'failed', error: MSG_RESOLVED }));
    });

    it('404 means the proposal expired', () => {
      failWith(404, 'Acción no encontrada o vencida');
      expect(stateOf()).toEqual(jasmine.objectContaining({ state: 'expired', error: MSG_EXPIRED }));
    });

    it('400 shows the reason the backend gives', () => {
      failWith(400, 'No hay suficiente stock de Tomate');
      expect(stateOf()).toEqual(jasmine.objectContaining({ state: 'failed', error: 'No hay suficiente stock de Tomate' }));
    });

    it('a server error leaves the action pending so it can be tried again', () => {
      failWith(500, 'boom');
      expect(stateOf()?.state).toBe('pending');
      expect(toast.error).toHaveBeenCalled();
    });

    it('reject marks it rejected and never reloads the cart', () => {
      setup();
      withAction();
      svc.reject('a1');
      http.expectOne(`${BASE}/actions/a1/reject`).flush({ ok: true, message: '', data: {} });
      expect(stateOf()?.state).toBe('rejected');
      expect(cartLoad).not.toHaveBeenCalled();
    });

    it('markExpired only affects pending actions', () => {
      setup();
      withAction();
      svc.markExpired('a1');
      expect(stateOf()?.state).toBe('expired');
    });
  });

  describe('voice (SPEC 24)', () => {
    const VOICE_ON = { ok: true, message: '', data: { enabled: true, model: 'm', voice: { stt: true, tts: true } } };
    const RECORDING = { blob: new Blob(['x'], { type: 'audio/webm' }), seconds: 3 };
    let speak: jasmine.Spy;
    let stopSpeaking: jasmine.Spy;

    function setupVoice(opts: { status?: object; supported?: boolean; mode?: boolean } = {}) {
      setup();
      if (opts.mode) localStorage.setItem(VOICE_MODE_KEY, 'on');
      // The mode is read when the service is created: rebuild the signal the way the page load would
      if (opts.mode) svc.voiceMode.set(true);
      spyOn(svc.voice, 'supported').and.returnValue(opts.supported ?? true);
      speak = spyOn(svc.voice, 'speak').and.returnValue(Promise.resolve());
      stopSpeaking = spyOn(svc.voice, 'stopSpeaking').and.callThrough();
      spyOn(svc.voice, 'unlock');
      svc.loadStatus();
      http.expectOne(`${BASE}/status`).flush(opts.status ?? VOICE_ON);
    }

    /** Lets the promises of the recording flow settle */
    const flushPromises = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };

    afterEach(() => localStorage.removeItem(VOICE_MODE_KEY));

    it('the controls exist only when the server, the browser and the daily cap allow them', () => {
      setupVoice();
      expect(svc.micAvailable()).toBeTrue();
      expect(svc.speechAvailable()).toBeTrue();

      svc.voiceCapped.set(true);
      expect(svc.micAvailable()).toBeFalse();
      expect(svc.speechAvailable()).toBeFalse();
    });

    it('no voice in the status (older server, assistant or voice off) means no controls', () => {
      setupVoice({ status: { ok: true, message: '', data: { enabled: true, model: 'm' } } });
      expect(svc.micAvailable()).toBeFalse();
      expect(svc.speechAvailable()).toBeFalse();
    });

    it('a browser that cannot record has no microphone but can still listen', () => {
      setupVoice({ supported: false });
      expect(svc.micAvailable()).toBeFalse();
      expect(svc.speechAvailable()).toBeTrue();
    });

    it('the privacy notice has its own key: whoever accepted the old one sees it again', () => {
      expect(NOTICE_KEY).toBe('mercadito_assistant_notice_v2');
      localStorage.setItem('mercadito_assistant_notice_v1', 'accepted');
      setup();
      expect(svc.noticeAccepted()).toBeFalse();
      localStorage.removeItem('mercadito_assistant_notice_v1');
    });

    it('tap, speak, tap: the transcription goes through the normal message route', async () => {
      setupVoice();
      const start = spyOn(svc.voice, 'start').and.callFake(async () => svc.voice.state.set('recording'));
      spyOn(svc.voice, 'stop').and.callFake(async () => RECORDING);
      spyOn(svc.voice, 'transcribe').and.returnValue(Promise.resolve('agrega 2 tomates'));

      await svc.toggleRecording();
      expect(start).toHaveBeenCalled();
      await svc.toggleRecording();
      await flushPromises();

      const req = http.expectOne(`${BASE}/messages`);
      expect(req.request.body.message).toBe('agrega 2 tomates');
      expect(svc.entries()[0]).toEqual({ kind: 'user', text: 'agrega 2 tomates' });
      req.flush(reply({ reply: 'Listo' }));
      expect(svc.entries()[1].kind).toBe('assistant');
    });

    it('a transcript like "sí, confirma" is only a message: nothing calls confirm or reject', async () => {
      setupVoice();
      spyOn(svc.voice, 'start').and.callFake(async () => svc.voice.state.set('recording'));
      spyOn(svc.voice, 'stop').and.callFake(async () => RECORDING);
      spyOn(svc.voice, 'transcribe').and.returnValue(Promise.resolve('sí, confirma y paga'));
      svc.entries.set([{ kind: 'assistant', text: 'Propuse esto', products: [], actions: [{ ...ACTION, state: 'pending' }] }]);

      await svc.toggleRecording();
      await svc.toggleRecording();
      await flushPromises();

      http.expectOne(`${BASE}/messages`).flush(reply());
      http.expectNone(`${BASE}/actions/a1/confirm`);
      http.expectNone(`${BASE}/actions/a1/reject`);
      expect(cartLoad).not.toHaveBeenCalled();
      const action = (svc.entries()[0] as Extract<ChatEntryForTest, { kind: 'assistant' }>).actions[0];
      expect(action.state).toBe('pending');
    });

    it('a transcription with less than 2 characters sends nothing and says so', async () => {
      setupVoice();
      spyOn(svc.voice, 'start').and.callFake(async () => svc.voice.state.set('recording'));
      spyOn(svc.voice, 'stop').and.callFake(async () => RECORDING);
      spyOn(svc.voice, 'transcribe').and.returnValue(Promise.resolve('a'));

      await svc.toggleRecording();
      await svc.toggleRecording();
      await flushPromises();

      http.expectNone(`${BASE}/messages`);
      expect(svc.voiceNotice()).toBe(MSG_VOICE_NOT_HEARD);
      expect(svc.entries().length).toBe(0);
    });

    it('a denied permission shows how to enable it and leaves the written chat working', async () => {
      setupVoice();
      spyOn(svc.voice, 'start').and.returnValue(Promise.reject(new VoiceError('denied')));
      await svc.toggleRecording();
      expect(svc.voiceNotice()).toBe(MSG_VOICE_DENIED);

      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush(reply());
      expect(svc.entries().length).toBe(2);
    });

    it('a failed transcription keeps the chat working and shows a notice', async () => {
      setupVoice();
      spyOn(svc.voice, 'start').and.callFake(async () => svc.voice.state.set('recording'));
      spyOn(svc.voice, 'stop').and.callFake(async () => RECORDING);
      spyOn(svc.voice, 'transcribe').and.returnValue(Promise.reject(new VoiceError('unavailable')));
      await svc.toggleRecording();
      await svc.toggleRecording();
      await flushPromises();
      expect(svc.voiceNotice()).toContain('No pudimos transcribir');
      expect(svc.micAvailable()).toBeTrue();
    });

    it('the daily cap turns the microphone and the audio off with a notice', async () => {
      setupVoice();
      spyOn(svc.voice, 'start').and.callFake(async () => svc.voice.state.set('recording'));
      spyOn(svc.voice, 'stop').and.callFake(async () => RECORDING);
      spyOn(svc.voice, 'transcribe').and.returnValue(Promise.reject(new VoiceError('daily')));
      await svc.toggleRecording();
      await svc.toggleRecording();
      await flushPromises();
      expect(svc.voiceCapped()).toBeTrue();
      expect(svc.voiceNotice()).toBe(MSG_VOICE_DAILY);
      expect(svc.micAvailable()).toBeFalse();
      expect(svc.speechAvailable()).toBeFalse();
    });

    it('with voice mode on, a reply is read aloud when it arrives, with the pending-actions flag', () => {
      setupVoice({ mode: true });
      svc.send('agrega 2 tomates');
      http.expectOne(`${BASE}/messages`).flush(reply({ reply: 'Te propongo esto', pendingActions: [ACTION] }));
      expect(speak).toHaveBeenCalledOnceWith('Te propongo esto', true, 1);
    });

    it('with voice mode off, a reply is not read by itself; listen() reads it on demand', () => {
      setupVoice();
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush(reply({ reply: 'Hola, ¿qué buscas?' }));
      expect(speak).not.toHaveBeenCalled();

      svc.listen(1);
      expect(speak).toHaveBeenCalledOnceWith('Hola, ¿qué buscas?', false, 1);
    });

    it('only the text of the reply is read: nothing is spoken for an entry without text or for a user entry', () => {
      setupVoice();
      svc.entries.set([
        { kind: 'user', text: 'hola' },
        { kind: 'assistant', text: '', products: [], actions: [{ ...ACTION, state: 'pending' }] },
      ]);
      svc.listen(0);
      svc.listen(1);
      expect(speak).not.toHaveBeenCalled();
    });

    it('a browser that blocks the automatic audio leaves that reply with its Escuchar button', async () => {
      setupVoice({ mode: true });
      speak.and.returnValue(Promise.reject(new VoiceError('blocked')));
      svc.send('hola');
      http.expectOne(`${BASE}/messages`).flush(reply());
      await flushPromises();
      expect(svc.autoplayBlocked().has(1)).toBeTrue();
      expect(svc.voiceNotice()).toBeNull();
    });

    it('a failed synthesis shows a notice and the text stays', async () => {
      setupVoice();
      svc.entries.set([{ kind: 'assistant', text: 'Hola', products: [], actions: [] }]);
      speak.and.returnValue(Promise.reject(new VoiceError('unavailable')));
      svc.listen(0);
      await flushPromises();
      expect(svc.voiceNotice()).toContain('No pudimos reproducir');
      expect(svc.entries().length).toBe(1);
    });

    it('sending a message cuts the audio in progress', () => {
      setupVoice();
      svc.send('hola');
      expect(stopSpeaking).toHaveBeenCalled();
      http.expectOne(`${BASE}/messages`).flush(reply());
    });

    it('toggling the voice mode is remembered and silences the audio when it is turned off', () => {
      setupVoice();
      svc.toggleVoiceMode();
      expect(svc.voiceMode()).toBeTrue();
      expect(localStorage.getItem(VOICE_MODE_KEY)).toBe('on');
      svc.toggleVoiceMode();
      expect(svc.voiceMode()).toBeFalse();
      expect(localStorage.getItem(VOICE_MODE_KEY)).toBe('off');
      expect(stopSpeaking).toHaveBeenCalled();
    });

    it('logging out releases the microphone and the audio', () => {
      setupVoice();
      const release = spyOn(svc.voice, 'release');
      loggedIn.set(false);
      tick();
      expect(release).toHaveBeenCalled();
    });
  });
});
