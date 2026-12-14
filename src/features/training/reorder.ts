export type Direction = -1 | 1;
/** Un pas (▲ ▼) ou une position cible (1 = premier). */
export type Move = { id: string; direction: Direction } | { id: string; position: number };

/** Nouvel ordre après un déplacement ; inchangé si la cible sort de la liste. */
export function reorder(order: string[], change: Move): string[] {
  const from = order.indexOf(change.id);
  const to = "position" in change ? change.position - 1 : from + change.direction;
  if (from < 0 || to < 0 || to >= order.length || to === from) return order;
  const id = change.id;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
