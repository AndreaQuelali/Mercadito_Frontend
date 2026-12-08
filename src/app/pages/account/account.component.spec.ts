import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountComponent } from './account.component';
import { AccountProfile, AccountService } from '../../services/account.service';
import { ToastService } from '../../services/toast.service';

const profile: AccountProfile = {
  id: 'u1', firstName: 'Ana', lastName: 'Perez', phoneCountryCode: '+591', phoneNumber: '71234567',
  country: 'Bolivia', city: 'Sucre', email: 'ana@example.com', pendingEmail: null,
};

describe('AccountComponent (SPEC 18)', () => {
  let fixture: ComponentFixture<AccountComponent>;
  let svc: Record<string, jasmine.Spy>;
  const html = () => fixture.nativeElement as HTMLElement;
  const input = async (id: string, value: string) => {
    const el = html().querySelector<HTMLInputElement>('#' + id)!;
    el.value = value;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable(); // ngModel writes the value in a microtask
    fixture.detectChanges();
  };
  const click = async (id: string) => {
    html().querySelector<HTMLElement>('#' + id)!.click();
    fixture.detectChanges();
    await fixture.whenStable(); // new ngModel controls initialise in a microtask
    fixture.detectChanges();
  };
  const submit = (formChildId: string) => {
    html().querySelector<HTMLElement>('#' + formChildId)!.closest('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  async function create() {
    svc = {
      getProfile: jasmine.createSpy('getProfile').and.returnValue(of({ ok: true, data: profile })),
      updateProfile: jasmine.createSpy('updateProfile').and.callFake((c) => of({ ok: true, data: { ...profile, ...c } })),
      changePassword: jasmine.createSpy('changePassword').and.returnValue(of({ ok: true })),
      requestEmailChange: jasmine.createSpy('requestEmailChange').and.returnValue(of({ ok: true, data: { pendingEmail: 'new@example.com' } })),
      deleteAccount: jasmine.createSpy('deleteAccount').and.returnValue(of({ ok: true })),
    };
    TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: svc },
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(AccountComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows the personal data of the person', async () => {
    await create();
    expect(html().querySelector<HTMLInputElement>('#acc-first')!.value).toBe('Ana');
    expect(html().querySelector<HTMLInputElement>('#acc-city')!.value).toBe('Sucre');
    expect(html().querySelector('#acc-current-email')!.textContent).toContain('ana@example.com');
  });

  it('does not save an invalid profile', async () => {
    await create();
    await input('acc-first', '  ');
    submit('acc-save-profile');
    expect(svc['updateProfile']).not.toHaveBeenCalled();
    expect(html().textContent).toContain('Ingresa tu nombre');
  });

  it('saves only trimmed values and confirms', async () => {
    await create();
    await input('acc-city', ' Cochabamba ');
    submit('acc-save-profile');
    expect(svc['updateProfile']).toHaveBeenCalledWith(jasmine.objectContaining({ city: 'Cochabamba', firstName: 'Ana' }));
    expect(html().querySelector('#acc-profile-msg')!.textContent).toContain('Datos guardados');
  });

  it('explains a wrong current password without calling the server for a weak new one', async () => {
    await create();
    await input('acc-pwd-current', 'Old#1234');
    await input('acc-pwd-new', 'weak');
    await input('acc-pwd-confirm', 'weak');
    submit('acc-save-pwd');
    expect(svc['changePassword']).not.toHaveBeenCalled();

    svc['changePassword'].and.returnValue(throwError(() => ({ status: 403, error: {} })));
    await input('acc-pwd-new', 'New#12345');
    await input('acc-pwd-confirm', 'New#12345');
    submit('acc-save-pwd');
    expect(html().querySelector('#acc-pwd-error')!.textContent).toContain('contraseña actual no es correcta');
  });

  it('asks for the email change and tells to open the link', async () => {
    await create();
    await input('acc-email-new', 'new@example.com');
    await input('acc-email-pass', 'Secreto#123');
    submit('acc-save-email');
    expect(svc['requestEmailChange']).toHaveBeenCalledWith('new@example.com', 'Secreto#123');
    expect(html().querySelector('#acc-pending-email')!.textContent).toContain('new@example.com');
  });

  it('only enables the deletion with the password and the typed word', async () => {
    await create();
    await click('acc-del-start');
    const submitBtn = () => html().querySelector<HTMLButtonElement>('#acc-del-submit')!;
    expect(submitBtn().disabled).toBeTrue();
    await input('acc-del-pass', 'Secreto#123');
    await input('acc-del-confirm', 'eliminar');
    expect(submitBtn().disabled).toBeTrue();
    await input('acc-del-confirm', 'ELIMINAR');
    expect(submitBtn().disabled).toBeFalse();
    submit('acc-del-submit');
    expect(svc['deleteAccount']).toHaveBeenCalledWith('Secreto#123');
  });

  it('lists what a seller still has to close', async () => {
    await create();
    svc['deleteAccount'].and.returnValue(
      throwError(() => ({ status: 400, error: { message: 'Close your store first', data: { missing: ['2 pending order(s): deliver or cancel them'] } } }))
    );
    await click('acc-del-start');
    await input('acc-del-pass', 'Secreto#123');
    await input('acc-del-confirm', 'ELIMINAR');
    submit('acc-del-submit');
    expect(html().querySelector('#acc-del-missing')!.textContent).toContain('2 pending order(s)');
  });
});
