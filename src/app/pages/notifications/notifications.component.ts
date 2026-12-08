import { Component, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NotificationService, NotificationPage } from '../../services/notification.service';
import { AppNotification, describeNotification, timeAgo } from '../../services/notification-text';

/** Full history of notifications, paginated, with an "only unread" filter (SPEC 17) */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main id="notifications-page" class="ui-page max-w-2xl">
      <header class="space-y-3 mb-6">
        <h1 class="ui-title">Notificaciones</h1>
        <p class="ui-lead" aria-live="polite">
          {{ svc.unread() === 0 ? 'No tienes avisos sin leer.' : svc.unread() + (svc.unread() === 1 ? ' aviso sin leer.' : ' avisos sin leer.') }}
        </p>
      </header>

      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <label class="flex items-center gap-2">
          <input id="notif-only-unread" type="checkbox" [ngModel]="onlyUnread()" (ngModelChange)="setFilter($event)" name="onlyUnread" />
          <span>Solo no leídas</span>
        </label>
        <button id="notif-page-mark-all" type="button" class="ui-btn ui-btn-ghost ui-btn-sm" [disabled]="svc.unread() === 0" (click)="markAll()">
          Marcar todas como leídas
        </button>
      </div>

      <div *ngIf="loading() && !page()" class="ui-skel h-48"></div>
      <p *ngIf="error()" class="ui-alert-error" role="alert">{{ error() }}</p>

      <p *ngIf="page() && !page()!.items.length" id="notif-page-empty" class="ui-panel">
        {{ onlyUnread() ? 'No tienes avisos sin leer.' : 'No tienes avisos todavía.' }}
      </p>

      <ul *ngIf="page()?.items?.length" class="ui-panel divide-y divide-border-subtle p-0">
        <li *ngFor="let n of page()!.items">
          <ng-container *ngIf="view(n) as v">
            <button type="button" class="notif-row w-full flex items-start gap-3 p-4 text-left" [class.font-semibold]="!n.readAt" (click)="open(n)">
              <span class="flex-1">
                <span class="block">{{ v.text }}</span>
                <small class="text-text-muted font-normal">{{ ago(n) }}</small>
              </span>
              <span *ngIf="!n.readAt" class="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true"></span>
              <span *ngIf="!n.readAt" class="sr-only">(sin leer)</span>
            </button>
          </ng-container>
        </li>
      </ul>

      <nav *ngIf="page() && totalPages() > 1" class="flex items-center justify-between mt-4" aria-label="Paginación">
        <button id="notif-prev" type="button" class="ui-btn ui-btn-ghost ui-btn-sm" [disabled]="pageNumber() <= 1" (click)="go(pageNumber() - 1)">Anterior</button>
        <span id="notif-page-info">Página {{ pageNumber() }} de {{ totalPages() }}</span>
        <button id="notif-next" type="button" class="ui-btn ui-btn-ghost ui-btn-sm" [disabled]="pageNumber() >= totalPages()" (click)="go(pageNumber() + 1)">Siguiente</button>
      </nav>
    </main>
  `,
})
export class NotificationsComponent implements OnInit {
  svc = inject(NotificationService);
  private router = inject(Router);

  readonly limit = 20;
  page = signal<NotificationPage | null>(null);
  pageNumber = signal(1);
  onlyUnread = signal(false);
  loading = signal(false);
  error = signal('');

  view = describeNotification;
  ago = (n: AppNotification) => timeAgo(n.createdAt);
  totalPages = () => Math.max(1, Math.ceil((this.page()?.total ?? 0) / this.limit));

  constructor() {
    // The bell or another tab changed something: reload this list
    let first = true;
    effect(
      () => {
        this.svc.changes();
        if (first) {
          first = false;
          return;
        }
        untracked(() => this.load());
      },
      { allowSignalWrites: true }
    );
  }

  ngOnInit(): void {
    this.load();
  }

  setFilter(value: boolean): void {
    this.onlyUnread.set(value);
    this.pageNumber.set(1);
    this.load();
  }

  go(p: number): void {
    this.pageNumber.set(p);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.svc.list(this.pageNumber(), this.onlyUnread(), this.limit).subscribe({
      next: (res) => {
        // Reading the last item of the page while filtering leaves it empty: step back
        if (!res.data.items.length && this.pageNumber() > 1) {
          this.pageNumber.update((p) => p - 1);
          return this.load();
        }
        this.page.set(res.data);
        this.error.set('');
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No pudimos cargar tus avisos. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }

  open(n: AppNotification): void {
    this.svc.markRead(n);
    const link = describeNotification(n).link;
    if (link) this.router.navigateByUrl(link);
    else this.page.update((p) => (p ? { ...p, items: p.items.map((x) => (x.id === n.id ? { ...x, readAt: x.readAt ?? new Date().toISOString() } : x)) } : p));
  }

  markAll(): void {
    this.svc.markAllRead().subscribe({ error: () => undefined });
  }
}
