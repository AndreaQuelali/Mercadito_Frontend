import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HttpEventType } from '@angular/common/http';
import { UPLOAD_MAX_BYTES, UploadEvent, UploadService, uploadErrorMessage, validateImageFile } from './upload.service';
import { environment } from '../../environments/environment';

describe('validateImageFile (SPEC 14)', () => {
  it('accepts JPG, PNG and WebP up to 5 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateImageFile({ type, size: 1000 })).toBeNull();
    }
    expect(validateImageFile({ type: 'image/png', size: UPLOAD_MAX_BYTES })).toBeNull();
  });

  it('refuses other types, empty files and files over 5 MB', () => {
    expect(validateImageFile({ type: 'image/gif', size: 1000 })).toContain('JPG, PNG o WebP');
    expect(validateImageFile({ type: 'application/pdf', size: 1000 })).toContain('JPG, PNG o WebP');
    expect(validateImageFile({ type: '', size: 1000 })).toContain('JPG, PNG o WebP');
    expect(validateImageFile({ type: 'image/png', size: 0 })).toContain('vacío');
    expect(validateImageFile({ type: 'image/png', size: UPLOAD_MAX_BYTES + 1 })).toContain('5 MB');
  });
});

describe('uploadErrorMessage', () => {
  it('explains each failure the server can answer', () => {
    expect(uploadErrorMessage(400)).toContain('no es una imagen válida');
    expect(uploadErrorMessage(413)).toContain('5 MB');
    expect(uploadErrorMessage(429)).toContain('Espera un momento');
    expect(uploadErrorMessage(401)).toContain('sesión');
    expect(uploadErrorMessage(500)).toContain('No se pudo subir');
    expect(uploadErrorMessage(undefined)).toContain('No se pudo subir');
  });
});

describe('UploadService', () => {
  let service: UploadService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(UploadService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends the file as multipart "file" and reports progress, then the URLs', () => {
    const events: UploadEvent[] = [];
    const file = new File([new Uint8Array(10)], 'foto.jpg', { type: 'image/jpeg' });
    service.upload(file).subscribe((e) => events.push(e));

    const req = http.expectOne(`${environment.apiUrl}/upload/image`);
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('file')).toBeTruthy();

    req.event({ type: HttpEventType.UploadProgress, loaded: 50, total: 100 });
    req.flush({ data: { id: 'a', url: 'http://x/a.webp', thumbUrl: 'http://x/a_thumb.webp' } });

    expect(events[0]).toEqual({ kind: 'progress', percent: 50 });
    expect(events[events.length - 1]).toEqual({
      kind: 'done',
      image: { id: 'a', url: 'http://x/a.webp', thumbUrl: 'http://x/a_thumb.webp' },
    });
  });

  it('never shows 100% before the server answered', () => {
    const events: UploadEvent[] = [];
    service.upload(new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })).subscribe((e) => events.push(e));
    const req = http.expectOne(`${environment.apiUrl}/upload/image`);
    req.event({ type: HttpEventType.UploadProgress, loaded: 100, total: 100 });
    expect(events).toEqual([{ kind: 'progress', percent: 99 }]);
    req.flush({ data: { id: 'a', url: 'u', thumbUrl: 't' } });
  });

  it('passes the server error to the caller', () => {
    let status: number | undefined;
    service.upload(new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })).subscribe({ error: (e) => (status = e.status) });
    http.expectOne(`${environment.apiUrl}/upload/image`).flush({ message: 'x' }, { status: 413, statusText: 'Payload Too Large' });
    expect(status).toBe(413);
  });
});
