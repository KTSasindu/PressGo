export function serviceSnapshot({ name, description, unitType, estimatedTime }) {
  return { name, description, unitType, estimatedTime };
}

// Keep the service shape used by existing web and mobile clients.
export function bookedOrder(order) {
  return {
    ...order,
    items: order.items.map(({ serviceSnapshot: snapshot, ...item }) => ({
      ...item,
      service: { ...item.service, ...snapshot, price: item.price },
    })),
  };
}
