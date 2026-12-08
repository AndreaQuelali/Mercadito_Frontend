import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AuthLayoutComponent } from '../../components/ui/auth-layout.component';
import { UiFieldComponent } from '../../components/ui/ui-field.component';
import { UiButtonComponent } from '../../components/ui/ui-button.component';
import { UiAlertComponent } from '../../components/ui/ui-alert.component';
import {
  RegisterFieldErrors,
  hasFieldErrors,
  passwordsMatch,
  validateEmail,
  validateName,
  validatePasswordPolicy,
  validateRegisterForm,
} from './auth-validation';

@Component({
  selector: 'app-register',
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
      photo="calle"
      quote="Únete a la comunidad de tu mercado local."
      subtitle="Miles de productos frescos y artesanales, cerca de ti."
    >
      <h1 class="text-4xl font-display font-bold text-text-main mb-2 leading-tight">Crear cuenta</h1>
      <p class="text-text-muted text-lg mb-8">Empieza a comprar y vender en tu comunidad</p>

      <form (ngSubmit)="onSubmit()" class="space-y-4" novalidate>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ui-field
            label="Nombre"
            name="firstName"
            type="text"
            autocomplete="given-name"
            placeholder="Ana"
            [(ngModel)]="firstName"
            (valueChange)="onValueChange('firstName', $event)"
            [error]="fieldErrors().firstName"
            (blurred)="onBlur('firstName')"
          ></ui-field>
          <ui-field
            label="Apellido"
            name="lastName"
            type="text"
            autocomplete="family-name"
            placeholder="García"
            [(ngModel)]="lastName"
            (valueChange)="onValueChange('lastName', $event)"
            [error]="fieldErrors().lastName"
            (blurred)="onBlur('lastName')"
          ></ui-field>
        </div>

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

        <ui-field
          label="Contraseña"
          name="password"
          type="password"
          autocomplete="new-password"
          placeholder="Mín. 8, mayúscula, número y símbolo"
          [(ngModel)]="password"
          (valueChange)="onValueChange('password', $event)"
          [error]="fieldErrors().password"
          (blurred)="onBlur('password')"
        ></ui-field>

        <ui-field
          label="Confirmar contraseña"
          name="confirmPassword"
          type="password"
          autocomplete="new-password"
          placeholder="Repite tu contraseña"
          [(ngModel)]="confirmPassword"
          (valueChange)="onValueChange('confirmPassword', $event)"
          [error]="fieldErrors().confirmPassword"
          (blurred)="onBlur('confirmPassword')"
        ></ui-field>

        <label class="flex items-start gap-2 text-sm text-text-muted">
          <input type="checkbox" name="acceptTerms" [(ngModel)]="acceptTerms" class="mt-1" />
          <span>
            Acepto los
            <a routerLink="/terminos" target="_blank" class="text-link underline">términos y condiciones</a>
            y la
            <a routerLink="/privacidad" target="_blank" class="text-link underline">política de privacidad</a>.
          </span>
        </label>

        <ui-alert *ngIf="errorMsg()" tone="error">{{ errorMsg() }}</ui-alert>
        <ui-alert *ngIf="successMsg()" tone="success">{{ successMsg() }}</ui-alert>

        <ui-button
          type="submit"
          variant="primary"
          [fullWidth]="true"
          [loading]="loading()"
          [disabled]="!formValid() || !acceptTerms"
        >
          {{ loading() ? 'Creando…' : 'Crear cuenta' }}
        </ui-button>
      </form>

      <p class="mt-6 text-center text-sm text-text-muted">
        ¿Ya tienes cuenta?
        <a routerLink="/auth/login" class="text-link font-semibold underline underline-offset-4 hover:text-link-hover">Inicia sesión</a>
      </p>
    </auth-layout>
  `,
})
export class RegisterComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);

  firstName = '';
  lastName = '';
  email = '';
  password = '';
  confirmPassword = '';
  acceptTerms = false;
  loading = signal(false);
  errorMsg = signal<string | null>(null);
  successMsg = signal<string | null>(null);
  fieldErrors = signal<RegisterFieldErrors>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  formValid = signal(false);

  ngOnInit(): void {
    this.refreshFormValid();
  }

  refreshFormValid(): void {
    this.formValid.set(
      !hasFieldErrors(
        validateRegisterForm({
          firstName: this.firstName,
          lastName: this.lastName,
          email: this.email,
          password: this.password,
          confirmPassword: this.confirmPassword,
        })
      )
    );
  }

  onValueChange(
    field: 'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword',
    value: string
  ): void {
    this[field] = value;
    this.refreshFormValid();
  }

  onBlur(
    field: 'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword'
  ): void {
    const next = { ...this.fieldErrors() };
    switch (field) {
      case 'firstName':
        next.firstName = validateName(this.firstName, 'firstName') ?? '';
        break;
      case 'lastName':
        next.lastName = validateName(this.lastName, 'lastName') ?? '';
        break;
      case 'email':
        next.email = validateEmail(this.email) ?? '';
        break;
      case 'password':
        next.password = validatePasswordPolicy(this.password) ?? '';
        if (this.confirmPassword) {
          next.confirmPassword = passwordsMatch(this.password, this.confirmPassword) ?? '';
        }
        break;
      case 'confirmPassword':
        next.confirmPassword = passwordsMatch(this.password, this.confirmPassword) ?? '';
        break;
    }
    this.fieldErrors.set(next);
    this.refreshFormValid();
  }

  onSubmit() {
    this.errorMsg.set(null);
    const errors = validateRegisterForm({
      firstName: this.firstName,
      lastName: this.lastName,
      email: this.email,
      password: this.password,
      confirmPassword: this.confirmPassword,
    });
    this.fieldErrors.set(errors);
    this.refreshFormValid();
    if (hasFieldErrors(errors)) return;
    if (!this.acceptTerms) {
      this.errorMsg.set('Debes aceptar los términos y la política de privacidad.');
      return;
    }

    this.loading.set(true);
    this.auth
      .register(
        this.firstName.trim(),
        this.lastName.trim(),
        this.email.trim(),
        this.password,
        this.acceptTerms
      )
      .subscribe({
        next: () => {
          this.successMsg.set('¡Cuenta creada! Redirigiendo al inicio de sesión...');
          setTimeout(() => this.router.navigateByUrl('/auth/login'), 1500);
        },
        error: (err) => {
          this.errorMsg.set(
            err?.error?.message ?? 'Error al crear la cuenta. Intenta con otro correo.'
          );
          this.loading.set(false);
        },
      });
  }
}
