import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AuthLayoutComponent } from '../../components/ui/auth-layout.component';
import { UiFieldComponent } from '../../components/ui/ui-field.component';
import { UiButtonComponent } from '../../components/ui/ui-button.component';
import { UiAlertComponent } from '../../components/ui/ui-alert.component';
import {
  LoginFieldErrors,
  hasFieldErrors,
  validateEmail,
  validateLoginForm,
  validateLoginPassword,
} from './auth-validation';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    AuthLayoutComponent,
    UiFieldComponent,
    UiButtonComponent,
    UiAlertComponent,
  ],
  template: `
    <auth-layout
      photo="verduras"
      quote="El mercado local, en la palma de tu mano."
      subtitle="Conectamos productores y compradores de tu comunidad."
    >
      <h1 class="text-4xl font-display font-bold text-text-main mb-2 leading-tight">Bienvenido de vuelta</h1>
      <p class="text-text-muted text-lg mb-8">Ingresa a tu cuenta para continuar</p>

      <form (ngSubmit)="onSubmit()" class="space-y-5" novalidate>
        <ui-field
          label="Correo electrónico"
          name="email"
          type="email"
          autocomplete="email"
          placeholder="tu@correo.com"
          [(ngModel)]="email"
          (valueChange)="onValueChange('email', $event)"
          [error]="fieldErrors().email"
          (blurred)="onBlur('email')"
        ></ui-field>

        <div>
          <ui-field
            label="Contraseña"
            name="password"
            type="password"
            autocomplete="current-password"
            placeholder="••••••••"
            [(ngModel)]="password"
            (valueChange)="onValueChange('password', $event)"
            [error]="fieldErrors().password"
            (blurred)="onBlur('password')"
          ></ui-field>
          <div class="mt-2 text-right">
            <a
              routerLink="/auth/forgot-password"
              class="text-sm text-link font-semibold underline underline-offset-4 hover:text-link-hover"
            >
              ¿Olvidaste tu contraseña?
            </a>
          </div>
        </div>

        <ui-alert *ngIf="errorMsg()" tone="error">{{ errorMsg() }}</ui-alert>

        <ui-button
          type="submit"
          variant="primary"
          [fullWidth]="true"
          [loading]="loading()"
          [disabled]="!formValid()"
        >
          {{ loading() ? 'Iniciando…' : 'Iniciar sesión' }}
        </ui-button>
      </form>

      <p class="mt-6 text-center text-sm text-text-muted">
        ¿No tienes cuenta?
        <a routerLink="/auth/register" class="text-link font-semibold underline underline-offset-4 hover:text-link-hover">Regístrate gratis</a>
      </p>
    </auth-layout>
  `,
})
export class LoginComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  email = '';
  password = '';
  loading = signal(false);
  errorMsg = signal<string | null>(null);
  fieldErrors = signal<LoginFieldErrors>({ email: '', password: '' });
  formValid = signal(false);
  private returnUrl = '/home';

  ngOnInit(): void {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && raw !== '/') {
      this.returnUrl = raw;
    }
    this.refreshFormValid();
  }

  refreshFormValid(): void {
    this.formValid.set(!hasFieldErrors(validateLoginForm(this.email, this.password)));
  }

  onValueChange(field: 'email' | 'password', value: string): void {
    if (field === 'email') this.email = value;
    else this.password = value;
    this.refreshFormValid();
  }

  onBlur(field: 'email' | 'password'): void {
    const next = { ...this.fieldErrors() };
    if (field === 'email') next.email = validateEmail(this.email) ?? '';
    if (field === 'password') next.password = validateLoginPassword(this.password) ?? '';
    this.fieldErrors.set(next);
    this.refreshFormValid();
  }

  onSubmit() {
    const errors = validateLoginForm(this.email, this.password);
    this.fieldErrors.set(errors);
    this.refreshFormValid();
    if (hasFieldErrors(errors)) return;

    this.loading.set(true);
    this.errorMsg.set(null);
    this.auth.login(this.email.trim(), this.password).subscribe({
      next: () => this.router.navigateByUrl(this.returnUrl),
      error: (err) => {
        this.errorMsg.set(
          err?.status === 403
            ? 'Tu cuenta está suspendida. Escríbenos desde la página de ayuda si crees que es un error.'
            : err?.error?.message ?? 'Credenciales incorrectas. Intenta nuevamente.'
        );
        this.loading.set(false);
      },
    });
  }
}
