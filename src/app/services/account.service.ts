import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface AccountProfile {
  id: string;
  firstName: string;
  lastName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  country: string;
  city: string;
  email: string;
  pendingEmail: string | null;
}

export type ProfileChanges = Partial<
  Pick<AccountProfile, 'firstName' | 'lastName' | 'phoneCountryCode' | 'phoneNumber' | 'country' | 'city'>
>;

interface Envelope<T> {
  ok: boolean;
  message: string;
  data: T;
}
type WithToken = AccountProfile & { token?: string | null };

/** Own account: personal data, password, email and deletion (SPEC 18) */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private api = environment.apiUrl;

  getProfile(): Observable<Envelope<AccountProfile>> {
    return this.http.get<Envelope<AccountProfile>>(`${this.api}/user/profile`);
  }

  /** The response carries a new access token: the name in the header updates right away */
  updateProfile(changes: ProfileChanges): Observable<Envelope<WithToken>> {
    return this.http
      .patch<Envelope<WithToken>>(`${this.api}/user/me`, changes)
      .pipe(tap((res) => this.adoptToken(res.data?.token)));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ ok: boolean; message: string }> {
    // This device's refresh token keeps its session; every other one is closed
    const refreshToken = this.auth.getRefreshToken() ?? undefined;
    return this.http.post<{ ok: boolean; message: string }>(`${this.api}/auth/password/change`, {
      currentPassword,
      newPassword,
      refreshToken,
    });
  }

  requestEmailChange(newEmail: string, password: string): Observable<Envelope<{ pendingEmail: string }>> {
    return this.http.post<Envelope<{ pendingEmail: string }>>(`${this.api}/user/me/email`, { newEmail, password });
  }

  confirmEmail(token: string): Observable<Envelope<WithToken>> {
    return this.http
      .post<Envelope<WithToken>>(`${this.api}/user/me/email/confirm`, { token })
      .pipe(tap((res) => this.adoptToken(res.data?.token)));
  }

  /** On success the session is over: the server already revoked it */
  deleteAccount(password: string): Observable<{ ok: boolean; message: string }> {
    return this.http
      .request<{ ok: boolean; message: string }>('delete', `${this.api}/user/me`, { body: { password } })
      .pipe(tap(() => this.auth.logout()));
  }

  private adoptToken(token?: string | null): void {
    if (token) this.auth.setToken(token);
  }
}

/** What to tell the person for each way the account endpoints can fail */
export function accountErrorMessage(status: number, serverMessage?: string): string {
  switch (status) {
    case 403:
      return 'La contraseña actual no es correcta.';
    case 429:
      return 'Demasiados intentos con contraseña incorrecta. Espera unos minutos e inténtalo de nuevo.';
    case 409:
      return 'Ese correo ya está en uso.';
    case 401:
      return 'Tu sesión venció. Vuelve a entrar.';
    case 0:
      return 'No hay conexión con el servidor.';
    default:
      return serverMessage && status === 400 ? serverMessage : 'No pudimos completar la acción. Inténtalo de nuevo.';
  }
}
