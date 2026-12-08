import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { NotificationBellComponent } from './notification-bell.component';
import { NotificationService } from '../../services/notification.service';
import { AppNotification } from '../../services/notification-text';

const item = (id: number, type: string, payload: Record<string, unknown>, readAt: string | null = null): AppNotification => ({
  id, type, payload, readAt, createdAt: new Date().toISOString(),
});

describe('NotificationBellComponent (SPEC 17)', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  let recent: ReturnType<typeof signal<AppNotification[]>>;
  let unread: ReturnType<typeof signal<number>>;
  let svc: any;
  const html = () => fixture.nativeElement as HTMLElement;
  const bell = () => html().querySelector<HTMLButtonElement>('#notif-bell')!;

  function create(items: AppNotification[], count: number) {
    recent = signal(items);
    unread = signal(count);
    svc = {
      recent, unread,
      loading: signal(false), failed: signal(false),
      refresh: jasmine.createSpy('refresh'),
      markRead: jasmine.createSpy('markRead'),
      markAllRead: jasmine.createSpy('markAllRead').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [provideRouter([]), { provide: NotificationService, useValue: svc }],
    });
    fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
  }

  it('shows the exact unread number, and 9+ above nine', () => {
    create([], 3);
    expect(html().querySelector('#notif-count')!.textContent!.trim()).toBe('3');
    unread.set(25);
    fixture.detectChanges();
    expect(html().querySelector('#notif-count')!.textContent!.trim()).toBe('9+');
    unread.set(0);
    fixture.detectChanges();
    expect(html().querySelector('#notif-count')).toBeNull();
  });

  it('announces how many are unread to a screen reader', () => {
    create([], 3);
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones, 3 avisos sin leer');
    unread.set(1);
    fixture.detectChanges();
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones, 1 aviso sin leer');
    unread.set(0);
    fixture.detectChanges();
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones, sin avisos nuevos');
  });

  it('opens a panel with the texts, a dot on unread ones and the links', () => {
    create([item(1, 'order:new', { orderId: 12, buyerName: 'Ana' }), item(2, 'stock:low', { name: 'Frutilla', stock: 3 }, '2026-12-08T09:00:00Z')], 1);
    bell().click();
    fixture.detectChanges();

    expect(bell().getAttribute('aria-expanded')).toBe('true');
    const rows = html().querySelectorAll('.notif-item');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Nuevo pedido #12 de Ana');
    expect(rows[0].classList).toContain('is-unread');
    expect(rows[0].querySelector('.nb__dot')).not.toBeNull();
    expect(rows[1].textContent).toContain('Quedan 3 unidades de Frutilla');
    expect(rows[1].querySelector('.nb__dot')).toBeNull();
    expect(rows[0].getAttribute('href')).toBe('/dashboard/orders');
    expect(html().querySelector('#notif-view-all')!.getAttribute('href')).toBe('/notifications');
  });

  it('opening an item marks it as read', () => {
    create([item(1, 'order:new', { orderId: 12 })], 1);
    bell().click();
    fixture.detectChanges();
    html().querySelector<HTMLElement>('.notif-item')!.click();
    expect(svc.markRead).toHaveBeenCalledWith(recent()[0]);
  });

  it('marks all as read from the panel', () => {
    create([item(1, 'order:new', { orderId: 12 })], 1);
    bell().click();
    fixture.detectChanges();
    html().querySelector<HTMLButtonElement>('#notif-mark-all')!.click();
    expect(svc.markAllRead).toHaveBeenCalled();
  });

  it('closes with Escape and gives the focus back to the bell', () => {
    create([], 0);
    bell().click();
    fixture.detectChanges();
    expect(html().querySelector('#notif-panel')).not.toBeNull();

    html().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(html().querySelector('#notif-panel')).toBeNull();
    expect(document.activeElement).toBe(bell());
  });

  it('closes when clicking outside', () => {
    create([], 0);
    bell().click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(html().querySelector('#notif-panel')).toBeNull();
  });

  it('shows an unknown type with a generic text instead of breaking', () => {
    create([item(1, 'algo:nuevo', {})], 1);
    bell().click();
    fixture.detectChanges();
    expect(html().querySelector('.notif-item')!.textContent).toContain('Tienes un aviso nuevo');
  });

  it('tells when there is nothing', () => {
    create([], 0);
    bell().click();
    fixture.detectChanges();
    expect(html().querySelector('#notif-empty')).not.toBeNull();
  });
});
