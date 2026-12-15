import { Router } from 'express';
import { ChangeOrderStatus } from '../../../application/orders/ChangeOrderStatus';
import { CreateOrder } from '../../../application/orders/CreateOrder';
import type { OrderRepository } from '../../../application/orders/OrderRepository';
import { orderTotalCents, type OrderLine, type OrderStatus } from '../../../domain/orders/Order';

export function createOrdersRouter(repository: OrderRepository): Router {
  const router = Router();
  const createOrder = new CreateOrder(repository);
  const changeOrderStatus = new ChangeOrderStatus(repository);

  router.post('/', async (request, response) => {
    const { customerId, lines } = request.body ?? {};
    if (!isNonEmptyString(customerId) || !isValidLines(lines)) {
      response.status(400).json({
        error: 'customerId et au moins une ligne valide sont obligatoires.',
        lineFormat: { productId: 'string', quantity: 'integer > 0', unitPriceCents: 'integer >= 0' },
      });
      return;
    }
    const order = await createOrder.execute({ customerId, lines });
    response.status(201).json({ ...order, totalCents: orderTotalCents(order) });
  });

  router.get('/:id', async (request, response) => {
    const order = await repository.findById(request.params.id);
    if (!order) {
      response.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    response.json({ ...order, totalCents: orderTotalCents(order) });
  });

  router.post('/:id/:action', async (request, response) => {
    const actionToStatus: Record<string, OrderStatus | undefined> = {
      pay: 'paid',
      ship: 'shipped',
      cancel: 'cancelled',
    };
    const status = actionToStatus[request.params.action];
    if (!status) {
      response.status(404).json({ error: 'Action de commande inconnue.' });
      return;
    }

    try {
      const order = await changeOrderStatus.execute(request.params.id, status);
      if (!order) {
        response.status(404).json({ error: 'Commande introuvable.' });
        return;
      }
      response.json({ ...order, totalCents: orderTotalCents(order) });
    } catch (error) {
      response.status(409).json({
        error: error instanceof Error ? error.message : 'Transition de commande refusée.',
      });
    }
  });

  return router;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidLines(value: unknown): value is OrderLine[] {
  return Array.isArray(value)
    && value.length > 0
    && value.every((line) =>
      line !== null
      && typeof line === 'object'
      && isNonEmptyString((line as OrderLine).productId)
      && Number.isInteger((line as OrderLine).quantity)
      && (line as OrderLine).quantity > 0
      && Number.isInteger((line as OrderLine).unitPriceCents)
      && (line as OrderLine).unitPriceCents >= 0,
    );
}
