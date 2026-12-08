/** Texts, icons and links of each notification type, in one place (SPEC 17) */

export interface AppNotification {
  id: number;
  type: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export type NotificationIcon = 'order' | 'stock' | 'review' | 'payment' | 'info';

export interface NotificationView {
  icon: NotificationIcon;
  text: string;
  /** Where opening it leads; null when the payload does not say (old notifications) */
  link: string | null;
}

const STATUS_PHRASE: Record<string, string> = {
  pending: 'está pendiente',
  paid: 'está pagado',
  confirmed: 'fue confirmado',
  shipped: 'está en camino',
  delivered: 'fue entregado',
  cancelled: 'fue cancelado',
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'pendiente',
  paid: 'pagado',
  confirmed: 'confirmado',
  shipped: 'en camino',
  delivered: 'entregado',
  cancelled: 'cancelado',
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function describeNotification(n: Pick<AppNotification, 'type' | 'payload'>): NotificationView {
  const p = n.payload ?? {};
  const orderId = num(p['orderId']);
  const order = orderId !== null ? `#${orderId}` : '';

  switch (n.type) {
    case 'order:new': {
      const buyer = str(p['buyerName']);
      return {
        icon: 'order',
        text: `Nuevo pedido ${order}${buyer ? ` de ${buyer}` : ''}`.replace(/\s+/g, ' ').trim(),
        link: '/dashboard/orders',
      };
    }
    case 'order:status': {
      const status = str(p['status']) ?? '';
      const reason = str(p['reason']);
      if (p['audience'] === 'seller') {
        return {
          icon: 'order',
          text: `El pedido ${order} pasó a ${STATUS_LABEL[status] ?? status}`.replace(/\s+/g, ' ').trim(),
          link: '/dashboard/orders',
        };
      }
      const phrase = STATUS_PHRASE[status] ?? `cambió a ${status}`;
      return {
        icon: 'order',
        text: `Tu pedido ${order} ${phrase}${reason ? `: ${reason}` : ''}`.replace(/\s+/g, ' ').trim(),
        link: '/orders',
      };
    }
    case 'stock:low': {
      const name = str(p['name']) ?? 'un producto';
      const stock = num(p['stock']);
      const text =
        stock === 0
          ? `Se agotó ${name}`
          : stock === 1
            ? `Queda 1 unidad de ${name}`
            : stock !== null
              ? `Quedan ${stock} unidades de ${name}`
              : `Poco stock de ${name}`;
      return { icon: 'stock', text, link: '/dashboard/inventory' };
    }
    case 'review:new': {
      const name = str(p['name']) ?? 'un producto';
      const rating = num(p['rating']);
      const productId = num(p['productId']);
      return {
        icon: 'review',
        text: `Nueva reseña${rating !== null ? ` de ${rating} ${rating === 1 ? 'estrella' : 'estrellas'}` : ''} en ${name}`,
        link: productId !== null ? `/product/${productId}` : null,
      };
    }
    case 'product:hidden': {
      const name = str(p['name']) ?? 'Un producto';
      const reason = str(p['reason']);
      return { icon: 'info', text: `${name} se ocultó${reason ? `: ${reason}` : ''}`, link: '/dashboard/products' };
    }
    case 'product:shown': {
      const name = str(p['name']) ?? 'Un producto';
      return { icon: 'info', text: `${name} vuelve a estar visible`, link: '/dashboard/products' };
    }
    case 'payment:proof':
      return { icon: 'payment', text: `El comprador subió el comprobante del pedido ${order}`.trim(), link: '/dashboard/orders' };
    case 'payment:confirmed':
      return { icon: 'payment', text: `Se confirmó el pago de tu pedido ${order}`.trim(), link: '/orders' };
    case 'payment:rejected': {
      const reason = str(p['reason']);
      return {
        icon: 'payment',
        text: `Rechazaron el comprobante del pedido ${order}${reason ? `: ${reason}` : ''}`.replace(/\s+/g, ' ').trim(),
        link: orderId !== null ? `/orders/${orderId}/pay` : '/orders',
      };
    }
    default:
      // A type this version does not know must not break the list
      return { icon: 'info', text: 'Tienes un aviso nuevo', link: null };
  }
}

/** "ahora", "hace 5 min", "hace 2 h", "hace 3 d", then the date */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (seconds < 60) return 'ahora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} d`;
  return new Date(iso).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
}
