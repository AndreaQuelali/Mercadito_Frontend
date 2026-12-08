import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminProduct, AdminService } from '../../services/admin.service';
import { ToastService } from '../../services/toast.service';
import { AdminNavComponent } from './admin-nav.component';
import { AdminReasonComponent } from './admin-reason.component';
import { UiEmptyComponent } from '../../components/ui/ui-empty.component';

const CATEGORIES = ['verduras', 'frutas', 'lacteos', 'panaderia'];

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AdminNavComponent, AdminReasonComponent, UiEmptyComponent],
  template: `
  <main class="ui-page max-w-5xl">
    <header class="space-y-3 mb-6">
      <h1 class="ui-title">Productos</h1>
      <p class="ui-lead">Oculta lo inapropiado. Un producto oculto no se borra: se puede mostrar de nuevo.</p>
    </header>
    <app-admin-nav />

    <form class="flex flex-wrap gap-3 mb-6" (ngSubmit)="search()" role="search">
      <input id="products-q" class="ui-input" name="q" [(ngModel)]="q" placeholder="Nombre del producto" aria-label="Buscar por nombre" />
      <select id="products-category" class="ui-input" name="category" [(ngModel)]="category" (ngModelChange)="search()" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        <option *ngFor="let c of categories" [value]="c">{{ c }}</option>
      </select>
      <select id="products-hidden" class="ui-input" name="hidden" [(ngModel)]="hidden" (ngModelChange)="search()" aria-label="Estado">
        <option value="">Visibles y ocultos</option><option value="false">Visibles</option><option value="true">Ocultos</option>
      </select>
      <button type="submit" class="ui-btn ui-btn-sm">Buscar</button>
    </form>

    <div *ngIf="loading()" class="space-y-3"><div *ngFor="let i of [1,2,3]" class="ui-skel h-16"></div></div>
    <ui-empty *ngIf="!loading() && error()" variant="error" title="No pudimos cargar los productos" text="Inténtalo de nuevo.">
      <button type="button" class="ui-btn ui-btn-ghost" (click)="load()">Reintentar</button>
    </ui-empty>
    <ui-empty *ngIf="!loading() && !error() && items().length === 0" icon="orders" title="Sin resultados" text="Prueba con otra búsqueda o quita los filtros."></ui-empty>

    <div *ngIf="!loading() && items().length > 0" class="overflow-x-auto">
      <table class="w-full text-left" id="products-table">
        <caption class="sr-only">Productos, {{ total() }} en total</caption>
        <thead><tr><th scope="col">Producto</th><th scope="col">Puesto</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
        <tbody>
          <ng-container *ngFor="let p of items()">
            <tr [attr.data-product]="p.name">
              <td class="py-2"><a [routerLink]="['/product', p.id]" class="underline">{{ p.name }}</a></td>
              <td>{{ p.seller.businessName }}</td>
              <td>
                <span class="inline-block px-2 py-0.5 font-semibold" [ngClass]="p.hidden ? 'st-pending' : 'st-delivered'">{{ p.hidden ? 'Oculto' : 'Visible' }}</span>
                <span *ngIf="p.hiddenReason" class="block text-sm text-text-muted">{{ p.hiddenReason }}</span>
              </td>
              <td class="text-right whitespace-nowrap">
                <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" [id]="'product-action-' + p.id" (click)="ask(p)">
                  {{ p.hidden ? 'Mostrar' : 'Ocultar' }}
                </button>
              </td>
            </tr>
            <tr *ngIf="asking()?.id === p.id">
              <td colspan="4">
                <app-admin-reason
                  [title]="(p.hidden ? 'Mostrar ' : 'Ocultar ') + p.name"
                  [confirmText]="p.hidden ? 'Mostrar producto' : 'Ocultar producto'"
                  [danger]="!p.hidden" [busy]="busy()"
                  (confirmed)="apply(p, $event)" (cancel)="asking.set(null)" />
              </td>
            </tr>
          </ng-container>
        </tbody>
      </table>
    </div>

    <div *ngIf="total() > pageSize" class="flex items-center gap-3 mt-6">
      <button type="button" class="ui-btn ui-btn-sm ui-btn-ghost" [disabled]="page() <= 1" (click)="go(page() - 1)">Anterior</button>
      <span>Página {{ page() }} de {{ pages() }}</span>
      <button type="button" class="ui-btn ui-btn-sm ui-btn-ghost" [disabled]="page() >= pages()" (click)="go(page() + 1)">Siguiente</button>
    </div>
  </main>
  `,
})
export class AdminProductsComponent implements OnInit {
  private admin = inject(AdminService);
  private toast = inject(ToastService);

  readonly categories = CATEGORIES;
  readonly pageSize = 20;
  q = '';
  category = '';
  hidden = '';

  items = signal<AdminProduct[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal(false);
  busy = signal(false);
  asking = signal<AdminProduct | null>(null);

  pages = () => Math.max(1, Math.ceil(this.total() / this.pageSize));

  ngOnInit(): void {
    this.load();
  }

  search(): void {
    this.page.set(1);
    this.load();
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.admin
      .listProducts({
        q: this.q.trim(),
        category: this.category,
        hidden: this.hidden === '' ? '' : this.hidden === 'true',
        page: this.page(),
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }

  ask(product: AdminProduct): void {
    this.asking.set(this.asking()?.id === product.id ? null : product);
  }

  apply(product: AdminProduct, reason: string): void {
    const hide = !product.hidden;
    this.busy.set(true);
    this.admin.setProductHidden(product.id, hide, reason).subscribe({
      next: (updated) => {
        this.items.update((list) => list.map((p) => (p.id === product.id ? { ...p, ...updated } : p)));
        this.toast.success(hide ? 'Producto oculto' : 'Producto visible de nuevo');
        this.busy.set(false);
        this.asking.set(null);
      },
      error: () => {
        this.busy.set(false);
        this.toast.error('No se pudo cambiar la visibilidad');
      },
    });
  }
}
