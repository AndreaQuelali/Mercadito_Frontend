import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminAction, AdminService } from '../../services/admin.service';
import { AdminNavComponent } from './admin-nav.component';
import { UiEmptyComponent } from '../../components/ui/ui-empty.component';

export const ACTION_LABEL: Record<AdminAction['action'], string> = {
  'user:suspend': 'Suspendió una cuenta',
  'user:reactivate': 'Reactivó una cuenta',
  'product:hide': 'Ocultó un producto',
  'product:show': 'Mostró un producto',
  'review:delete': 'Eliminó una reseña',
};

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [CommonModule, AdminNavComponent, UiEmptyComponent],
  template: `
  <main class="ui-page max-w-5xl">
    <header class="space-y-3 mb-6">
      <h1 class="ui-title">Registro de acciones</h1>
      <p class="ui-lead">Quién hizo qué, cuándo y por qué. Solo lectura.</p>
    </header>
    <app-admin-nav />

    <div *ngIf="loading()" class="space-y-3"><div *ngFor="let i of [1,2,3]" class="ui-skel h-12"></div></div>
    <ui-empty *ngIf="!loading() && error()" variant="error" title="No pudimos cargar el registro" text="Inténtalo de nuevo.">
      <button type="button" class="ui-btn ui-btn-ghost" (click)="load()">Reintentar</button>
    </ui-empty>
    <ui-empty *ngIf="!loading() && !error() && items().length === 0" icon="orders" title="Aún no hay acciones" text="Cuando un admin modere algo, quedará aquí."></ui-empty>

    <div *ngIf="!loading() && items().length > 0" class="overflow-x-auto">
      <table class="w-full text-left" id="audit-table">
        <caption class="sr-only">Registro de acciones, {{ total() }} en total</caption>
        <thead><tr><th scope="col">Cuándo</th><th scope="col">Quién</th><th scope="col">Acción</th><th scope="col">Sobre</th><th scope="col">Motivo</th></tr></thead>
        <tbody>
          <tr *ngFor="let a of items()">
            <td class="py-2 whitespace-nowrap">{{ a.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td>{{ a.admin?.name || a.adminId }}</td>
            <td>{{ label(a.action) }}</td>
            <td>{{ a.targetType }} {{ a.targetId }}</td>
            <td>{{ a.reason }}</td>
          </tr>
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
export class AdminAuditComponent implements OnInit {
  private admin = inject(AdminService);
  readonly pageSize = 20;

  items = signal<AdminAction[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal(false);

  pages = () => Math.max(1, Math.ceil(this.total() / this.pageSize));
  label = (a: AdminAction['action']) => ACTION_LABEL[a] ?? a;

  ngOnInit(): void {
    this.load();
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.admin.audit(this.page()).subscribe({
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
}
