export type OrderStatus = 'created' | 'paid' | 'shipped' | 'cancelled';

export interface OrderLine {
  productId: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  customerId: string;
  lines: OrderLine[];
  status: OrderStatus;
  createdAt: string;
}

export function createOrder(input: {
  customerId: string;
  lines: OrderLine[];
}): Order {
  if (input.lines.length === 0) {
    throw new Error('Une commande doit contenir au moins une ligne.');
  }

  return {
    id: crypto.randomUUID(),
    customerId: input.customerId,
    lines: input.lines.map((line) => ({ ...line })),
    status: 'created',
    createdAt: new Date().toISOString(),
  };
}

export function orderTotalCents(order: Order): number {
  return order.lines.reduce((total, line) => total + line.quantity * line.unitPriceCents, 0);
}

export function changeOrderStatus(order: Order, next: OrderStatus): Order {
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    created: ['paid', 'cancelled'],
    paid: ['shipped', 'cancelled'],
    shipped: [],
    cancelled: [],
  };

  if (!allowed[order.status].includes(next)) {
    throw new Error(`Transition de commande invalide : ${order.status} -> ${next}.`);
  }

  return { ...order, status: next };
}
