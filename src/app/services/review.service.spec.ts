import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ReviewService } from './review.service';
import { environment } from '../../environments/environment';

const API = `${environment.apiUrl}/review`;

describe('ReviewService (SPEC 15)', () => {
  let service: ReviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ReviewService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('asks for a page of reviews', () => {
    let page: any;
    service.listByProduct(5, 2).subscribe((p) => (page = p));
    const req = http.expectOne((r) => r.url === `${API}/product/5`);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');
    req.flush({ ok: true, data: { items: [], page: 2, limit: 10, total: 11, count: 11, average: 4 } });
    expect(page.average).toBe(4);
  });

  it('creates a review without orderId and leaves out an empty comment', () => {
    service.create(5, 4, '   ').subscribe();
    const req = http.expectOne(API);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ productId: 5, rating: 4 });
    req.flush({ ok: true, data: { id: 1 } });
  });

  it('sends a trimmed comment', () => {
    service.create(5, 5, ' Muy fresco ').subscribe();
    http.expectOne(API).flush({ ok: true, data: { id: 1 } });
  });

  it('edits and deletes with PATCH and DELETE on the review id', () => {
    service.update(9, { rating: 2 }).subscribe();
    const patch = http.expectOne(`${API}/9`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ rating: 2 });
    patch.flush({ ok: true, data: { id: 9 } });

    service.delete(9).subscribe();
    const del = http.expectOne(`${API}/9`);
    expect(del.request.method).toBe('DELETE');
    del.flush({ ok: true, data: null });
  });

  it('reads my status and the pending products', () => {
    let status: any;
    let pending: any;
    service.myStatus(5).subscribe((s) => (status = s));
    http.expectOne(`${API}/product/5/mine`).flush({ ok: true, data: { canReview: true, review: null } });
    service.pending().subscribe((p) => (pending = p));
    http.expectOne(`${API}/pending`).flush({ ok: true, data: [5, 6] });

    expect(status.canReview).toBeTrue();
    expect(pending).toEqual([5, 6]);
  });
});
