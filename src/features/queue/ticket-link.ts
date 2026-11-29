import { isPickupOrder, isQueueTicket, pickupItems, type OrderSource, type PickupOrder } from "./model";

export function getTicketUrl(order: PickupOrder, source: OrderSource, liveId?: string | null) {
  const url = new URL("/ticket/", window.location.origin);
  url.searchParams.set("order", order.id);
  if (source === "browser") {
    const lines = pickupItems(order.items).map(({ name, quantity, size, unitPriceMinor }) => [name, quantity, size, unitPriceMinor]);
    const snapshot = { number: order.number, lines, status: order.status };
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
    const encoded = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    url.searchParams.set("preview", encoded);
    if (liveId) url.searchParams.set("live", liveId);
  }
  return url;
}

export function readTicketSnapshot(id: string, encoded: string | null): PickupOrder | null {
  if (!encoded || encoded.length > 3000) return null;
  try {
    const bytes = Uint8Array.from(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")), (character) => character.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    const items = Array.isArray(data.lines) ? data.lines.map((line: unknown) => {
      if (!Array.isArray(line) || line.length !== 4) return null;
      const [name, quantity, size, unitPriceMinor] = line;
      return { name, quantity, size: size === null ? undefined : size, unitPriceMinor: unitPriceMinor === null ? undefined : unitPriceMinor };
    }) : data.items;
    const ticket = { id, number: data.number, items, status: data.status, notes: "" };
    return isQueueTicket(ticket) && isPickupOrder(ticket) ? { ...ticket, items: pickupItems(ticket.items) } : null;
  } catch {
    return null;
  }
}
