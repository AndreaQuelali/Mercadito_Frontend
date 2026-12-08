import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { UiImageUploadComponent } from './ui-image-upload.component';
import { UploadEvent, UploadService } from '../../services/upload.service';

@Component({
  standalone: true,
  imports: [UiImageUploadComponent],
  template: `<ui-image-upload inputId="img" label="Foto" [value]="url" (valueChange)="url = $event" (busyChange)="busy = $event" />`,
})
class HostComponent {
  url = '';
  busy = false;
}

const file = (type = 'image/jpeg', size = 1000) => {
  const f = new File([new Uint8Array(Math.min(size, 10))], 'foto', { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('UiImageUploadComponent (SPEC 14)', () => {
  let upload: jasmine.Spy;

  function create(result: () => any) {
    upload = jasmine.createSpy('upload').and.callFake(result);
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [{ provide: UploadService, useValue: { upload } }] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const comp = fixture.debugElement.children[0].componentInstance as UiImageUploadComponent;
    return { fixture, el, host: fixture.componentInstance, comp };
  }

  it('accepts only JPG, PNG and WebP and lets a phone use the gallery or camera', () => {
    const { el } = create(() => of());
    const input = el.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe('image/jpeg,image/png,image/webp');
    expect(input.getAttribute('aria-labelledby')).toBe('img-label');
    expect(el.querySelector('label[for="img"]')!.textContent).toContain('Elegir imagen');
  });

  it('shows the current image as preview', () => {
    const { fixture, el, host } = create(() => of());
    host.url = 'http://x/a.webp';
    fixture.detectChanges();
    expect(el.querySelector('img')!.getAttribute('src')).toBe('http://x/a.webp');
    expect(el.textContent).toContain('Cambiar imagen');
  });

  it('shows a local preview and a progress bar while uploading, then emits the final URL', () => {
    const events = new Subject<UploadEvent>();
    const { fixture, el, host, comp } = create(() => events);

    comp.start(file());
    fixture.detectChanges();
    expect(host.busy).toBeTrue();
    expect(el.querySelector('img')!.getAttribute('src')).toMatch(/^blob:/);

    events.next({ kind: 'progress', percent: 40 });
    fixture.detectChanges();
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('40');
    expect((el.querySelector('input[type="file"]') as HTMLInputElement).disabled).toBeTrue();

    events.next({ kind: 'done', image: { id: '1', url: 'http://x/final.webp', thumbUrl: 'http://x/final_thumb.webp' } });
    fixture.detectChanges();
    expect(host.url).toBe('http://x/final.webp');
    expect(host.busy).toBeFalse();
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelector('img')!.getAttribute('src')).toBe('http://x/final.webp');
  });

  it('refuses a wrong type or a file over 5 MB without calling the server', () => {
    const { fixture, el, comp, host } = create(() => of());

    comp.start(file('image/gif'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('JPG, PNG o WebP');

    comp.start(file('image/png', 6 * 1024 * 1024));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('5 MB');

    expect(upload).not.toHaveBeenCalled();
    expect(host.url).toBe('');
  });

  it('shows a readable message when the server refuses the image and keeps the previous one', () => {
    const { fixture, el, host, comp } = create(() => throwError(() => ({ status: 400 })));
    host.url = 'http://x/old.webp';
    fixture.detectChanges();

    comp.start(file());
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')!.textContent).toContain('no es una imagen válida');
    expect(host.url).toBe('http://x/old.webp');
    expect(host.busy).toBeFalse();
  });

  it('removes the image', () => {
    const { fixture, el, host } = create(() => of());
    host.url = 'http://x/a.webp';
    fixture.detectChanges();

    const remove = Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Quitar'))!;
    remove.click();
    fixture.detectChanges();

    expect(host.url).toBe('');
  });

  it('uploads a file dropped on the zone', () => {
    const { fixture, comp, el } = create(() => of({ kind: 'done', image: { id: '1', url: 'http://x/d.webp', thumbUrl: 't' } } as UploadEvent));
    const zone = el.querySelector('[class*="border-dashed"]') as HTMLElement;
    const dt = new DataTransfer();
    dt.items.add(file());
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    zone.dispatchEvent(drop);
    fixture.detectChanges();

    expect(upload).toHaveBeenCalledTimes(1);
    expect(comp.uploading()).toBeFalse();
  });
});
