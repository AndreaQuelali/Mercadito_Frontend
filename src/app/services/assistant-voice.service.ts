import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

/**
 * Voice channel of the assistant (SPEC 24): records with MediaRecorder, sends the audio to the server to be
 * transcribed, and plays the audio the server synthesizes. The voice is only another way in and out of the same chat:
 * nothing here confirms an action and nothing is kept (the recording lives in memory until it is uploaded).
 */

export type VoiceState = 'idle' | 'recording' | 'transcribing' | 'speaking' | 'error';

export type VoiceErrorCode =
  | 'unsupported'
  | 'denied'
  | 'no-mic'
  | 'cancelled'
  | 'blocked'
  | 'rate'
  | 'daily'
  | 'offline'
  | 'unavailable'
  | 'failed';

export class VoiceError extends Error {
  constructor(public readonly code: VoiceErrorCode, message: string = code, public readonly retryAfter?: number) {
    super(message);
    this.name = 'VoiceError';
  }
}

export interface Recording {
  blob: Blob;
  /** Seconds the browser measured; the server checks it against its own limit */
  seconds: number;
}

export const MAX_RECORDING_SECONDS = 30;

/** Formats the browsers can record, best first (Chrome and Firefox: webm/ogg, Safari: mp4) */
export const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

/** The server only accepts these */
const ALLOWED_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav'];

/** 44 bytes of an empty WAV: played inside a tap so the browser lets later audio start by itself (iOS) */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

interface ApiResponse<T> {
  ok: boolean;
  message: string;
  data: T;
}

export const baseAudioType = (type: string): string => (type || '').split(';')[0].trim().toLowerCase();

