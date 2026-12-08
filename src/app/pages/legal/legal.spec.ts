import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { LegalPageComponent } from './legal-page.component';
import { HelpComponent } from './help.component';
import { AcceptTermsComponent } from './accept-terms.component';
import { AuthService } from '../../services/auth.service';

function setup(extra: unknown[] = []) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ...(extra as never[])],
  });
}

describe('legal pages', () => {
  it('renders the privacy document when the route says so', () => {
    setup([{ provide: ActivatedRoute, useValue: { snapshot: { data: { doc: 'privacy' } } } }]);
    const f = TestBed.createComponent(LegalPageComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('h1').textContent).toContain('Política de privacidad');
  });

  it('renders the terms by default', () => {
    setup([{ provide: ActivatedRoute, useValue: { snapshot: { data: {} } } }]);
    const f = TestBed.createComponent(LegalPageComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('h1').textContent).toContain('Términos');
  });

  it('help: refuses an incomplete form without calling the API', () => {
    setup();
    const f = TestBed.createComponent(HelpComponent);
    f.detectChanges();
    f.componentInstance.submit();
    expect(f.componentInstance.error()).toBeTruthy();
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it('help: posts the contact message and shows confirmation', () => {
    setup();
    const f = TestBed.createComponent(HelpComponent);
    const c = f.componentInstance;
    Object.assign(c, { name: 'Ana', from: 'a@b.com', subject: 'Hola', message: 'Un mensaje largo' });
    c.submit();
    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/contact'));
    expect(req.request.body.email).toBe('a@b.com');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(c.sent()).toBeTrue();
  });

  it('help: explains a rate limit', () => {
    setup();
    const f = TestBed.createComponent(HelpComponent);
    const c = f.componentInstance;
    Object.assign(c, { name: 'Ana', from: 'a@b.com', subject: 'Hola', message: 'Un mensaje largo' });
    c.submit();
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/contact'))
      .flush({}, { status: 429, statusText: 'Too Many' });
    expect(c.error()).toContain('demasiados');
  });

  it('accept-terms: calls the API and goes back to returnUrl', () => {
    setup([{ provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => '/orders' } } } }]);
    const auth = TestBed.inject(AuthService);
    const spy = spyOn(auth, 'acceptTerms').and.returnValue({ subscribe: (o: { next: () => void }) => o.next() } as never);
    const nav = spyOn(TestBed.inject(Router), 'navigateByUrl');
    const f = TestBed.createComponent(AcceptTermsComponent);
    f.componentInstance.accept();
    expect(spy).toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith('/orders');
  });
});
