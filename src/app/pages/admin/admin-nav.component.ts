import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-admin-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Administración" class="flex flex-wrap gap-2 mb-6">
      <a routerLink="/admin/sellers" routerLinkActive="is-active" class="ui-chip">Vendedores</a>
      <a routerLink="/admin/users" routerLinkActive="is-active" class="ui-chip">Usuarios</a>
      <a routerLink="/admin/products" routerLinkActive="is-active" class="ui-chip">Productos</a>
      <a routerLink="/admin/audit" routerLinkActive="is-active" class="ui-chip">Registro</a>
    </nav>
  `,
})
export class AdminNavComponent {}
