import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { NotificationService } from './notification.service';
import { AppNotification } from './notification-text';
import { environment } from '../../environments/environment';

const API = `${environment.apiUrl}/notification`;
const n = (id: number, readAt: string | null = null): AppNotification => ({
  id, type: 'order:new', payload: { orderId: id }, readAt, createdAt: '2026-12-08T10:00:00Z',
});

describe('NotificationService (SPEC 17)', () => {
  let svc: NotificationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    svc = TestBed.inject(NotificationService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const loadRecent = (items: AppNotification[], unread: number) => {
    svc.refresh();
    const req = http.expectOne((r) => r.url === API);
    expect(req.request.params.get('limit')).toBe('10');
    req.flush({ ok: true, data: { items, total: items.length, unread, page: 1, limit: 10 } });
  };

  it('loads the last 10 and the exact unread total', () => {
    loadRecent([n(2), n(1, '2026-12-08T09:00:00Z')], 7);
    expect(svc.recent().map((x) => x.id)).toEqual([2, 1]);
    expect(svc.unread()).toBe(7);
    expect(svc.failed()).toBeFalse();
  });

  it('flags a failed load and keeps what it had', () => {
    loadRecent([n(1)], 1);
    svc.refresh();
    http.expectOne((r) => r.url === API).flush({}, { status: 500, statusText: 'x' });
    expect(svc.failed()).toBeTrue();
    expect(svc.recent().length).toBe(1);
  });

  it('counts an incoming notification at once and then reloads the real list', () => {
    loadRecent([], 0);
    svc.onIncoming();
    expect(svc.unread()).toBe(1);
    http.expectOne((r) => r.url === API).flush({ ok: true, data: { items: [n(9)], total: 1, unread: 1, page: 1, limit: 10 } });
    expect(svc.recent()[0].id).toBe(9);
  });

  it('marks one as read: counter drops now, the server is told', () => {
    loadRecent([n(1), n(2)], 2);
    svc.markRead(svc.recent()[0]);
    expect(svc.unread()).toBe(1);
    expect(svc.recent()[0].readAt).toBeTruthy();
    const req = http.expectOne(`${API}/1/read`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ ok: true });
  });

  it('does not call the server for one that is already read, and never goes below zero', () => {
    loadRecent([n(1, '2026-12-08T09:00:00Z')], 0);
    svc.markRead(svc.recent()[0]);
    http.expectNone(`${API}/1/read`);
    expect(svc.unread()).toBe(0);
  });

  it('reloads the truth when marking fails', () => {
    loadRecent([n(1)], 1);
    svc.markRead(svc.recent()[0]);
    http.expectOne(`${API}/1/read`).flush({}, { status: 500, statusText: 'x' });
    http.expectOne((r) => r.url === API).flush({ ok: true, data: { items: [n(1)], total: 1, unread: 1, page: 1, limit: 10 } });
    expect(svc.unread()).toBe(1);
  });

  it('marks all as read: the counter is zero and the call goes out', () => {
    loadRecent([n(1), n(2)], 2);
    svc.markAllRead().subscribe();
    expect(svc.unread()).toBe(0);
    expect(svc.recent().every((x) => !!x.readAt)).toBeTrue();
    const req = http.expectOne(`${API}/read-all`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ ok: true });
  });

  it('asks the full list by page and by unread', () => {
    svc.list(3, true).subscribe();
    const req = http.expectOne((r) => r.url === API);
    expect(req.request.params.get('page')).toBe('3');
    expect(req.request.params.get('unread')).toBe('true');
    req.flush({ ok: true, data: { items: [], total: 0, unread: 0, page: 3, limit: 20 } });
  });

  it('forgets everything on logout', () => {
    loadRecent([n(1)], 1);
    svc.reset();
    expect(svc.unread()).toBe(0);
    expect(svc.recent()).toEqual([]);
  });
});
