import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AdminUsersComponent } from './admin-users.component';
import { AdminProductsComponent } from './admin-products.component';
import { AdminAuditComponent } from './admin-audit.component';
import { AdminProduct, AdminService, AdminUser } from '../../services/admin.service';
import { ToastService } from '../../services/toast.service';

const user = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1', firstName: 'Ana', lastName: 'Quispe', email: 'ana@x.com', role: 'user', status: 'active',
  suspendedReason: null, createdAt: '2026-12-01T00:00:00Z', ...over,
});
const product = (over: Partial<AdminProduct> = {}): AdminProduct => ({
  id: 5, name: 'Tomate', price: '10.00', stock: 3, category: 'verduras', image: '', hidden: false,
  hiddenReason: null, seller: { id: 's1', businessName: 'Puesto 1' }, ...over,
});

function setup<T>(component: new () => T, admin: Partial<AdminService>) {
  const toast = jasmine.createSpyObj('ToastService', ['success', 'error']);
  TestBed.configureTestingModule({
    imports: [component as never, RouterTestingModule],
    providers: [{ provide: AdminService, useValue: admin }, { provide: ToastService, useValue: toast }],
  });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, toast };
}

async function typeReason(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }, el: HTMLElement, text: string) {
  fixture.detectChanges();
  await fixture.whenStable(); // ngModel writes its initial empty value asynchronously
  const input = el.querySelector<HTMLInputElement>('app-admin-reason input')!;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('admin pages (SPEC 20)', () => {
  describe('users', () => {
    it('lists users and asks for a reason before suspending', async () => {
      const setStatus = jasmine.createSpy().and.returnValue(of(user({ status: 'suspended' })));
      const { fixture, el, toast } = setup(AdminUsersComponent, {
        listUsers: () => of({ items: [user()], page: 1, pageSize: 20, total: 1 }),
        setUserStatus: setStatus,
      });
      expect(el.textContent).toContain('ana@x.com');

      (el.querySelector('#user-action-u1') as HTMLButtonElement).click();
      await typeReason(fixture, el, 'Estafas');
      const confirm = Array.from(el.querySelectorAll('app-admin-reason button')).find((b) => /Suspender cuenta/.test(b.textContent!)) as HTMLButtonElement;
      confirm.click();
      fixture.detectChanges();

      expect(setStatus).toHaveBeenCalledWith('u1', 'suspended', 'Estafas');
      expect(toast.success).toHaveBeenCalledWith('Cuenta suspendida');
      expect(el.textContent).toContain('Suspendido');
    });

    it('does not let the action run without a reason', async () => {
      const setStatus = jasmine.createSpy();
      const { fixture, el } = setup(AdminUsersComponent, {
        listUsers: () => of({ items: [user()], page: 1, pageSize: 20, total: 1 }),
        setUserStatus: setStatus,
      });
      (el.querySelector('#user-action-u1') as HTMLButtonElement).click();
      await typeReason(fixture, el, '   ');

      const confirm = Array.from(el.querySelectorAll('app-admin-reason button')).find((b) => /Suspender cuenta/.test(b.textContent!)) as HTMLButtonElement;
      expect(confirm.disabled).toBeTrue();
      expect(setStatus).not.toHaveBeenCalled();
    });

    it('explains the last-admin protection', async () => {
      const { fixture, el, toast } = setup(AdminUsersComponent, {
        listUsers: () => of({ items: [user({ role: 'admin' })], page: 1, pageSize: 20, total: 1 }),
        setUserStatus: () => throwError(() => ({ status: 409, error: { message: 'You cannot suspend the last active admin' } })),
      });
      (el.querySelector('#user-action-u1') as HTMLButtonElement).click();
      await typeReason(fixture, el, 'x');
      (Array.from(el.querySelectorAll('app-admin-reason button')).find((b) => /Suspender cuenta/.test(b.textContent!)) as HTMLButtonElement).click();

      expect(toast.error).toHaveBeenCalledWith('No puedes suspender al último admin activo');
    });

    it('shows the error state with a retry', () => {
      const { el } = setup(AdminUsersComponent, { listUsers: () => throwError(() => new Error('x')) });
      expect(el.textContent).toContain('No pudimos cargar los usuarios');
    });
  });

  describe('products', () => {
    it('hides a product with a reason', async () => {
      const hide = jasmine.createSpy().and.returnValue(of(product({ hidden: true, hiddenReason: 'Foto' })));
      const { fixture, el, toast } = setup(AdminProductsComponent, {
        listProducts: () => of({ items: [product()], page: 1, pageSize: 20, total: 1 }),
        setProductHidden: hide,
      });
      (el.querySelector('#product-action-5') as HTMLButtonElement).click();
      await typeReason(fixture, el, 'Foto');
      (Array.from(el.querySelectorAll('app-admin-reason button')).find((b) => /Ocultar producto/.test(b.textContent!)) as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(hide).toHaveBeenCalledWith(5, true, 'Foto');
      expect(toast.success).toHaveBeenCalledWith('Producto oculto');
      expect(el.textContent).toContain('Oculto');
      expect(el.textContent).toContain('Foto');
    });

    it('offers to show a hidden one', () => {
      const { el } = setup(AdminProductsComponent, {
        listProducts: () => of({ items: [product({ hidden: true, hiddenReason: 'x' })], page: 1, pageSize: 20, total: 1 }),
      });
      expect((el.querySelector('#product-action-5') as HTMLElement).textContent!.trim()).toBe('Mostrar');
    });
  });

  describe('audit', () => {
    it('lists who did what and why', () => {
      const { el } = setup(AdminAuditComponent, {
        audit: () => of({
          items: [{ id: 1, adminId: 'a', admin: { name: 'Ana Admin', email: 'a@x.com' }, action: 'product:hide' as const, targetType: 'product', targetId: '5', reason: 'Foto', createdAt: '2026-12-08T10:00:00Z' }],
          page: 1, pageSize: 20, total: 1,
        }),
      });
      const text = el.querySelector('#audit-table')!.textContent!;
      expect(text).toContain('Ana Admin');
      expect(text).toContain('Ocultó un producto');
      expect(text).toContain('product 5');
      expect(text).toContain('Foto');
    });

    it('shows the empty state', () => {
      const { el } = setup(AdminAuditComponent, { audit: () => of({ items: [], page: 1, pageSize: 20, total: 0 }) });
      expect(el.textContent).toContain('Aún no hay acciones');
    });
  });
});
