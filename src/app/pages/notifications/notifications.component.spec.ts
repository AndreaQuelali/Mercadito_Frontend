import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { NotificationsComponent } from './notifications.component';
import { NotificationService } from '../../services/notification.service';
import { AppNotification } from '../../services/notification-text';

const item = (id: number, readAt: string | null = null): AppNotification => ({
  id, type: 'order:new', payload: { orderId: id }, readAt, createdAt: new Date().toISOString(),
});

describe('NotificationsComponent (SPEC 17)', () => {
  let fixture: ComponentFixture<NotificationsComponent>;
  let svc: any;
  const html = () => fixture.nativeElement as HTMLElement;

  function create(total = 45) {
    svc = {
      unread: signal(2),
      changes: signal(0),
      list: jasmine.createSpy('list').and.callFake((page: number, unreadOnly: boolean) =>
        of({ ok: true, data: { items: [item(page * 10, unreadOnly ? null : '2026-12-08T09:00:00Z'), item(page * 10 + 1)], total, unread: 2, page, limit: 20 } })
      ),
      markRead: jasmine.createSpy('markRead'),
      markAllRead: jasmine.createSpy('markAllRead').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      imports: [NotificationsComponent],
      providers: [provideRouter([]), { provide: NotificationService, useValue: svc }],
    });
    fixture = TestBed.createComponent(NotificationsComponent);
    fixture.detectChanges();
  }

  it('loads the first page and shows the unread dot', () => {
    create();
    expect(svc.list).toHaveBeenCalledWith(1, false, 20);
    expect(html().querySelectorAll('.notif-row').length).toBe(2);
    expect(html().querySelector('#notif-page-info')!.textContent).toContain('Página 1 de 3');
  });

  it('pages forward and back', () => {
    create();
    html().querySelector<HTMLButtonElement>('#notif-next')!.click();
    fixture.detectChanges();
    expect(svc.list).toHaveBeenCalledWith(2, false, 20);
    expect(html().querySelector('#notif-page-info')!.textContent).toContain('Página 2 de 3');
    html().querySelector<HTMLButtonElement>('#notif-prev')!.click();
    expect(svc.list).toHaveBeenCalledWith(1, false, 20);
  });

  it('filters by unread and goes back to page 1', () => {
    create();
    html().querySelector<HTMLButtonElement>('#notif-next')!.click();
    fixture.detectChanges();
    const box = html().querySelector<HTMLInputElement>('#notif-only-unread')!;
    box.click();
    fixture.detectChanges();
    expect(svc.list).toHaveBeenCalledWith(1, true, 20);
  });

  it('opening one marks it read and goes to its link', () => {
    create();
    const nav = spyOn(TestBed.inject(Router), 'navigateByUrl');
    html().querySelectorAll<HTMLElement>('.notif-row')[1].click();
    expect(svc.markRead).toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith('/dashboard/orders');
  });

  it('marks all as read', () => {
    create();
    html().querySelector<HTMLButtonElement>('#notif-page-mark-all')!.click();
    expect(svc.markAllRead).toHaveBeenCalled();
  });

  it('reloads when something changed elsewhere', () => {
    create();
    svc.list.calls.reset();
    svc.changes.set(1);
    fixture.detectChanges();
    expect(svc.list).toHaveBeenCalled();
  });
});
