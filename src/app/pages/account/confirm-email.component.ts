import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AccountService } from '../../services/account.service';

/** Landing page of the link in the "confirm your new email" message */
@Component({
  selector: 'app-confirm-email',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <main class="ui-page max-w-xl">
      <header class="space-y-3 mb-8">
        <h1 class="ui-title">Confirmar correo</h1>
      </header>
      <div class="ui-panel space-y-4" aria-live="polite">
        <p *ngIf="state() === 'loading'" id="confirm-email-loading">Confirmando tu nuevo correo…</p>
        <ng-container *ngIf="state() === 'done'">
          <p id="confirm-email-done">Listo: tu correo ahora es <strong>{{ email() }}</strong>.</p>
          <a routerLink="/account" class="ui-btn">Ir a mi cuenta</a>
        </ng-container>
        <ng-container *ngIf="state() === 'error'">
          <p id="confirm-email-error" class="ui-alert-error" role="alert">{{ error() }}</p>
          <a routerLink="/account" class="ui-btn ui-btn-ghost">Volver a mi cuenta</a>
        </ng-container>
      </div>
    </main>
  `,
})
export class ConfirmEmailComponent implements OnInit {
  private account = inject(AccountService);
  private route = inject(ActivatedRoute);

  state = signal<'loading' | 'done' | 'error'>('loading');
  email = signal('');
  error = signal('');

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.fail('El enlace está incompleto. Pide el cambio de correo otra vez desde tu cuenta.');
      return;
    }
    this.account.confirmEmail(token).subscribe({
      next: (res) => {
        this.email.set(res.data?.email ?? '');
        this.state.set('done');
      },
      error: (err: HttpErrorResponse) =>
        this.fail(
          err.status === 409
            ? 'Ese correo ya lo usa otra cuenta.'
            : 'El enlace no es válido o ya venció. Pide el cambio de correo otra vez desde tu cuenta.'
        ),
    });
  }

  private fail(message: string): void {
    this.error.set(message);
    this.state.set('error');
  }
}
