import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AppNotification } from './notification-text';

export interface NotificationPage {
  items: AppNotification[];
  total: number;
  unread: number;
  page: number;
  limit: number;
}

const RECENT = 10;

/** Notification center state: the last 10 for the bell, the unread counter and the full list (SPEC 17) */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/notification`;

  readonly recent = signal<AppNotification[]>([]);
  readonly unread = signal(0);
  readonly loading = signal(false);
  readonly failed = signal(false);
  /** Goes up every time the data changed, so an open list knows it must reload */
  readonly changes = signal(0);

  private listening = false;

  /** Loads the bell and starts keeping it fresh. Safe to call again after a logout */
  start(): void {
    this.refresh();
    if (!this.listening && typeof document !== 'undefined') {
      this.listening = true;
      // Another tab may have changed things while this one was in the background
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.active) this.refresh();
      });
    }
    this.active = true;
  }

  /** Forgets everything (logout) */
  reset(): void {
    this.active = false;
    this.recent.set([]);
    this.unread.set(0);
    this.failed.set(false);
  }

  private active = false;

  refresh(): void {
    this.loading.set(true);
    this.http.get<{ ok: boolean; data: NotificationPage }>(this.api, { params: { limit: RECENT } }).subscribe({
      next: (res) => {
        this.recent.set(res.data.items);
        this.unread.set(res.data.unread);
        this.failed.set(false);
        this.loading.set(false);
        this.changes.update((n) => n + 1);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  /** A notification just arrived over the socket: count it at once, then load the real list */
  onIncoming(): void {
    this.unread.update((n) => n + 1);
    this.refresh();
  }

  /** Another tab read something */
  onReadElsewhere(): void {
    this.refresh();
  }

  /** A page of the full list */
  list(page: number, onlyUnread: boolean, limit = 20): Observable<{ ok: boolean; data: NotificationPage }> {
    const params: Record<string, string | number> = { page, limit };
    if (onlyUnread) params['unread'] = 'true';
    return this.http.get<{ ok: boolean; data: NotificationPage }>(this.api, { params });
  }

  markRead(n: AppNotification): void {
    if (n.readAt) return;
    const stamp = new Date().toISOString();
    // Optimistic: the dot and the counter change at once; a failure reloads the truth
    this.recent.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: stamp } : x)));
    this.unread.update((c) => Math.max(0, c - 1));
    this.http.patch(`${this.api}/${n.id}/read`, {}).subscribe({
      next: () => this.changes.update((c) => c + 1),
      error: () => this.refresh(),
    });
  }

  markAllRead(): Observable<unknown> {
    const stamp = new Date().toISOString();
    this.recent.update((list) => list.map((x) => (x.readAt ? x : { ...x, readAt: stamp })));
    this.unread.set(0);
    return this.http.patch(`${this.api}/read-all`, {}).pipe(
      tap({
        next: () => this.changes.update((c) => c + 1),
        error: () => this.refresh(),
      })
    );
  }
}
