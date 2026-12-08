import { describeNotification, timeAgo } from './notification-text';

const d = (type: string, payload: Record<string, unknown>) => describeNotification({ type, payload });

describe('describeNotification (SPEC 17)', () => {
  it('order:new says who bought and leads to the seller orders', () => {
    expect(d('order:new', { orderId: 12, buyerName: 'Ana' })).toEqual({ icon: 'order', text: 'Nuevo pedido #12 de Ana', link: '/dashboard/orders' });
    expect(d('order:new', { orderId: 12 }).text).toBe('Nuevo pedido #12');
  });

  it('order:status speaks to the buyer by default and to the seller when addressed to them', () => {
    expect(d('order:status', { orderId: 12, status: 'shipped' })).toEqual({ icon: 'order', text: 'Tu pedido #12 está en camino', link: '/orders' });
    expect(d('order:status', { orderId: 12, status: 'cancelled', reason: 'Sin stock', audience: 'buyer' }).text).toBe('Tu pedido #12 fue cancelado: Sin stock');
    expect(d('order:status', { orderId: 12, status: 'cancelled', audience: 'seller' })).toEqual({ icon: 'order', text: 'El pedido #12 pasó a cancelado', link: '/dashboard/orders' });
  });

  it('stock:low gives the useful number', () => {
    expect(d('stock:low', { name: 'Frutilla', stock: 3 })).toEqual({ icon: 'stock', text: 'Quedan 3 unidades de Frutilla', link: '/dashboard/inventory' });
    expect(d('stock:low', { name: 'Frutilla', stock: 1 }).text).toBe('Queda 1 unidad de Frutilla');
    expect(d('stock:low', { name: 'Frutilla', stock: 0 }).text).toBe('Se agotó Frutilla');
  });

  it('review:new names the stars and links to the product', () => {
    expect(d('review:new', { productId: 7, name: 'Papa nativa', rating: 5 })).toEqual({ icon: 'review', text: 'Nueva reseña de 5 estrellas en Papa nativa', link: '/product/7' });
    expect(d('review:new', { productId: 7, name: 'Papa nativa', rating: 1 }).text).toContain('1 estrella en');
  });

  it('payment notifications lead to the right place', () => {
    expect(d('payment:proof', { orderId: 3 }).link).toBe('/dashboard/orders');
    expect(d('payment:confirmed', { orderId: 3 }).text).toBe('Se confirmó el pago de tu pedido #3');
    expect(d('payment:rejected', { orderId: 3, reason: 'Borroso' })).toEqual({ icon: 'payment', text: 'Rechazaron el comprobante del pedido #3: Borroso', link: '/orders/3/pay' });
  });

  it('tells the seller a product was hidden, with the reason, and when it is back', () => {
    expect(d('product:hidden', { name: 'Tomate', reason: 'Foto inapropiada' })).toEqual({
      icon: 'info', text: 'Tomate se ocultó: Foto inapropiada', link: '/dashboard/products',
    });
    expect(d('product:shown', { name: 'Tomate' }).text).toBe('Tomate vuelve a estar visible');
  });

  it('an unknown type or an incomplete payload shows a generic text without breaking', () => {
    expect(d('algo:nuevo', { x: 1 })).toEqual({ icon: 'info', text: 'Tienes un aviso nuevo', link: null });
    expect(d('review:new', {}).link).toBeNull();
    expect(() => describeNotification({ type: 'order:new', payload: null as any })).not.toThrow();
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it('says ahora, minutes, hours and days', () => {
    expect(timeAgo(ago(20_000), now)).toBe('ahora');
    expect(timeAgo(ago(5 * 60_000), now)).toBe('hace 5 min');
    expect(timeAgo(ago(3 * 3_600_000), now)).toBe('hace 3 h');
    expect(timeAgo(ago(2 * 86_400_000), now)).toBe('hace 2 d');
  });

  it('never goes negative and survives a bad date', () => {
    expect(timeAgo(new Date(now.getTime() + 60_000).toISOString(), now)).toBe('ahora');
    expect(timeAgo('no es fecha', now)).toBe('');
  });
});
