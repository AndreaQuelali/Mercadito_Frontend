import { Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { NotificationService } from '../../services/notification.service';
import { AppNotification, describeNotification, timeAgo } from '../../services/notification-text';

/** Bell with the unread counter and the last 10 notifications (SPEC 17) */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [CommonModule, RouterLink],
  host: { class: 'nb' },
  template: `
    <button
      #trigger
      id="notif-bell"
      type="button"
      class="nb__btn"
      aria-haspopup="true"
      aria-controls="notif-panel"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path fill-rule="evenodd" d="M5.25 9a6.75 6.75 0 0 1 13.5 0v.75c0 2.123.8 4.057 2.118 5.52a.75.75 0 0 1-.297 1.206c-1.544.57-3.16.99-4.831 1.243a3.75 3.75 0 1 1-7.48 0 24.585 24.585 0 0 1-4.831-1.244.75.75 0 0 1-.298-1.205A8.217 8.217 0 0 0 5.25 9.75V9Zm4.502 8.9a2.25 2.25 0 1 0 4.496 0 25.057 25.057 0 0 1-4.496 0Z" clip-rule="evenodd"/>
      </svg>
      <span *ngIf="svc.unread() > 0" id="notif-count" class="nb__badge" aria-hidden="true">{{ svc.unread() > 9 ? '9+' : svc.unread() }}</span>
    </button>

    <div *ngIf="open()" id="notif-panel" class="nb__panel" role="region" aria-label="Notificaciones">
      <div class="nb__head">
        <strong>Notificaciones</strong>
        <button id="notif-mark-all" type="button" class="nb__link" [disabled]="svc.unread() === 0" (click)="markAll()">
          Marcar todas como leídas
        </button>
      </div>

      <p *ngIf="svc.failed() && !svc.recent().length" class="nb__empty" role="alert">No pudimos cargar tus avisos.</p>
      <p *ngIf="!svc.failed() && !svc.loading() && !svc.recent().length" id="notif-empty" class="nb__empty">No tienes avisos todavía.</p>

      <ul class="nb__list" *ngIf="svc.recent().length">
        <li *ngFor="let n of svc.recent(); trackBy: trackById">
          <ng-container *ngIf="view(n) as v">
            <a *ngIf="v.link" class="nb__item notif-item" [class.is-unread]="!n.readAt" [routerLink]="v.link" (click)="openItem(n)">
              <ng-container *ngTemplateOutlet="row; context: { n: n, v: v }"></ng-container>
            </a>
            <button *ngIf="!v.link" type="button" class="nb__item notif-item" [class.is-unread]="!n.readAt" (click)="openItem(n, false)">
              <ng-container *ngTemplateOutlet="row; context: { n: n, v: v }"></ng-container>
            </button>
          </ng-container>
        </li>
      </ul>

      <ng-template #row let-n="n" let-v="v">
        <span class="nb__icon" [attr.data-icon]="v.icon" aria-hidden="true">{{ glyph(v.icon) }}</span>
        <span class="nb__body">
          <span class="nb__text">{{ v.text }}</span>
          <small class="nb__time">{{ ago(n) }}</small>
        </span>
        <span *ngIf="!n.readAt" class="nb__dot" aria-hidden="true"></span>
        <span *ngIf="!n.readAt" class="sr-only">(sin leer)</span>
      </ng-template>

      <div class="nb__foot">
        <a id="notif-view-all" routerLink="/notifications" (click)="close()">Ver todas</a>
      </div>
    </div>
  `,
  styles: [
    `
      :host { position: relative; display: inline-block; }
      .nb__btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 0; background: transparent; color: var(--color-text-main); cursor: pointer; border-radius: var(--radius); }
      .nb__btn:hover { background: var(--color-bg-subtle); }
      .nb__btn svg { width: 1.4rem; height: 1.4rem; }
      .nb__badge { position: absolute; top: 2px; right: 0; min-width: 1.2rem; height: 1.2rem; padding: 0 0.25rem; border-radius: var(--radius); background: var(--color-primary); color: var(--color-text-on-primary); font-size: 0.8rem; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
      .nb__panel { position: absolute; right: 0; top: calc(100% + 6px); z-index: 60; width: min(24rem, calc(100vw - 1.5rem)); max-height: 30rem; display: flex; flex-direction: column; background: var(--color-surface, #fff); border: 2px solid var(--color-text-main); border-radius: var(--radius); box-shadow: 4px 4px 0 var(--color-text-main); }
      .nb__head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.75rem 1rem; border-bottom: 1px solid var(--color-border-subtle, #ddd); }
      .nb__link { border: 0; background: transparent; color: var(--color-primary); text-decoration: underline; cursor: pointer; font: inherit; font-size: 0.9rem; }
      .nb__link:disabled { color: var(--color-text-muted); text-decoration: none; cursor: default; }
      .nb__list { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
      .nb__item { display: flex; align-items: flex-start; gap: 0.75rem; width: 100%; padding: 0.75rem 1rem; border: 0; border-bottom: 1px solid var(--color-border-subtle, #eee); background: transparent; color: inherit; text-align: left; text-decoration: none; cursor: pointer; font: inherit; }
      .nb__item:hover, .nb__item:focus-visible { background: var(--color-bg-subtle); }
      .nb__item.is-unread { background: var(--color-surface-subtle, rgba(0,0,0,0.03)); font-weight: 600; }
      .nb__icon { flex: none; width: 2rem; height: 2rem; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius); background: var(--color-bg-subtle); }
      .nb__body { flex: 1; display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
      .nb__text { overflow-wrap: anywhere; }
      .nb__time { color: var(--color-text-muted); font-weight: 400; }
      .nb__dot { flex: none; width: 0.6rem; height: 0.6rem; margin-top: 0.4rem; border-radius: 50%; background: var(--color-primary); }
      .nb__empty { margin: 0; padding: 1.25rem 1rem; color: var(--color-text-muted); }
      .nb__foot { padding: 0.75rem 1rem; text-align: center; border-top: 1px solid var(--color-border-subtle, #ddd); }
      .nb__foot a { color: var(--color-primary); text-decoration: underline; }
      .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
    `,
  ],
})
export class NotificationBellComponent {
  svc = inject(NotificationService);
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;

  open = signal(false);
  /** The button announces how many are unread */
  label = computed(() => {
    const n = this.svc.unread();
    return n === 0 ? 'Notificaciones, sin avisos nuevos' : `Notificaciones, ${n} ${n === 1 ? 'aviso sin leer' : 'avisos sin leer'}`;
  });

  view = describeNotification;
  trackById = (_: number, n: AppNotification) => n.id;
  ago = (n: AppNotification) => timeAgo(n.createdAt);

  glyph(icon: string): string {
    return { order: '🛒', stock: '📦', review: '★', payment: '$', info: 'i' }[icon] ?? 'i';
  }

  toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) this.svc.refresh();
  }

  close(returnFocus = false): void {
    this.open.set(false);
    if (returnFocus) this.trigger?.nativeElement.focus();
  }

  openItem(n: AppNotification, navigated = true): void {
    this.svc.markRead(n);
    if (navigated) this.close();
  }

  markAll(): void {
    this.svc.markAllRead().subscribe({ error: () => undefined });
  }

  @HostListener('keydown.escape')
  onEscape(): void {
    if (this.open()) this.close(true);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
