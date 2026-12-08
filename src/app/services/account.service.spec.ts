import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AccountService, accountErrorMessage } from './account.service';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

const API = environment.apiUrl;

describe('AccountService (SPEC 18)', () => {
  let service: AccountService;
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [provideRouter([])] });
    service = TestBed.inject(AccountService);
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('adopts the new access token that comes with the profile update', () => {
    const setToken = spyOn(auth, 'setToken');
    service.updateProfile({ firstName: 'Ana' }).subscribe();
    const req = http.expectOne(`${API}/user/me`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ firstName: 'Ana' });
    req.flush({ ok: true, data: { id: 'u1', token: 'new-access' } });
    expect(setToken).toHaveBeenCalledWith('new-access');
  });

  it('sends this device refresh token with the password change so its session stays open', () => {
    localStorage.setItem('mercadito_refresh_token', 'refresh-1');
    service.changePassword('Old#1234', 'New#12345').subscribe();
    const req = http.expectOne(`${API}/auth/password/change`);
    expect(req.request.body).toEqual({ currentPassword: 'Old#1234', newPassword: 'New#12345', refreshToken: 'refresh-1' });
    req.flush({ ok: true, message: 'Password updated' });
  });

  it('asks for the email change and confirms it with the link token', () => {
    service.requestEmailChange('new@example.com', 'Secreto#123').subscribe();
    const ask = http.expectOne(`${API}/user/me/email`);
    expect(ask.request.body).toEqual({ newEmail: 'new@example.com', password: 'Secreto#123' });
    ask.flush({ ok: true, data: { pendingEmail: 'new@example.com' } });

    const setToken = spyOn(auth, 'setToken');
    service.confirmEmail('tok').subscribe();
    const confirm = http.expectOne(`${API}/user/me/email/confirm`);
    expect(confirm.request.body).toEqual({ token: 'tok' });
    confirm.flush({ ok: true, data: { email: 'new@example.com', token: 'fresh' } });
    expect(setToken).toHaveBeenCalledWith('fresh');
  });

  it('deleting the account sends the password in the DELETE body and ends the local session', () => {
    const logout = spyOn(auth, 'logout');
    service.deleteAccount('Secreto#123').subscribe();
    const req = http.expectOne(`${API}/user/me`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ password: 'Secreto#123' });
    req.flush({ ok: true, message: 'Account deleted' });
    expect(logout).toHaveBeenCalled();
  });

  it('keeps the session when the deletion is refused', () => {
    const logout = spyOn(auth, 'logout');
    service.deleteAccount('mala').subscribe({ error: () => undefined });
    http.expectOne(`${API}/user/me`).flush({ ok: false }, { status: 403, statusText: 'Forbidden' });
    expect(logout).not.toHaveBeenCalled();
  });

  it('explains each failure', () => {
    expect(accountErrorMessage(403)).toContain('contraseña actual no es correcta');
    expect(accountErrorMessage(429)).toContain('Demasiados intentos');
    expect(accountErrorMessage(409)).toContain('ya está en uso');
    expect(accountErrorMessage(400, 'Close your store first')).toBe('Close your store first');
    expect(accountErrorMessage(500)).toContain('No pudimos');
  });
});
