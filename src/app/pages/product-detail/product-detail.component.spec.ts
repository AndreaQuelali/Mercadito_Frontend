import { AdminService } from '../../services/admin.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDetailComponent } from './product-detail.component';
import { ProductDto, ProductService } from '../../services/products.service';
import { CartService } from '../../services/cart.service';
import { Review, ReviewPage, ReviewService, ReviewStatus } from '../../services/review.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

const product: ProductDto = {
  id: 5, name: 'Tomate', price: 8, stock: 10, unit: 'kilogramo', category: 'verduras', description: 'Rojo', image: 'x.jpg',
};
const review = (o: Partial<Review> = {}): Review => ({
  id: 1, rating: 4, comment: 'Bueno', createdAt: '2026-12-01T10:00:00Z', user: { firstName: 'Ana', lastName: 'Q.' }, ...o,
});
const page = (items: Review[], total = items.length, p = 1): ReviewPage => ({
  items, page: p, limit: 10, total, count: total, average: total ? 4.2 : null,
});

describe('ProductDetailComponent reviews (SPEC 15)', () => {
  let fixture: ComponentFixture<ProductDetailComponent>;
  let component: ProductDetailComponent;
  let reviewSvc: jasmine.SpyObj<ReviewService>;
  const html = () => fixture.nativeElement as HTMLElement;
  const q = (sel: string) => html().querySelector(sel) as HTMLElement | null;

  const adminSvc = jasmine.createSpyObj<AdminService>('AdminService', ['deleteReview']);

  function create(opts: { status?: ReviewStatus; reviews?: ReviewPage; loggedIn?: boolean; admin?: boolean } = {}) {
    reviewSvc = jasmine.createSpyObj<ReviewService>('ReviewService', ['listByProduct', 'myStatus', 'create', 'update', 'delete']);
    reviewSvc.listByProduct.and.returnValue(of(opts.reviews ?? page([])));
    reviewSvc.myStatus.and.returnValue(of(opts.status ?? { canReview: false, review: null }));
    reviewSvc.create.and.returnValue(of(review()));
    reviewSvc.update.and.returnValue(of(review({ rating: 2 })));
    reviewSvc.delete.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [ProductDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '5' }, fragment: null } } },
        { provide: ProductService, useValue: { getById: () => of(product) } },
        { provide: CartService, useValue: { addItem: () => of({}) } },
        { provide: ReviewService, useValue: reviewSvc },
        { provide: AdminService, useValue: adminSvc },
        { provide: AuthService, useValue: { isLoggedIn: () => opts.loggedIn ?? true, isAdmin: () => opts.admin ?? false } },
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ProductDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('explains why there is no form when the product was not delivered yet', () => {
    create({ status: { canReview: false, review: null } });
    expect(q('#review-form')).toBeNull();
    expect(q('#review-not-yet')!.textContent).toContain('Podrás calificarlo cuando recibas tu pedido');
  });

  it('shows the form to someone with a delivered order and publishes the review, then reloads the list', () => {
    create({ status: { canReview: true, review: null } });
    expect(q('#review-form')).not.toBeNull();
    expect((q('#review-submit') as HTMLButtonElement).disabled).toBeTrue();

    component.draftRating.set(5);
    component.draftComment.set('Excelente');
    fixture.detectChanges();
    (q('#review-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(reviewSvc.create).toHaveBeenCalledWith(5, 5, 'Excelente');
    expect(reviewSvc.listByProduct).toHaveBeenCalledTimes(2);
    expect(reviewSvc.listByProduct.calls.mostRecent().args).toEqual([5, 1]);
    expect(reviewSvc.myStatus).toHaveBeenCalledTimes(2);
  });

  it('counts the comment characters against the 500 limit', () => {
    create({ status: { canReview: true, review: null } });
    component.draftComment.set('hola');
    fixture.detectChanges();
    expect(q('#review-counter')!.textContent).toContain('4 / 500');
    expect(q('#review-comment')!.getAttribute('maxlength')).toBe('500');
  });

  it('shows my review instead of the form when I already reviewed, with edit and delete', () => {
    create({ status: { canReview: false, review: review() } });
    expect(q('#review-form')).toBeNull();
    expect(q('#my-review')!.textContent).toContain('Bueno');
    expect(q('#review-edit')).not.toBeNull();
    expect(q('#review-delete')).not.toBeNull();
  });

  it('edits my review with PATCH semantics', () => {
    create({ status: { canReview: false, review: review() } });
    (q('#review-edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.draftRating()).toBe(4);

    component.draftRating.set(2);
    component.draftComment.set('Cambió');
    component.submitReview();

    expect(reviewSvc.update).toHaveBeenCalledWith(1, { rating: 2, comment: 'Cambió' });
    expect(reviewSvc.create).not.toHaveBeenCalled();
  });

  it('asks for confirmation before deleting my review', () => {
    create({ status: { canReview: false, review: review() } });
    (q('#review-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(reviewSvc.delete).not.toHaveBeenCalled();

    (q('#review-delete-confirm') as HTMLButtonElement).click();
    expect(reviewSvc.delete).toHaveBeenCalledWith(1);
  });

  it('shows a clear message when the server refuses a duplicate review', () => {
    create({ status: { canReview: true, review: null } });
    reviewSvc.create.and.returnValue(throwError(() => ({ status: 400, error: { message: 'You already reviewed this product' } })));
    component.draftRating.set(3);
    component.submitReview();
    fixture.detectChanges();

    expect(q('#review-form [role="alert"]')!.textContent).toContain('Ya calificaste este producto');
    expect(component.savingReview()).toBeFalse();
  });

  it('shows the average, the count and the reviewers as first name plus initial', () => {
    create({ reviews: page([review(), review({ id: 2, user: { firstName: 'Luis', lastName: 'M.' } })], 2) });
    expect(q('#reviews-title')!.textContent).toContain('(2)');
    expect(q('#reviews-summary [role="img"]')!.getAttribute('aria-label')).toContain('4.2 de 5 estrellas, 2 reseñas');
    expect(html().querySelectorAll('.review-item').length).toBe(2);
    expect(html().textContent).toContain('Ana Q.');
  });

  it('says "Sin reseñas todavía" when there are none', () => {
    create({ reviews: page([]) });
    expect(q('#no-reviews')!.textContent).toContain('Sin reseñas todavía');
  });

  it('paginates: 10 per page with previous and next', () => {
    create({ reviews: page([review()], 25) });
    expect(html().textContent).toContain('Página 1 de 3');
    expect((q('#reviews-prev') as HTMLButtonElement).disabled).toBeTrue();

    reviewSvc.listByProduct.and.returnValue(of(page([review()], 25, 2)));
    (q('#reviews-next') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(reviewSvc.listByProduct.calls.mostRecent().args).toEqual([5, 2]);
    expect(html().textContent).toContain('Página 2 de 3');
  });

  it('only admins see the moderation button, and it asks for a reason before deleting (SPEC 20)', async () => {
    create({ reviews: page([review()], 1) });
    expect(q('[id^="admin-delete-review-"]')).toBeNull();

    TestBed.resetTestingModule();
    create({ admin: true, reviews: page([review()], 1) });
    adminSvc.deleteReview.and.returnValue(of({ id: 1, productId: 5 }));
    (q('[id^="admin-delete-review-"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = q('app-admin-reason input') as HTMLInputElement;
    input.value = 'Lenguaje abusivo';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    const confirm = Array.from(html().querySelectorAll('app-admin-reason button')).find((b) => /Eliminar reseña/.test(b.textContent!)) as HTMLButtonElement;
    confirm.click();

    expect(adminSvc.deleteReview).toHaveBeenCalledWith(1, 'Lenguaje abusivo');
    expect(reviewSvc.listByProduct.calls.mostRecent().args).toEqual([5, 1]);
  });

  it('invites visitors to log in and never asks for their status', () => {
    create({ loggedIn: false });
    expect(q('#review-login')).not.toBeNull();
    expect(reviewSvc.myStatus).not.toHaveBeenCalled();
  });
});
