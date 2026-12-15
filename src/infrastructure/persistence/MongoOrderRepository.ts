import type { OrderRepository } from '../../application/orders/OrderRepository';
import type { Order } from '../../domain/orders/Order';
import { MongoDatabase } from './MongoDatabase';

export class MongoOrderRepository implements OrderRepository {
  constructor(private readonly database: MongoDatabase) {}
  async save(order: Order): Promise<void> {
    await this.database.orders.replaceOne({ id: order.id }, order, { upsert: true });
  }
  async findById(id: string): Promise<Order | null> {
    return this.database.orders.findOne({ id }, { projection: { _id: 0 } }) as Promise<Order | null>;
  }
}
