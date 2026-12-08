import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { SellerSalesComponent } from './seller-sales.component';
import { SalesSummary, SellerService } from '../../services/seller.service';

const base = (over: Partial<SalesSummary> = {}): SalesSummary => ({
  range: { from: null, to: null },
  total: '112.00',
  ordersCount: 4,
  unitsSold: 8,
  ordersByStatus: { pending: 0, paid: 0, confirmed: 1, shipped: 0, delivered: 3, cancelled: 0 },
  topProducts: [{ productId: 1, name: 'Tomate', units: 8, revenue: '112.00' }],
  series: {
    bucket: 'day',
    points: [
      { start: '2026-12-06', total: '12.00', orders: 1 },
      { start: '2026-12-07', total: '100.00', orders: 3 },
    ],
  },
  previous: { total: '100.00', ordersCount: 5, unitsSold: 8 },
  ...over,
});

function setup(getSales: jasmine.Spy) {
  TestBed.configureTestingModule({
    imports: [SellerSalesComponent, RouterTestingModule],
    providers: [{ provide: SellerService, useValue: { getSales } }],
  });
  const fixture = TestBed.createComponent(SellerSalesComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('SellerSalesComponent (chart and comparison)', () => {
  it('asks for a full range with the time zone, and shows the comparison', () => {
    const getSales = jasmine.createSpy().and.returnValue(of(base()));
    const { el } = setup(getSales);

    const args = getSales.calls.mostRecent().args[0];
    expect(args.from instanceof Date && args.to instanceof Date).toBeTrue();
    expect(args.tz).toBeTruthy();
    const deltas = Array.from(el.querySelectorAll('[data-testid="sales-delta"]')).map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(deltas[0]).toBe('↑ +12 % vs. los 30 días anteriores');
    expect(deltas[1]).toBe('↓ −20 % vs. los 30 días anteriores');
    expect(deltas[2]).toBe('0 % vs. los 30 días anteriores');
  });

  it('draws the chart with a text alternative and one best bar', () => {
    const { el } = setup(jasmine.createSpy().and.returnValue(of(base())));

    const svg = el.querySelector('svg[role="img"]')!;
    expect(svg.getAttribute('aria-label')).toContain('Mejor momento: 7 dic con Bs 100,00');
    expect(el.querySelectorAll('rect[data-best="true"]').length).toBe(1);
  });

  it('shows no percentage without a comparison (all time)', () => {
    const { el } = setup(jasmine.createSpy().and.returnValue(of(base({ previous: null }))));
    expect(el.querySelectorAll('[data-testid="sales-delta"]').length).toBe(0);
  });

  it('shows no percentage when the previous period was zero', () => {
    const zero = setup(jasmine.createSpy().and.returnValue(of(base({ previous: { total: '0.00', ordersCount: 0, unitsSold: 0 } }))));
    expect(zero.el.querySelectorAll('[data-testid="sales-delta"]').length).toBe(0);
  });

  it('shows the error state and retries', () => {
    const getSales = jasmine.createSpy().and.returnValues(throwError(() => new Error('x')), of(base()));
    const { fixture, el } = setup(getSales);
    expect(el.textContent).toContain('No pudimos cargar tus ventas');

    (el.querySelector('#sales-retry') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('#sales-total')).not.toBeNull();
  });

  it('shows the empty state without sales', () => {
    const empty = base({ ordersCount: 0, topProducts: [], series: { bucket: 'day', points: [] } });
    const { el } = setup(jasmine.createSpy().and.returnValue(of(empty)));
    expect(el.querySelector('#sales-empty')).not.toBeNull();
  });
});
