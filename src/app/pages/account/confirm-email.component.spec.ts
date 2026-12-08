import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConfirmEmailComponent } from './confirm-email.component';
import { AccountService } from '../../services/account.service';

function create(token: string | null, confirmEmail: jasmine.Spy) {
  TestBed.configureTestingModule({
    imports: [ConfirmEmailComponent],
    providers: [
      provideRouter([]),
      { provide: AccountService, useValue: { confirmEmail } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => token } } } },
    ],
  });
  const fixture = TestBed.createComponent(ConfirmEmailComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ConfirmEmailComponent (SPEC 18)', () => {
  it('confirms the token of the link and shows the new email', () => {
    const confirm = jasmine.createSpy().and.returnValue(of({ ok: true, data: { email: 'new@example.com' } }));
    const html = create('tok-123456', confirm);
    expect(confirm).toHaveBeenCalledWith('tok-123456');
    expect(html.querySelector('#confirm-email-done')!.textContent).toContain('new@example.com');
  });

  it('says so when the link is expired or used', () => {
    const html = create('tok-123456', jasmine.createSpy().and.returnValue(throwError(() => ({ status: 400 }))));
    expect(html.querySelector('#confirm-email-error')!.textContent).toContain('no es válido o ya venció');
  });

  it('does not call the server without a token', () => {
    const confirm = jasmine.createSpy();
    const html = create(null, confirm);
    expect(confirm).not.toHaveBeenCalled();
    expect(html.querySelector('#confirm-email-error')!.textContent).toContain('incompleto');
  });
});
