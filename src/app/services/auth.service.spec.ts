import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

/** Builds a JWT-shaped token the way the backend does: base64url of the UTF-8 JSON */
function tokenFor(claims: object): string {
  const b64url = (o: object) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${b64url({ alg: 'HS256' })}.${b64url(claims)}.sig`;
}

describe('AuthService token claims', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [provideRouter([])] });
  });
  afterEach(() => localStorage.clear());

  it('reads names with accents without garbling them', () => {
    const auth = TestBed.inject(AuthService);
    auth.setToken(tokenFor({ sub: 'u1', email: 'a@b.com', name: 'Lucía Pérez Ñandú', role: 'user', sellerId: null }));
    expect(auth.currentUser()?.name).toBe('Lucía Pérez Ñandú');
  });

  it("flags a token whose terms were not accepted, and trusts old tokens", () => {
    const auth = TestBed.inject(AuthService);
    auth.setToken(tokenFor({ sub: "u1", email: "a@b.com", name: "A", role: "user", sellerId: null, terms: false }));
    expect(auth.currentUser()?.termsAccepted).toBeFalse();
    auth.setToken(tokenFor({ sub: "u1", email: "a@b.com", name: "A", role: "user", sellerId: null }));
    expect(auth.currentUser()?.termsAccepted).toBeTrue();
  });
});
