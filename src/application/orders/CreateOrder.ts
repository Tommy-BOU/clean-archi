import { createOrder, type Order, type OrderLine } from '../../domain/orders/Order';
import type { OrderRepository } from './OrderRepository';

export class CreateOrder {
  constructor(private readonly repository: OrderRepository) {}

  async execute(input: { customerId: string; lines: OrderLine[] }): Promise<Order> {
    const order = createOrder(input);
    await this.repository.save(order);
    return order;
  }
}
