import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AssistantVoiceService, MAX_RECORDING_SECONDS, VoiceError } from './assistant-voice.service';
import { environment } from '../../environments/environment';

const BASE = `${environment.apiUrl}/assistant/voice`;

class FakeTrack {
  stopped = false;
  stop() {
    this.stopped = true;
  }
}

class FakeStream {
  tracks = [new FakeTrack()];
  getTracks() {
    return this.tracks as unknown as MediaStreamTrack[];
  }
}

/** Stands in for MediaRecorder: stop() delivers one chunk and fires onstop, like the real one */
class FakeRecorder {
  static supportedTypes = ['audio/webm;codecs=opus'];
  static last?: FakeRecorder;
  static isTypeSupported = (t: string) => FakeRecorder.supportedTypes.includes(t);
  state: 'inactive' | 'recording' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public stream: FakeStream, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType ?? '';
    FakeRecorder.last = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voz'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

class FakeAudio {
  static last?: FakeAudio;
  src = '';
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playResult: Promise<void> = Promise.resolve();
  constructor() {
    FakeAudio.last = this;
  }
  play() {
    this.paused = false;
    return this.playResult;
  }
  pause() {
    this.paused = true;
  }
}

describe('AssistantVoiceService', () => {
  let voice: AssistantVoiceService;
  let http: HttpTestingController;
  let stream: FakeStream;
  let getUserMedia: jasmine.Spy;
  const win = window as unknown as Record<string, unknown>;
  const original = { MediaRecorder: win['MediaRecorder'], Audio: win['Audio'] };

  beforeEach(() => {
    stream = new FakeStream();
    getUserMedia = jasmine.createSpy('getUserMedia').and.callFake(() => Promise.resolve(stream));
    spyOnProperty(navigator, 'mediaDevices', 'get').and.returnValue({ getUserMedia } as unknown as MediaDevices);
    win['MediaRecorder'] = FakeRecorder;
    win['Audio'] = FakeAudio;
    spyOn(URL, 'createObjectURL').and.returnValue('blob:fake');
    spyOn(URL, 'revokeObjectURL');
    FakeRecorder.supportedTypes = ['audio/webm;codecs=opus'];

    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    voice = TestBed.inject(AssistantVoiceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    voice.release();
    http.verify();
    win['MediaRecorder'] = original.MediaRecorder;
    win['Audio'] = original.Audio;
  });

  describe('support', () => {
    it('is supported when the page is secure and getUserMedia and MediaRecorder exist', () => {
      expect(voice.supported()).toBeTrue();
    });

    it('is not supported without MediaRecorder', () => {
      win['MediaRecorder'] = undefined;
      expect(voice.supported()).toBeFalse();
    });

    it('is not supported without getUserMedia', () => {
      (navigator.mediaDevices as unknown as { getUserMedia?: unknown }).getUserMedia = undefined;
      expect(voice.supported()).toBeFalse();
    });
  });

  describe('recording', () => {
    it('asks for the microphone only when the recording starts, never at construction', async () => {
      expect(getUserMedia).not.toHaveBeenCalled();
      await voice.start();
      expect(getUserMedia).toHaveBeenCalledOnceWith({ audio: true });
      expect(voice.state()).toBe('recording');
    });

    it('records with the best format the browser supports and returns the audio on stop', async () => {
      await voice.start();
      expect(FakeRecorder.last!.mimeType).toBe('audio/webm;codecs=opus');
      const recording = await voice.stop();
      expect(recording!.blob.size).toBeGreaterThan(0);
      expect(recording!.blob.type).toBe('audio/webm;codecs=opus');
      expect(voice.state()).toBe('transcribing');
    });

    it('falls back to mp4 (Safari) and to the default format when none is listed', async () => {
      FakeRecorder.supportedTypes = ['audio/mp4'];
      await voice.start();
      expect(FakeRecorder.last!.mimeType).toBe('audio/mp4');
      voice.cancel();
      FakeRecorder.supportedTypes = [];
      await voice.start();
      expect(FakeRecorder.last!.mimeType).toBe('');
    });

    it('always turns the microphone off: on stop, on cancel and on release', async () => {
      await voice.start();
      await voice.stop();
      expect(stream.tracks[0].stopped).toBeTrue();

      stream = new FakeStream();
      await voice.start();
      voice.cancel();
      expect(stream.tracks[0].stopped).toBeTrue();
      expect(voice.state()).toBe('idle');

      stream = new FakeStream();
      await voice.start();
      voice.release();
      expect(stream.tracks[0].stopped).toBeTrue();
      expect(voice.state()).toBe('idle');
    });

    it('a recording that is cancelled never produces audio', async () => {
      await voice.start();
      voice.cancel();
      expect(await voice.stop()).toBeNull();
    });

    it('cuts the recording by itself at 30 seconds and hands it over', async () => {
      jasmine.clock().install();
      try {
        const base = new Date(2026, 11, 9, 10, 0, 0);
        jasmine.clock().mockDate(base);
        let handed: unknown = null;
        await voice.start((r) => (handed = r));
        jasmine.clock().mockDate(new Date(base.getTime() + (MAX_RECORDING_SECONDS + 0.5) * 1000));
        jasmine.clock().tick(300);
        await Promise.resolve();
        await Promise.resolve();
        expect(handed).not.toBeNull();
        expect((handed as { seconds: number }).seconds).toBeLessThanOrEqual(MAX_RECORDING_SECONDS);
        expect(stream.tracks[0].stopped).toBeTrue();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('maps a denied permission, a missing microphone and other failures to a VoiceError', async () => {
      for (const [name, code] of [['NotAllowedError', 'denied'], ['NotFoundError', 'no-mic'], ['AbortError', 'failed']] as const) {
        getUserMedia.and.callFake(() => Promise.reject({ name }));
        await expectAsync(voice.start()).toBeRejectedWith(jasmine.objectContaining({ code }));
        expect(voice.state()).toBe('idle');
      }
    });

    it('turns the microphone off if the panel was closed while the permission prompt was open', async () => {
      let resolve!: (s: FakeStream) => void;
      getUserMedia.and.callFake(() => new Promise<FakeStream>((r) => (resolve = r)));
      const starting = voice.start();
      voice.release();
      resolve(stream);
      await expectAsync(starting).toBeRejectedWith(jasmine.objectContaining({ code: 'cancelled' }));
      expect(stream.tracks[0].stopped).toBeTrue();
      expect(voice.state()).toBe('idle');
    });

    it('does not record when the browser cannot', async () => {
      win['MediaRecorder'] = undefined;
      await expectAsync(voice.start()).toBeRejectedWith(jasmine.objectContaining({ code: 'unsupported' }));
      expect(getUserMedia).not.toHaveBeenCalled();
    });
  });

  describe('transcription', () => {
    const recording = () => ({ blob: new Blob(['x'], { type: 'audio/webm;codecs=opus' }), seconds: 4.26 });

    it('uploads the audio as the body, with its type and length, and returns the text', async () => {
      const result = voice.transcribe(recording());
      const req = http.expectOne(`${BASE}/transcribe`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body instanceof Blob).toBeTrue();
      expect(req.request.headers.get('Content-Type')).toBe('audio/webm');
      expect(req.request.headers.get('X-Audio-Duration')).toBe('4.3');
      req.flush({ ok: true, message: '', data: { text: '  agrega 2 tomates ' } });
      expect(await result).toBe('agrega 2 tomates');
      expect(voice.state()).toBe('idle');
    });

    it('maps 429 (minute and daily), 503, network and other failures', async () => {
      const cases: [number, string, string][] = [
        [429, 'Too many voice requests', 'rate'],
        [429, 'Llegaste al límite diario de voz.', 'daily'],
        [503, 'x', 'unavailable'],
        [0, '', 'offline'],
        [500, 'x', 'failed'],
      ];
      for (const [status, message, code] of cases) {
        const result = voice.transcribe(recording());
        const req = http.expectOne(`${BASE}/transcribe`);
        if (status === 0) req.error(new ProgressEvent('error'));
        else req.flush({ ok: false, message }, { status, statusText: 'x', headers: { 'Retry-After': '12' } });
        await expectAsync(result).toBeRejectedWith(jasmine.objectContaining({ code }));
        expect(voice.state()).toBe('error');
      }
    });
  });

  describe('playback', () => {
    const mp3 = () => new Blob(['mp3'], { type: 'audio/mpeg' });

    it('asks the server for the audio of a reply and plays it, with only one Audio element', async () => {
      const playing = voice.speak('Hola', true, 3);
      const req = http.expectOne(`${BASE}/speak`);
      expect(req.request.body).toEqual({ text: 'Hola', pendingActions: true });
      expect(req.request.responseType).toBe('blob');
      expect(voice.speakingKey()).toBe(3);
      expect(voice.state()).toBe('speaking');
      req.flush(mp3());
      await playing;
      const audio = FakeAudio.last!;
      expect(audio.src).toBe('blob:fake');
      expect(audio.paused).toBeFalse();

      // A second reply reuses the same element
      const next = voice.speak('Otra', false, 5);
      http.expectOne(`${BASE}/speak`).flush(mp3());
      await next;
      expect(FakeAudio.last).toBe(audio);
    });

    it('frees the audio when it ends', async () => {
      const playing = voice.speak('Hola', false, 1);
      http.expectOne(`${BASE}/speak`).flush(mp3());
      await playing;
      FakeAudio.last!.onended!();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
      expect(voice.state()).toBe('idle');
      expect(voice.speakingKey()).toBeNull();
    });

    it('stopSpeaking cuts the sound and frees it, also while the audio is still being made', async () => {
      const playing = voice.speak('Hola', false, 1);
      http.expectOne(`${BASE}/speak`).flush(mp3());
      await playing;
      voice.stopSpeaking();
      expect(FakeAudio.last!.paused).toBeTrue();
      expect(URL.revokeObjectURL).toHaveBeenCalled();
      expect(voice.state()).toBe('idle');

      const late = voice.speak('Hola', false, 2);
      const req = http.expectOne(`${BASE}/speak`);
      voice.stopSpeaking();
      req.flush(mp3());
      await late;
      expect(voice.speakingKey()).toBeNull();
      expect(FakeAudio.last!.paused).toBeTrue();
    });

    it('starting to record cuts the audio in progress', async () => {
      const playing = voice.speak('Hola', false, 1);
      http.expectOne(`${BASE}/speak`).flush(mp3());
      await playing;
      await voice.start();
      expect(FakeAudio.last!.paused).toBeTrue();
      expect(voice.state()).toBe('recording');
    });

    it('reports a browser that blocks the audio as "blocked" and a failed synthesis with its code', async () => {
      FakeAudio.prototype.play = function () {
        this.paused = false;
        return Promise.reject({ name: 'NotAllowedError' });
      };
      const blocked = voice.speak('Hola', false, 1);
      http.expectOne(`${BASE}/speak`).flush(mp3());
      await expectAsync(blocked).toBeRejectedWith(jasmine.objectContaining({ code: 'blocked' }));
      FakeAudio.prototype.play = function () {
        this.paused = false;
        return this.playResult;
      };

      const failed = voice.speak('Hola', false, 2);
      http.expectOne(`${BASE}/speak`).flush(new Blob([JSON.stringify({ message: 'Llegaste al límite diario de voz.' })]), { status: 429, statusText: 'x' });
      await expectAsync(failed).toBeRejectedWith(jasmine.objectContaining({ code: 'daily' }));
      expect(voice.speakingKey()).toBeNull();
    });

    it('unlock plays a silent clip inside a tap so later audio can start by itself', () => {
      voice.unlock();
      expect(FakeAudio.last!.src).toContain('data:audio/wav');
      expect(FakeAudio.last!.paused).toBeFalse();
    });
  });

  it('VoiceError carries its code', () => {
    expect(new VoiceError('denied').code).toBe('denied');
  });
});
