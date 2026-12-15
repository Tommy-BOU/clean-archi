import { changeOrderStatus, type Order, type OrderStatus } from '../../domain/orders/Order';
import type { OrderRepository } from './OrderRepository';

export class ChangeOrderStatus {
  constructor(private readonly repository: OrderRepository) {}

  async execute(id: string, status: OrderStatus): Promise<Order | null> {
    const order = await this.repository.findById(id);
    if (!order) return null;
    const updated = changeOrderStatus(order, status);
    await this.repository.save(updated);
    return updated;
  }
}
