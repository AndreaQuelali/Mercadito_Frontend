import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminUser } from '../../services/admin.service';
import { ToastService } from '../../services/toast.service';
import { AdminNavComponent } from './admin-nav.component';
import { AdminReasonComponent } from './admin-reason.component';
import { UiEmptyComponent } from '../../components/ui/ui-empty.component';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavComponent, AdminReasonComponent, UiEmptyComponent],
  template: `
  <main class="ui-page max-w-5xl">
    <header class="space-y-3 mb-6">
      <h1 class="ui-title">Usuarios</h1>
      <p class="ui-lead">Busca cuentas y suspéndelas o reactívalas con un motivo.</p>
    </header>
    <app-admin-nav />

    <form class="flex flex-wrap gap-3 mb-6" (ngSubmit)="search()" role="search">
      <input id="users-q" class="ui-input" name="q" [(ngModel)]="q" placeholder="Nombre o correo" aria-label="Buscar por nombre o correo" />
      <select id="users-role" class="ui-input" name="role" [(ngModel)]="role" (ngModelChange)="search()" aria-label="Rol">
        <option value="">Todos los roles</option><option value="user">Usuario</option><option value="admin">Admin</option>
      </select>
      <select id="users-status" class="ui-input" name="status" [(ngModel)]="status" (ngModelChange)="search()" aria-label="Estado">
        <option value="">Todos los estados</option><option value="active">Activos</option><option value="suspended">Suspendidos</option>
      </select>
      <button type="submit" class="ui-btn ui-btn-sm">Buscar</button>
    </form>

    <div *ngIf="loading()" class="space-y-3"><div *ngFor="let i of [1,2,3]" class="ui-skel h-16"></div></div>
    <ui-empty *ngIf="!loading() && error()" variant="error" title="No pudimos cargar los usuarios" text="Inténtalo de nuevo.">
      <button type="button" class="ui-btn ui-btn-ghost" (click)="load()">Reintentar</button>
    </ui-empty>
    <ui-empty *ngIf="!loading() && !error() && users().length === 0" icon="users" title="Sin resultados" text="Prueba con otra búsqueda o quita los filtros."></ui-empty>

    <div *ngIf="!loading() && users().length > 0" class="overflow-x-auto">
      <table class="w-full text-left" id="users-table">
        <caption class="sr-only">Usuarios, {{ total() }} en total</caption>
        <thead><tr><th scope="col">Nombre</th><th scope="col">Correo</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
        <tbody>
          <ng-container *ngFor="let u of users()">
            <tr [attr.data-user]="u.email">
              <td class="py-2">{{ u.firstName }} {{ u.lastName }}</td>
              <td>{{ u.email }}</td>
              <td>{{ u.role === 'admin' ? 'Admin' : 'Usuario' }}</td>
              <td>
                <span class="inline-block px-2 py-0.5 font-semibold" [ngClass]="u.status === 'active' ? 'st-delivered' : 'st-pending'">
                  {{ u.status === 'active' ? 'Activo' : 'Suspendido' }}
                </span>
              </td>
              <td class="text-right whitespace-nowrap">
                <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="toggleDetail(u)">Detalle</button>
                <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" [id]="'user-action-' + u.id" (click)="ask(u)">
                  {{ u.status === 'active' ? 'Suspender' : 'Reactivar' }}
                </button>
              </td>
            </tr>
            <tr *ngIf="detail()?.id === u.id">
              <td colspan="5" class="pb-3 text-text-muted" id="user-detail">
                {{ detail()!.ordersCount }} pedidos · {{ detail()!.reviewsCount }} reseñas
                <span *ngIf="detail()!.seller"> · Puesto: {{ detail()!.seller!.businessName }}</span>
                <span *ngIf="detail()!.suspendedReason"> · Motivo de suspensión: {{ detail()!.suspendedReason }}</span>
              </td>
            </tr>
            <tr *ngIf="asking()?.id === u.id">
              <td colspan="5">
                <app-admin-reason
                  [title]="(u.status === 'active' ? 'Suspender a ' : 'Reactivar a ') + u.email"
                  [confirmText]="u.status === 'active' ? 'Suspender cuenta' : 'Reactivar cuenta'"
                  [danger]="u.status === 'active'" [busy]="busy()"
                  (confirmed)="apply(u, $event)" (cancel)="asking.set(null)" />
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
export class AdminUsersComponent implements OnInit {
  private admin = inject(AdminService);
  private toast = inject(ToastService);

  q = '';
  role = '';
  status = '';
  readonly pageSize = 20;

  users = signal<AdminUser[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal(false);
  busy = signal(false);
  asking = signal<AdminUser | null>(null);
  detail = signal<AdminUser | null>(null);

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
    this.admin.listUsers({ q: this.q.trim(), role: this.role, status: this.status, page: this.page() }).subscribe({
      next: (res) => {
        this.users.set(res.items);
        this.total.set(res.total);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  toggleDetail(user: AdminUser): void {
    if (this.detail()?.id === user.id) return this.detail.set(null);
    this.admin.getUser(user.id).subscribe({
      next: (d) => this.detail.set(d),
      error: () => this.toast.error('No se pudo cargar el detalle'),
    });
  }

  ask(user: AdminUser): void {
    this.asking.set(this.asking()?.id === user.id ? null : user);
  }

  apply(user: AdminUser, reason: string): void {
    const next = user.status === 'active' ? 'suspended' : 'active';
    this.busy.set(true);
    this.admin.setUserStatus(user.id, next, reason).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((u) => (u.id === user.id ? { ...u, ...updated } : u)));
        this.toast.success(next === 'suspended' ? 'Cuenta suspendida' : 'Cuenta reactivada');
        this.busy.set(false);
        this.asking.set(null);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.error(err?.status === 409 ? this.conflictText(err?.error?.message) : 'No se pudo cambiar el estado');
      },
    });
  }

  private conflictText(message: string | undefined): string {
    if (/yourself/i.test(message ?? '')) return 'No puedes suspenderte a ti mismo';
    if (/last active admin/i.test(message ?? '')) return 'No puedes suspender al último admin activo';
    return 'La cuenta ya estaba en ese estado';
  }
}
