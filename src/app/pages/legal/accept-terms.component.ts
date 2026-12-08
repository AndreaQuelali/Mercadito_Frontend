import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  standalone: true,
  selector: 'app-accept-terms',
  imports: [RouterLink, NgIf],
  template: `
    <main class="acc">
      <h1>Actualizamos nuestros términos</h1>
      <p>
        Para seguir usando Mercadito, revisa y acepta los
        <a routerLink="/terminos" target="_blank">términos y condiciones</a> y la
        <a routerLink="/privacidad" target="_blank">política de privacidad</a>.
      </p>
      <p *ngIf="error()" class="acc__err" role="alert">{{ error() }}</p>
      <button type="button" (click)="accept()" [disabled]="loading()">Acepto los términos</button>
    </main>
  `,
  styles: [`
    .acc { max-width: 36rem; margin: 4rem auto; padding: 0 1rem; line-height: 1.6; }
    h1 { font-size: 1.75rem; font-weight: 700; margin-bottom: .75rem; }
    a { text-decoration: underline; }
    button { margin-top: 1.25rem; padding: .65rem 1.3rem; border-radius: .5rem; font-weight: 600; background: #1f6f43; color: #fff; }
    .acc__err { color: #b3261e; }
  `],
})
export class AcceptTermsComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  loading = signal(false);
  error = signal<string | null>(null);

  accept(): void {
    this.loading.set(true);
    this.auth.acceptTerms().subscribe({
      next: () => {
        const back = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(back && back.startsWith('/') && !back.startsWith('//') ? back : '/');
      },
      error: () => {
        this.loading.set(false);
        this.error.set('No pudimos registrar tu aceptación. Inténtalo de nuevo.');
      },
    });
  }
}
