import { Component, OnInit, inject, signal } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { CONTACT_EMAIL, HELP_FAQ } from '../../content/legal';

@Component({
  standalone: true,
  selector: 'app-help',
  imports: [FormsModule, RouterLink, NgFor, NgIf],
  template: `
    <main class="help">
      <a routerLink="/" class="help__back">← Volver al inicio</a>
      <h1>Centro de ayuda</h1>
      <p>Respuestas rápidas a lo más común. Si no encuentras lo que buscas, escríbenos abajo.</p>

      <ng-container *ngFor="let g of faq">
        <h2>{{ g.title }}</h2>
        <details *ngFor="let item of g.items">
          <summary>{{ item.q }}</summary>
          <p>{{ item.a }}</p>
        </details>
      </ng-container>

      <h2 id="contacto">Contacto</h2>
      <p>También puedes escribir a {{ email }}.</p>

      <p *ngIf="sent()" class="help__ok" role="status" data-testid="contact-ok">¡Mensaje enviado! Te responderemos por correo.</p>
      <ng-container *ngIf="!sent()">
        <form (ngSubmit)="submit()" class="help__form" novalidate>
          <label>Nombre
            <input name="name" [(ngModel)]="name" maxlength="80" autocomplete="name" />
          </label>
          <label>Correo
            <input name="email" type="email" [(ngModel)]="from" maxlength="120" autocomplete="email" />
          </label>
          <label>Asunto
            <input name="subject" [(ngModel)]="subject" maxlength="120" />
          </label>
          <label>Mensaje
            <textarea name="message" rows="5" [(ngModel)]="message" maxlength="2000"></textarea>
          </label>
          <p class="help__err" role="alert">{{ error() }}</p>
          <button type="submit" [disabled]="loading()">{{ loading() ? 'Enviando…' : 'Enviar mensaje' }}</button>
        </form>
      </ng-container>
    </main>
  `,
  styles: [`
    .help { max-width: 46rem; margin: 0 auto; padding: 2rem 1rem; line-height: 1.6; }
    h1 { font-size: 2rem; font-weight: 700; margin: 1rem 0 .5rem; }
    h2 { font-size: 1.2rem; font-weight: 600; margin: 1.75rem 0 .5rem; }
    details { border-bottom: 1px solid rgba(128,128,128,.25); padding: .6rem 0; }
    summary { cursor: pointer; font-weight: 500; }
    details p { margin: .5rem 0 0; opacity: .85; }
    .help__form { display: grid; gap: .9rem; margin-top: 1rem; }
    label { display: grid; gap: .25rem; font-size: .9rem; font-weight: 500; }
    input, textarea { border: 1px solid rgba(128,128,128,.5); border-radius: .5rem; padding: .55rem .7rem; font: inherit; background: transparent; color: inherit; }
    button { justify-self: start; padding: .6rem 1.2rem; border-radius: .5rem; font-weight: 600; background: #1f6f43; color: #fff; }
    button[disabled] { opacity: .6; }
    .help__err { color: #b3261e; }
    .help__ok { color: #1f6f43; font-weight: 600; }
    .help__back { text-decoration: underline; font-size: .9rem; }
  `],
})
export class HelpComponent implements OnInit {
  private http = inject(HttpClient);
  private title = inject(Title);
  private meta = inject(Meta);

  readonly faq = HELP_FAQ;
  readonly email = CONTACT_EMAIL;

  name = '';
  from = '';
  subject = '';
  message = '';
  loading = signal(false);
  sent = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.title.setTitle('Ayuda · Mercadito');
    this.meta.updateTag({
      name: 'description',
      content: 'Preguntas frecuentes sobre comprar y vender en Mercadito, y cómo contactarnos.',
    });
  }

  submit(): void {
    this.error.set(null);
    if (!this.name.trim() || !this.from.trim() || !this.subject.trim() || this.message.trim().length < 10) {
      this.error.set('Completa todos los campos (el mensaje debe tener al menos 10 caracteres).');
      return;
    }
    this.loading.set(true);
    this.http
      .post(`${environment.apiUrl}/contact`, {
        name: this.name.trim(),
        email: this.from.trim(),
        subject: this.subject.trim(),
        message: this.message.trim(),
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.sent.set(true);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(
            err?.status === 429
              ? 'Enviaste demasiados mensajes. Inténtalo más tarde.'
              : err?.error?.message ?? 'No pudimos enviar tu mensaje. Inténtalo de nuevo.'
          );
        },
      });
  }
}
