import type { OrderRepository } from '../../application/orders/OrderRepository';
import type { Order } from '../../domain/orders/Order';
import { JsonFileDatabase } from './JsonFileDatabase';

export class JsonOrderRepository implements OrderRepository {
  constructor(private readonly database: JsonFileDatabase) {}

  save(order: Order): Promise<void> {
    return this.database.transaction((state) => {
      const index = state.orders.findIndex((item) => item.id === order.id);
      const copy = { ...order, lines: order.lines.map((line) => ({ ...line })) };
      if (index === -1) state.orders.push(copy);
      else state.orders[index] = copy;
      this.database.markDirty();
    });
  }

  findById(id: string): Promise<Order | null> {
    return this.database.transaction((state) => {
      const order = state.orders.find((item) => item.id === id);
      return order ? { ...order, lines: order.lines.map((line) => ({ ...line })) } : null;
    });
  }
}
