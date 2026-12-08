import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ProductService, ProductDto } from '../../services/products.service';
import { CartService } from '../../services/cart.service';
import { ReviewService, ReviewPage, ReviewStatus, Review, REVIEW_COMMENT_MAX } from '../../services/review.service';
import { UiStarInputComponent, UiStarsComponent } from '../../components/ui/ui-stars.component';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AdminService } from '../../services/admin.service';
import { AdminReasonComponent } from '../admin/admin-reason.component';

const CATEGORY_LABELS: Record<string, string> = {
  verduras: 'Verduras', frutas: 'Frutas', panaderia: 'Panadería',
  lacteos: 'Lácteos', artesanias: 'Artesanías',
};
const UNIT_LABELS: Record<string, string> = {
  kilogramo: 'kg', unidad: 'unidad', frasco: 'frasco', litro: 'litro',
};

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, UiStarsComponent, UiStarInputComponent, AdminReasonComponent],
  template: `
  <main class="ui-page">
    <a routerLink="/products" class="ui-link inline-flex items-center gap-2 mb-8">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true">
        <path fill-rule="evenodd" d="M11.03 3.97a.75.75 0 0 1 0 1.06l-6.22 6.22H21a.75.75 0 0 1 0 1.5H4.81l6.22 6.22a.75.75 0 1 1-1.06 1.06l-7.5-7.5a.75.75 0 0 1 0-1.06l7.5-7.5a.75.75 0 0 1 1.06 0Z" clip-rule="evenodd"/>
      </svg>
      Volver al catálogo
    </a>

    <div *ngIf="loading()" class="grid grid-cols-1 lg:grid-cols-2 gap-10">
      <div class="aspect-[4/3] ui-skel"></div>
      <div class="space-y-4 pt-4">
        <div class="ui-skel h-6 w-24"></div>
        <div class="ui-skel h-12 w-3/4"></div>
        <div class="ui-skel h-10 w-1/3"></div>
        <div class="ui-skel h-24"></div>
        <div class="ui-skel h-14 w-1/2"></div>
      </div>
    </div>

    <div *ngIf="product() && !loading()">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14">
        <div class="aspect-[4/3] overflow-hidden bg-surface-subtle">
          <img [src]="product()!.image" [alt]="product()!.name" class="w-full h-full object-cover" />
        </div>

        <div class="flex flex-col gap-6 py-2">
          <div class="flex items-center gap-3">
            <span class="ui-tag">{{ categoryLabel(product()!.category) }}</span>
            <span class="text-text-muted">{{ unitLabel(product()!.unit) }}</span>
          </div>

          <h1 class="ui-title">{{ product()!.name }}</h1>

          <p class="flex items-baseline gap-2">
            <span class="text-4xl font-bold text-text-main">Bs {{ product()!.price | number:'1.2-2' }}</span>
            <span class="text-lg text-text-muted">/ {{ unitLabel(product()!.unit) }}</span>
          </p>

          <p class="text-lg leading-relaxed text-text-main max-w-[56ch]">{{ product()!.description }}</p>

          <p class="text-lg">
            <span class="font-semibold">Disponible:</span>
            <span [ngClass]="product()!.stock > 0 ? 'text-success font-semibold' : 'text-danger font-semibold'">
              {{ product()!.stock > 0 ? product()!.stock + ' unidades' : 'Sin stock' }}
            </span>
          </p>

          <div *ngIf="auth.isLoggedIn(); else authPrompt" class="flex flex-wrap items-center gap-3 mt-2">
            <div class="ui-qty" role="group" aria-label="Cantidad">
              <button type="button" (click)="decrementQty()" aria-label="Quitar una unidad">−</button>
              <output>{{ qty }}</output>
              <button type="button" (click)="incrementQty()" [disabled]="qty >= product()!.stock" aria-label="Agregar una unidad">+</button>
            </div>
            <button
              id="detail-add-to-cart"
              type="button"
              (click)="addToCart()"
              [disabled]="product()!.stock === 0 || addingToCart()"
              class="ui-btn flex-1 sm:flex-none"
            >
              <span *ngIf="addingToCart()" class="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
              Agregar al carrito
            </button>
          </div>
          <ng-template #authPrompt>
            <p><a *ngIf="!auth.isLoggedIn()" routerLink="/auth/login" class="ui-btn">Inicia sesión para comprar</a></p>
          </ng-template>
        </div>
      </div>

      <section id="resenas" class="mt-16 max-w-3xl space-y-6" aria-labelledby="reviews-title">
        <div class="flex flex-wrap items-center gap-4">
          <h2 id="reviews-title" class="ui-h2">Reseñas<ng-container *ngIf="reviewPage()"> ({{ reviewPage()!.count }})</ng-container></h2>
          <ui-stars
            *ngIf="reviewPage() && reviewPage()!.count > 0"
            id="reviews-summary"
            [value]="reviewPage()!.average"
            [count]="reviewPage()!.count"
            [size]="22"
          />
        </div>

        <!-- Form / state of my review -->
        <div *ngIf="!auth.isLoggedIn()" class="ui-panel" id="review-login">
          <p><a routerLink="/auth/login" [queryParams]="{ returnUrl: '/product/' + product()!.id }" class="ui-link">Inicia sesión</a> para calificar este producto.</p>
        </div>

        <ng-container *ngIf="auth.isLoggedIn() && status() as st">
          <div *ngIf="st.review && !editing()" class="ui-panel space-y-3" id="my-review">
            <p class="ui-label">Tu reseña</p>
            <ui-stars [value]="st.review.rating" [showText]="false" />
            <p *ngIf="st.review.comment" class="text-text-main">{{ st.review.comment }}</p>
            <p *ngIf="reviewError()" class="ui-alert-error" role="alert">{{ reviewError() }}</p>
            <div class="flex flex-wrap gap-2" *ngIf="!confirmingDelete()">
              <button type="button" id="review-edit" class="ui-btn ui-btn-sm ui-btn-ghost" (click)="startEdit(st.review)">Editar</button>
              <button type="button" id="review-delete" class="ui-btn ui-btn-sm ui-btn-danger" (click)="confirmingDelete.set(true)">Borrar</button>
            </div>
            <div class="flex flex-wrap items-center gap-2" *ngIf="confirmingDelete()">
              <span class="font-semibold">¿Borrar tu reseña?</span>
              <button type="button" id="review-delete-confirm" class="ui-btn ui-btn-sm ui-btn-danger" [disabled]="savingReview()" (click)="deleteMine(st.review)">Sí, borrar</button>
              <button type="button" class="ui-btn ui-btn-sm ui-btn-ghost" (click)="confirmingDelete.set(false)">Volver</button>
            </div>
          </div>

          <form *ngIf="editing() || (st.canReview && !st.review)" class="ui-panel space-y-4" id="review-form" (ngSubmit)="submitReview()" novalidate>
            <ui-star-input [legend]="editing() ? 'Cambia tu calificación' : 'Tu calificación'" [value]="draftRating()" (valueChange)="draftRating.set($event)" />
            <label class="block">
              <span class="ui-label">Comentario (opcional)</span>
              <textarea
                id="review-comment"
                name="comment"
                class="ui-field"
                rows="3"
                [maxLength]="commentMax"
                [ngModel]="draftComment()"
                (ngModelChange)="draftComment.set($event)"
              ></textarea>
              <span class="text-sm text-text-muted" id="review-counter">{{ draftComment().length }} / {{ commentMax }}</span>
            </label>
            <p *ngIf="reviewError()" class="ui-alert-error" role="alert">{{ reviewError() }}</p>
            <div class="flex flex-wrap gap-2">
              <button type="submit" id="review-submit" class="ui-btn" [disabled]="savingReview() || draftRating() === 0">
                {{ editing() ? 'Guardar cambios' : 'Publicar reseña' }}
              </button>
              <button *ngIf="editing()" type="button" class="ui-btn ui-btn-ghost" (click)="cancelEdit()">Cancelar</button>
            </div>
          </form>

          <p *ngIf="!st.review && !st.canReview" class="ui-panel text-text-muted" id="review-not-yet">
            Podrás calificarlo cuando recibas tu pedido.
          </p>
        </ng-container>

        <!-- List -->
        <div *ngIf="reviewPage() && reviewPage()!.items.length > 0" class="space-y-3">
          <article *ngFor="let r of reviewPage()!.items" class="ui-panel review-item">
            <div class="flex items-center justify-between gap-4 mb-2">
              <span class="font-semibold text-lg">{{ r.user.firstName }} {{ r.user.lastName }}</span>
              <ui-stars [value]="r.rating" [showText]="false" />
            </div>
            <p *ngIf="r.comment" class="text-text-main">{{ r.comment }}</p>
            <p class="text-sm text-text-muted mt-2">{{ r.createdAt | date: 'dd/MM/yyyy' }}</p>
            <ng-container *ngIf="auth.isAdmin()">
              <button type="button" class="ui-btn ui-btn-sm ui-btn-ghost mt-2" [id]="'admin-delete-review-' + r.id" (click)="moderating.set(moderating() === r.id ? null : r.id)">Eliminar (admin)</button>
              <app-admin-reason *ngIf="moderating() === r.id" title="Eliminar esta reseña" confirmText="Eliminar reseña" [danger]="true"
                [busy]="savingReview()" (confirmed)="adminDelete(r, $event)" (cancel)="moderating.set(null)" />
            </ng-container>
          </article>
        </div>
        <p *ngIf="reviewPage() && reviewPage()!.count === 0 && !loadingReviews()" class="text-lg text-text-muted" id="no-reviews">
          Sin reseñas todavía.
        </p>
        <p *ngIf="reviewsFailed()" class="ui-alert-error" role="alert">No se pudieron cargar las reseñas.</p>

        <nav *ngIf="totalPages() > 1" class="flex items-center justify-between gap-3" aria-label="Páginas de reseñas">
          <button type="button" id="reviews-prev" class="ui-btn ui-btn-sm ui-btn-ghost" [disabled]="currentPage() <= 1" (click)="goToPage(currentPage() - 1)">Anterior</button>
          <span class="text-text-muted">Página {{ currentPage() }} de {{ totalPages() }}</span>
          <button type="button" id="reviews-next" class="ui-btn ui-btn-sm ui-btn-ghost" [disabled]="currentPage() >= totalPages()" (click)="goToPage(currentPage() + 1)">Siguiente</button>
        </nav>
      </section>
    </div>
  </main>
  `
})
export class ProductDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private productSvc = inject(ProductService);
  private cartSvc = inject(CartService);
  private reviewSvc = inject(ReviewService);
  private toastSvc = inject(ToastService);
  private adminSvc = inject(AdminService);
  moderating = signal<number | null>(null);
  auth = inject(AuthService);

  product = signal<ProductDto | null>(null);
  reviewPage = signal<ReviewPage | null>(null);
  status = signal<ReviewStatus | null>(null);
  currentPage = signal(1);
  reviewsFailed = signal(false);
  loading = signal(true);
  loadingReviews = signal(false);
  editing = signal(false);
  confirmingDelete = signal(false);
  savingReview = signal(false);
  reviewError = signal<string | null>(null);
  draftRating = signal(0);
  draftComment = signal('');
  readonly commentMax = REVIEW_COMMENT_MAX;
  totalPages = computed(() => {
    const p = this.reviewPage();
    return p ? Math.max(1, Math.ceil(p.total / p.limit)) : 1;
  });
  addingToCart = signal(false);
  qty = 1;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.productSvc.getById(id).subscribe({
      next: (p) => {
        this.product.set(p);
        this.loading.set(false);
        this.loadReviews();
        this.loadStatus();
        // Coming from "Calificar" in /orders: land on the reviews
        if (this.route.snapshot.fragment === 'resenas') {
          setTimeout(() => document.getElementById('resenas')?.scrollIntoView?.(), 0);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  private productId(): number | null { return this.product()?.id ?? null; }

  loadReviews(page = this.currentPage()): void {
    const id = this.productId();
    if (id === null) return;
    this.loadingReviews.set(true);
    this.reviewsFailed.set(false);
    this.reviewSvc.listByProduct(id, page).subscribe({
      next: (r) => { this.reviewPage.set(r); this.currentPage.set(r.page); this.loadingReviews.set(false); },
      error: () => { this.reviewsFailed.set(true); this.loadingReviews.set(false); },
    });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.loadReviews(page);
  }

  /** Whether the form applies (delivered, not reviewed yet) and my review, for logged-in users */
  loadStatus(): void {
    const id = this.productId();
    if (id === null || !this.auth.isLoggedIn()) return;
    this.reviewSvc.myStatus(id).subscribe({
      next: (s) => this.status.set(s),
      error: () => this.status.set({ canReview: false, review: null }),
    });
  }

  startEdit(review: Review): void {
    this.draftRating.set(review.rating);
    this.draftComment.set(review.comment ?? '');
    this.reviewError.set(null);
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
    this.reviewError.set(null);
  }

  submitReview(): void {
    const id = this.productId();
    const rating = this.draftRating();
    if (id === null || rating < 1 || this.savingReview()) return;
    this.savingReview.set(true);
    this.reviewError.set(null);
    const mine = this.status()?.review ?? null;
    const request$ = this.editing() && mine
      ? this.reviewSvc.update(mine.id, { rating, comment: this.draftComment().trim() })
      : this.reviewSvc.create(id, rating, this.draftComment());
    request$.subscribe({
      next: () => {
        this.savingReview.set(false);
        this.editing.set(false);
        this.draftRating.set(0);
        this.draftComment.set('');
        this.toastSvc.success(mine ? 'Reseña actualizada' : 'Gracias por tu reseña');
        this.refreshAfterChange();
      },
      error: (err) => {
        this.savingReview.set(false);
        this.reviewError.set(this.messageFor(err));
        // The server may know better (already reviewed, not delivered): refresh what the form is based on
        if (err?.status === 400) this.loadStatus();
      },
    });
  }

  deleteMine(review: Review): void {
    if (this.savingReview()) return;
    this.savingReview.set(true);
    this.reviewError.set(null);
    this.reviewSvc.delete(review.id).subscribe({
      next: () => {
        this.savingReview.set(false);
        this.confirmingDelete.set(false);
        this.toastSvc.success('Reseña borrada');
        this.refreshAfterChange();
      },
      error: (err) => {
        this.savingReview.set(false);
        this.reviewError.set(this.messageFor(err));
      },
    });
  }

  /** An admin removes someone else's review with a reason; the average updates because it is computed (SPEC 20) */
  adminDelete(review: Review, reason: string): void {
    this.savingReview.set(true);
    this.adminSvc.deleteReview(review.id, reason).subscribe({
      next: () => {
        this.savingReview.set(false);
        this.moderating.set(null);
        this.toastSvc.success('Reseña eliminada');
        this.loadReviews(1);
      },
      error: () => {
        this.savingReview.set(false);
        this.toastSvc.error('No se pudo eliminar la reseña');
      },
    });
  }

  /** The new review (or its absence) shows at once: back to the first page, newest first */
  private refreshAfterChange(): void {
    this.loadReviews(1);
    this.loadStatus();
  }

  private messageFor(err: { status?: number; error?: { message?: unknown } }): string {
    if (err?.status === 403) return 'Solo puedes cambiar tu propia reseña.';
    if (err?.status === 404) return 'Esa reseña ya no existe.';
    if (err?.status === 400 && typeof err.error?.message === 'string') {
      if (/already reviewed/i.test(err.error.message)) return 'Ya calificaste este producto.';
      if (/delivered/i.test(err.error.message)) return 'Podrás calificarlo cuando recibas tu pedido.';
    }
    return 'No se pudo guardar tu reseña. Intenta de nuevo.';
  }

  decrementQty(): void { if (this.qty > 1) this.qty--; }
  incrementQty(): void { const p = this.product(); if (p && this.qty < p.stock) this.qty++; }

  addToCart(): void {
    const p = this.product();
    if (!p) return;
    this.addingToCart.set(true);
    this.cartSvc.addItem(p.id, this.qty).subscribe({
      next: () => { this.toastSvc.success('Producto agregado al carrito'); this.addingToCart.set(false); },
      error: () => { this.toastSvc.error('No se pudo agregar al carrito'); this.addingToCart.set(false); },
    });
  }

  categoryLabel(cat: string) { return CATEGORY_LABELS[cat] ?? cat; }
  unitLabel(unit: string) { return UNIT_LABELS[unit] ?? unit; }
}
