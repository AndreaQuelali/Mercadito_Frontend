import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AccountProfile, AccountService, accountErrorMessage } from '../../services/account.service';
import { ToastService } from '../../services/toast.service';
import {
  DELETE_CONFIRMATION,
  EmailErrors,
  PasswordErrors,
  ProfileErrors,
  ProfileForm,
  hasErrors,
  isDeleteConfirmed,
  validateEmailChange,
  validatePasswordChange,
  validateProfile,
} from './account-validation';

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="ui-page max-w-2xl">
      <header class="space-y-3 mb-8">
        <h1 class="ui-title">Mi cuenta</h1>
        <p class="ui-lead">Tus datos, tu correo y tu contraseña.</p>
      </header>

      <div *ngIf="loading()" class="ui-skel h-64"></div>
      <p *ngIf="loadError()" class="ui-alert-error" role="alert">{{ loadError() }}</p>

      <div *ngIf="profile()" class="space-y-8">
        <!-- Datos personales -->
        <form class="ui-panel space-y-5" (ngSubmit)="saveProfile()" novalidate aria-labelledby="acc-h-profile">
          <h2 class="ui-h2" id="acc-h-profile">Datos personales</h2>
          <div class="grid gap-5 sm:grid-cols-2">
            <label class="block">
              <span class="ui-label">Nombre</span>
              <input id="acc-first" name="firstName" class="ui-field" autocomplete="given-name" [(ngModel)]="form.firstName" [attr.aria-invalid]="!!profileErrors().firstName || null" />
              <span class="text-danger text-sm" *ngIf="profileErrors().firstName">{{ profileErrors().firstName }}</span>
            </label>
            <label class="block">
              <span class="ui-label">Apellido</span>
              <input id="acc-last" name="lastName" class="ui-field" autocomplete="family-name" [(ngModel)]="form.lastName" [attr.aria-invalid]="!!profileErrors().lastName || null" />
              <span class="text-danger text-sm" *ngIf="profileErrors().lastName">{{ profileErrors().lastName }}</span>
            </label>
            <label class="block">
              <span class="ui-label">Código de país</span>
              <input id="acc-phone-code" name="phoneCountryCode" class="ui-field" placeholder="+591" autocomplete="tel-country-code" [(ngModel)]="form.phoneCountryCode" />
              <span class="text-danger text-sm" *ngIf="profileErrors().phoneCountryCode">{{ profileErrors().phoneCountryCode }}</span>
            </label>
            <label class="block">
              <span class="ui-label">Teléfono</span>
              <input id="acc-phone" name="phoneNumber" class="ui-field" inputmode="tel" autocomplete="tel-national" [(ngModel)]="form.phoneNumber" />
              <span class="text-danger text-sm" *ngIf="profileErrors().phoneNumber">{{ profileErrors().phoneNumber }}</span>
            </label>
            <label class="block">
              <span class="ui-label">País</span>
              <input id="acc-country" name="country" class="ui-field" autocomplete="country-name" [(ngModel)]="form.country" />
            </label>
            <label class="block">
              <span class="ui-label">Ciudad</span>
              <input id="acc-city" name="city" class="ui-field" autocomplete="address-level2" [(ngModel)]="form.city" />
            </label>
          </div>
          <p *ngIf="profileMsg()" id="acc-profile-msg" class="ui-alert-warn" role="status">{{ profileMsg() }}</p>
          <p *ngIf="profileError()" class="ui-alert-error" role="alert">{{ profileError() }}</p>
          <button id="acc-save-profile" type="submit" class="ui-btn" [disabled]="busy() === 'profile'">Guardar datos</button>
        </form>

        <!-- Correo -->
        <form class="ui-panel space-y-5" (ngSubmit)="saveEmail()" novalidate aria-labelledby="acc-h-email">
          <h2 class="ui-h2" id="acc-h-email">Correo</h2>
          <p>Tu correo actual es <strong id="acc-current-email">{{ profile()!.email }}</strong>.</p>
          <p *ngIf="profile()!.pendingEmail" id="acc-pending-email" class="ui-alert-warn">
            Esperando que confirmes <strong>{{ profile()!.pendingEmail }}</strong>: abre el enlace que te enviamos. Hasta entonces sigues entrando con tu correo actual.
          </p>
          <label class="block">
            <span class="ui-label">Correo nuevo</span>
            <input id="acc-email-new" name="newEmail" type="email" class="ui-field" autocomplete="email" [(ngModel)]="newEmail" [attr.aria-invalid]="!!emailErrors().email || null" />
            <span class="text-danger text-sm" *ngIf="emailErrors().email">{{ emailErrors().email }}</span>
          </label>
          <label class="block">
            <span class="ui-label">Contraseña actual</span>
            <input id="acc-email-pass" name="emailPassword" type="password" class="ui-field" autocomplete="current-password" [(ngModel)]="emailPassword" />
            <span class="text-danger text-sm" *ngIf="emailErrors().password">{{ emailErrors().password }}</span>
          </label>
          <p *ngIf="emailMsg()" id="acc-email-msg" class="ui-alert-warn" role="status">{{ emailMsg() }}</p>
          <p *ngIf="emailError()" id="acc-email-error" class="ui-alert-error" role="alert">{{ emailError() }}</p>
          <button id="acc-save-email" type="submit" class="ui-btn" [disabled]="busy() === 'email'">Cambiar correo</button>
        </form>

        <!-- Contraseña -->
        <form class="ui-panel space-y-5" (ngSubmit)="savePassword()" novalidate aria-labelledby="acc-h-pwd">
          <h2 class="ui-h2" id="acc-h-pwd">Contraseña</h2>
          <label class="block">
            <span class="ui-label">Contraseña actual</span>
            <input id="acc-pwd-current" name="currentPassword" type="password" class="ui-field" autocomplete="current-password" [(ngModel)]="pwd.current" />
            <span class="text-danger text-sm" *ngIf="pwdErrors().current">{{ pwdErrors().current }}</span>
          </label>
          <label class="block">
            <span class="ui-label">Contraseña nueva</span>
            <input id="acc-pwd-new" name="newPassword" type="password" class="ui-field" autocomplete="new-password" placeholder="Mín. 8, mayúscula, número y símbolo" [(ngModel)]="pwd.next" />
            <span class="text-danger text-sm" *ngIf="pwdErrors().next">{{ pwdErrors().next }}</span>
          </label>
          <label class="block">
            <span class="ui-label">Repite la contraseña nueva</span>
            <input id="acc-pwd-confirm" name="confirmPassword" type="password" class="ui-field" autocomplete="new-password" [(ngModel)]="pwd.confirm" />
            <span class="text-danger text-sm" *ngIf="pwdErrors().confirm">{{ pwdErrors().confirm }}</span>
          </label>
          <p class="text-text-muted text-sm">Al cambiarla, se cierran tus sesiones en los demás dispositivos.</p>
          <p *ngIf="pwdMsg()" id="acc-pwd-msg" class="ui-alert-warn" role="status">{{ pwdMsg() }}</p>
          <p *ngIf="pwdError()" id="acc-pwd-error" class="ui-alert-error" role="alert">{{ pwdError() }}</p>
          <button id="acc-save-pwd" type="submit" class="ui-btn" [disabled]="busy() === 'password'">Cambiar contraseña</button>
        </form>

        <!-- Eliminar cuenta -->
        <section class="ui-panel space-y-5" aria-labelledby="acc-h-delete">
          <h2 class="ui-h2" id="acc-h-delete">Eliminar cuenta</h2>
          <p>
            Se borran tus datos personales (nombre, correo, teléfono). Tus pedidos y reseñas se conservan para el historial
            de los puestos, pero sin tu nombre. <strong>No se puede deshacer</strong> y no podrás volver a entrar con este correo.
          </p>
          <button *ngIf="!deleting()" id="acc-del-start" type="button" class="ui-btn ui-btn-danger" (click)="deleting.set(true)">Quiero eliminar mi cuenta</button>
          <form *ngIf="deleting()" class="space-y-5" (ngSubmit)="deleteAccount()" novalidate>
            <label class="block">
              <span class="ui-label">Contraseña actual</span>
              <input id="acc-del-pass" name="deletePassword" type="password" class="ui-field" autocomplete="current-password" [(ngModel)]="deletePassword" />
            </label>
            <label class="block">
              <span class="ui-label">Escribe {{ confirmWord }} para confirmar</span>
              <input id="acc-del-confirm" name="deleteConfirm" class="ui-field" autocomplete="off" [(ngModel)]="deleteTyped" />
            </label>
            <div *ngIf="deleteMissing().length" id="acc-del-missing" class="ui-alert-error" role="alert">
              <p>Antes de eliminar tu cuenta cierra tu puesto. Te falta:</p>
              <ul class="list-disc pl-5"><li *ngFor="let m of deleteMissing()">{{ m }}</li></ul>
            </div>
            <p *ngIf="deleteError()" id="acc-del-error" class="ui-alert-error" role="alert">{{ deleteError() }}</p>
            <div class="flex gap-3">
              <button id="acc-del-submit" type="submit" class="ui-btn ui-btn-danger" [disabled]="busy() === 'delete' || !canDelete()">Eliminar mi cuenta</button>
              <button type="button" class="ui-btn ui-btn-ghost" (click)="cancelDelete()">Cancelar</button>
            </div>
          </form>
        </section>
      </div>
    </main>
  `,
})
export class AccountComponent implements OnInit {
  private account = inject(AccountService);
  private toast = inject(ToastService);

  readonly confirmWord = DELETE_CONFIRMATION;

  loading = signal(true);
  loadError = signal('');
  profile = signal<AccountProfile | null>(null);
  busy = signal<'profile' | 'email' | 'password' | 'delete' | null>(null);

  form: ProfileForm = { firstName: '', lastName: '', phoneCountryCode: '', phoneNumber: '', country: '', city: '' };
  profileErrors = signal<ProfileErrors>({});
  profileMsg = signal('');
  profileError = signal('');

  newEmail = '';
  emailPassword = '';
  emailErrors = signal<EmailErrors>({});
  emailMsg = signal('');
  emailError = signal('');

  pwd = { current: '', next: '', confirm: '' };
  pwdErrors = signal<PasswordErrors>({});
  pwdMsg = signal('');
  pwdError = signal('');

  deleting = signal(false);
  deletePassword = '';
  deleteTyped = '';
  deleteError = signal('');
  deleteMissing = signal<string[]>([]);

  ngOnInit(): void {
    this.account.getProfile().subscribe({
      next: (res) => {
        this.setProfile(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('No pudimos cargar tu cuenta. Recarga la página.');
        this.loading.set(false);
      },
    });
  }

  canDelete(): boolean {
    return !!this.deletePassword && isDeleteConfirmed(this.deleteTyped);
  }

  saveProfile(): void {
    this.profileMsg.set('');
    this.profileError.set('');
    const errors = validateProfile(this.form);
    this.profileErrors.set(errors);
    if (hasErrors(errors)) return;

    this.busy.set('profile');
    const f = this.form;
    this.account
      .updateProfile({
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        phoneCountryCode: f.phoneCountryCode.trim(),
        phoneNumber: f.phoneNumber.trim(),
        country: f.country.trim(),
        city: f.city.trim(),
      })
      .subscribe({
        next: (res) => {
          this.setProfile({ ...this.profile()!, ...res.data });
          this.profileMsg.set('Datos guardados.');
          this.toast.success('Datos guardados');
          this.busy.set(null);
        },
        error: (err: HttpErrorResponse) => {
          this.profileError.set(accountErrorMessage(err.status, err.error?.message));
          this.busy.set(null);
        },
      });
  }

  saveEmail(): void {
    this.emailMsg.set('');
    this.emailError.set('');
    const errors = validateEmailChange(this.newEmail, this.profile()!.email, this.emailPassword);
    this.emailErrors.set(errors);
    if (hasErrors(errors)) return;

    this.busy.set('email');
    this.account.requestEmailChange(this.newEmail.trim().toLowerCase(), this.emailPassword).subscribe({
      next: (res) => {
        this.profile.set({ ...this.profile()!, pendingEmail: res.data.pendingEmail });
        this.emailMsg.set(`Te enviamos un enlace a ${res.data.pendingEmail}. Ábrelo para activar el correo nuevo.`);
        this.newEmail = '';
        this.emailPassword = '';
        this.busy.set(null);
      },
      error: (err: HttpErrorResponse) => {
        this.emailError.set(accountErrorMessage(err.status, err.error?.message));
        this.busy.set(null);
      },
    });
  }

  savePassword(): void {
    this.pwdMsg.set('');
    this.pwdError.set('');
    const errors = validatePasswordChange(this.pwd.current, this.pwd.next, this.pwd.confirm);
    this.pwdErrors.set(errors);
    if (hasErrors(errors)) return;

    this.busy.set('password');
    this.account.changePassword(this.pwd.current, this.pwd.next).subscribe({
      next: () => {
        this.pwd = { current: '', next: '', confirm: '' };
        this.pwdMsg.set('Contraseña actualizada. Cerramos tus sesiones en los demás dispositivos.');
        this.busy.set(null);
      },
      error: (err: HttpErrorResponse) => {
        this.pwdError.set(accountErrorMessage(err.status, err.error?.message));
        this.busy.set(null);
      },
    });
  }

  deleteAccount(): void {
    this.deleteError.set('');
    this.deleteMissing.set([]);
    if (!this.canDelete()) return;

    this.busy.set('delete');
    this.account.deleteAccount(this.deletePassword).subscribe({
      error: (err: HttpErrorResponse) => {
        const missing: string[] | undefined = err.error?.data?.missing;
        if (err.status === 400 && missing?.length) this.deleteMissing.set(missing);
        else this.deleteError.set(accountErrorMessage(err.status, err.error?.message));
        this.busy.set(null);
      },
    });
  }

  cancelDelete(): void {
    this.deleting.set(false);
    this.deletePassword = '';
    this.deleteTyped = '';
    this.deleteError.set('');
    this.deleteMissing.set([]);
  }

  private setProfile(p: AccountProfile): void {
    this.profile.set(p);
    this.form = {
      firstName: p.firstName,
      lastName: p.lastName,
      phoneCountryCode: p.phoneCountryCode ?? '',
      phoneNumber: p.phoneNumber ?? '',
      country: p.country ?? '',
      city: p.city ?? '',
    };
  }
}