@Injectable({ providedIn: 'root' })
export class AssistantVoiceService {
  private http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/assistant/voice`;

  readonly state = signal<VoiceState>('idle');
  /** Whole seconds recorded so far */
  readonly elapsed = signal(0);
  /** Key of the reply that is playing (or about to), so its button can say "Detener" */
  readonly speakingKey = signal<number | null>(null);

  private stream?: MediaStream;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private startedAt = 0;
  private recordingType = '';
  private discard = false;
  private onLimit?: (recording: Recording) => void;
  private settleRecording?: (recording: Recording | null) => void;
  /** Bumped by release(): a getUserMedia that finishes after it must not start recording */
  private generation = 0;

  private audio?: HTMLAudioElement;
  private objectUrl?: string;
  private speakToken = 0;

  /** MediaRecorder and getUserMedia exist and the page is HTTPS (or localhost) */
  supported(): boolean {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext === true &&
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof (window as unknown as { MediaRecorder?: unknown }).MediaRecorder !== 'undefined'
    );
  }

  // ---------- Recording ----------

  /**
   * Asks for the microphone (the permission prompt appears here, the first time) and starts recording.
   * `onLimit` receives the recording when it is cut at 30 seconds.
   */
  async start(onLimit?: (recording: Recording) => void): Promise<void> {
    if (this.state() === 'recording') return;
    if (!this.supported()) throw new VoiceError('unsupported');
    this.stopSpeaking();
    const generation = this.generation;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') throw new VoiceError('denied');
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') throw new VoiceError('no-mic');
      throw new VoiceError('failed');
    }
    // The panel closed while the permission prompt was open: the microphone must not stay on
    if (generation !== this.generation) {
      stream.getTracks().forEach((t) => t.stop());
      throw new VoiceError('cancelled');
    }

    try {
      const MediaRecorderCtor = (window as unknown as { MediaRecorder: typeof MediaRecorder }).MediaRecorder;
      const type = RECORDING_TYPES.find((t) => MediaRecorderCtor.isTypeSupported?.(t)) ?? '';
      const recorder = new MediaRecorderCtor(stream, type ? { mimeType: type } : undefined);
      this.stream = stream;
      this.recorder = recorder;
      this.recordingType = type;
      this.chunks = [];
      this.discard = false;
      this.onLimit = onLimit;
      recorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      recorder.onstop = () => this.onRecorderStopped();
      recorder.onerror = () => this.abort();
      recorder.start();
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      this.stream = undefined;
      this.recorder = undefined;
      throw new VoiceError('failed');
    }

    this.startedAt = Date.now();
    this.elapsed.set(0);
    this.state.set('recording');
    this.timer = setInterval(() => {
      const seconds = (Date.now() - this.startedAt) / 1000;
      this.elapsed.set(Math.floor(seconds));
      if (seconds >= MAX_RECORDING_SECONDS) {
        // Stopping releases the microphone and forgets the callback, so keep it first
        const handOver = this.onLimit;
        void this.stop().then((r) => r && handOver?.(r));
      }
    }, 250);
  }

  /** Ends the recording and returns it; null if nothing was recording or it came out empty */
  stop(): Promise<Recording | null> {
    const recorder = this.recorder;
    if (!recorder || this.state() !== 'recording') return Promise.resolve(null);
    return new Promise((resolve) => {
      this.settleRecording = resolve;
      this.clearTimer();
      try {
        if (recorder.state !== 'inactive') recorder.stop();
        else this.onRecorderStopped();
      } catch {
        this.onRecorderStopped();
      }
    });
  }

  /** Throws the recording away */
  cancel(): void {
    if (!this.recorder) return;
    this.discard = true;
    this.clearTimer();
    try {
      if (this.recorder.state !== 'inactive') this.recorder.stop();
      else this.onRecorderStopped();
    } catch {
      this.onRecorderStopped();
    }
  }

  private onRecorderStopped(): void {
    const seconds = Math.min((Date.now() - this.startedAt) / 1000, MAX_RECORDING_SECONDS);
    const type = this.recorder?.mimeType || this.recordingType || 'audio/webm';
    const blob = new Blob(this.chunks, { type });
    const discarded = this.discard;
    this.releaseMicrophone();
    this.state.set(discarded ? 'idle' : 'transcribing');
    const settle = this.settleRecording;
    this.settleRecording = undefined;
    if (discarded || blob.size === 0) {
      this.state.set('idle');
      settle?.(null);
    } else {
      settle?.({ blob, seconds });
    }
  }

  private abort(): void {
    this.discard = true;
    this.clearTimer();
    this.onRecorderStopped();
  }

  /** Always turns the microphone off: the browser's recording indicator must go out */
  private releaseMicrophone(): void {
    this.clearTimer();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.recorder = undefined;
    this.chunks = [];
    this.onLimit = undefined;
    this.elapsed.set(0);
  }

  private clearTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  // ---------- Transcription ----------

  /** Uploads the recording and returns what was said ('' when nothing intelligible) */
  async transcribe(recording: Recording): Promise<string> {
    this.state.set('transcribing');
    const contentType = ALLOWED_TYPES.includes(baseAudioType(recording.blob.type)) ? baseAudioType(recording.blob.type) : 'audio/webm';
    try {
      const res = await firstValueFrom(
        this.http.post<ApiResponse<{ text: string }>>(`${this.base}/transcribe`, recording.blob, {
          headers: { 'Content-Type': contentType, 'X-Audio-Duration': recording.seconds.toFixed(1) },
        })
      );
      this.state.set('idle');
      return (res.data?.text ?? '').trim();
    } catch (error) {
      this.state.set('error');
      throw await this.toVoiceError(error);
    }
  }

  // ---------- Playback ----------

  /** Call inside a tap: lets the browser start the audio of a reply that arrives later (iOS blocks it otherwise) */
  unlock(): void {
    try {
      const audio = this.player();
      if (!audio.paused || this.state() === 'speaking') return;
      audio.src = SILENCE;
      void audio.play().catch(() => undefined);
    } catch {
      /* the Escuchar button still works */
    }
  }

  /** Synthesizes and plays a reply. `key` identifies it so its button can turn into "Detener" */
  async speak(text: string, hasPendingActions: boolean, key: number): Promise<void> {
    this.stopSpeaking();
    const token = ++this.speakToken;
    this.speakingKey.set(key);
    this.state.set('speaking');
    let blob: Blob;
    try {
      blob = await firstValueFrom(
        this.http.post(`${this.base}/speak`, { text, pendingActions: hasPendingActions }, { responseType: 'blob' })
      );
    } catch (error) {
      if (token === this.speakToken) this.endSpeaking(true);
      throw await this.toVoiceError(error);
    }
    if (token !== this.speakToken) return; // stopped (or replaced) while the audio was being made

    const audio = this.player();
    this.objectUrl = URL.createObjectURL(blob);
    audio.src = this.objectUrl;
    audio.onended = () => token === this.speakToken && this.endSpeaking(false);
    audio.onerror = () => token === this.speakToken && this.endSpeaking(true);
    try {
      await audio.play();
    } catch (error) {
      if (token === this.speakToken) this.endSpeaking(true);
      if ((error as { name?: string })?.name === 'NotAllowedError') throw new VoiceError('blocked');
      throw new VoiceError('failed');
    }
  }

  /** Stops whatever is playing (or being made) and frees its audio */
  stopSpeaking(): void {
    this.speakToken++;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      try {
        this.audio.pause();
      } catch {
        /* ignore */
      }
    }
    this.freeObjectUrl();
    this.speakingKey.set(null);
    if (this.state() === 'speaking') this.state.set('idle');
  }

  private endSpeaking(failed: boolean): void {
    this.freeObjectUrl();
    this.speakingKey.set(null);
    if (this.state() === 'speaking') this.state.set(failed ? 'error' : 'idle');
  }

  private freeObjectUrl(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = undefined;
  }

  /** One Audio element for the whole session: only one thing can play */
  private player(): HTMLAudioElement {
    return (this.audio ??= new Audio());
  }

  /** Turns the microphone off and silences the audio: closing the panel, logging out, a new conversation */
  release(): void {
    this.generation++;
    this.cancel();
    this.releaseMicrophone();
    this.stopSpeaking();
    this.state.set('idle');
  }

  /** Back to idle after an error was shown */
  clearError(): void {
    if (this.state() === 'error') this.state.set('idle');
  }

  // ---------- Errors ----------

  private async toVoiceError(error: unknown): Promise<VoiceError> {
    if (error instanceof VoiceError) return error;
    const err = error as HttpErrorResponse;
    if (err?.status === 0) return new VoiceError('offline');
    const message = await this.messageOf(err);
    if (err?.status === 429) {
      const retryAfter = Number(err.headers?.get('Retry-After')) || undefined;
      return new VoiceError(/l[ií]mite diario/i.test(message) ? 'daily' : 'rate', message, retryAfter);
    }
    if (err?.status === 503) return new VoiceError('unavailable', message);
    return new VoiceError('failed', message);
  }

  /** An error of a blob request carries its body as a Blob */
  private async messageOf(err: HttpErrorResponse): Promise<string> {
    try {
      const body = err?.error;
      if (typeof Blob !== 'undefined' && body instanceof Blob) return String(JSON.parse(await body.text())?.message ?? '');
      return typeof body?.message === 'string' ? body.message : '';
    } catch {
      return '';
    }
  }
}
