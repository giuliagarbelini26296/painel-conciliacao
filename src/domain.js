function reconcile(orders, payments) {
  const paidByOrder = new Map();
  for (const payment of payments) {
    const previous = paidByOrder.get(payment.orderId) ?? 0;
    paidByOrder.set(payment.orderId, previous + payment.amount);
  }

  const summary = { matched: 0, missing: 0, divergent: 0 };
  const rows = orders.map((order) => {
    const paid = paidByOrder.get(order.orderId) ?? null;
    const difference = (paid ?? 0) - order.amount;
    let status = 'matched';
    if (paid === null) status = 'missing';
    else if (difference !== 0) status = 'divergent';

    summary[status]++;
    return { ...order, paid, difference, status };
  });

  return { summary, rows };
}

module.exports = { reconcile };
