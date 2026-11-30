import { isOrderId, isTicketStatus, pickupItems, ticketStatusEndpoint, type PickupOrder, type TicketStatus } from "./model";
import { isVersionedOrderItems } from "./ticket-rules.mjs";

function postTicketRequest(body: Record<string, unknown>, secret?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (secret) headers.set("Authorization", `Bearer ${secret}`);
  return fetch(ticketStatusEndpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

export async function readTicketStatus(orderId: string, id: string) {
  const response = await fetch(`${ticketStatusEndpoint}?order=${orderId}&id=${id}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("The live ticket status is unavailable.");

  const { status, orderItems } = await response.json();
  if (!isTicketStatus(status)) throw new Error("The live ticket status is invalid.");
  return { status, orderItems: isVersionedOrderItems(orderItems) ? orderItems : undefined };
}

export async function publishTicketStatus(orderId: string, secret: string, status: TicketStatus, options: {
  allowPreview?: boolean;
  scanId?: string;
  order?: PickupOrder;
  notify?: boolean;
} = {}) {
  const { allowPreview, scanId, order, notify } = options;
  const orderItems = order ? { revision: order.revision ?? 0, items: pickupItems(order.items) } : undefined;
  const response = await postTicketRequest({ orderId, status, scanId, orderItems, notify }, secret);
  if (response.status === 404 && allowPreview) return null;
  if (!response.ok) throw new Error("The live ticket status couldn’t be saved.");

  const { id } = await response.json();
  if (!isOrderId(id)) throw new Error("The live ticket link is invalid.");
  return id;
}

export async function readPickupPushKey() {
  const response = await fetch(`${ticketStatusEndpoint}?push=1`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const { publicKey } = await response.json();
  return typeof publicKey === "string" && /^[\w-]{87}$/.test(publicKey) ? publicKey : null;
}

export async function subscribePickupPush(orderId: string, liveId: string, scanId: string, preview: string, subscription: PushSubscription) {
  const response = await postTicketRequest({ action: "subscribe-pickup", orderId, liveId, scanId, preview, subscription });
  if (response.status === 409) throw new Error("This pickup ticket is no longer accepting notification sign-ups.");
  if (response.status === 404) throw new Error("Ask staff to show a fresh QR for this order and try again.");
  if (!response.ok) throw new Error("Couldn’t enable pickup notifications. Please try again.");
}

export async function prepareSharedPickupQr(orderId: string, scanId: string) {
  const response = await postTicketRequest({ action: "prepare-qr", orderId, scanId });
  return response.ok;
}

export async function reportPickupTicketOpened(orderId: string, scanId: string, liveId?: string) {
  const response = await postTicketRequest({ action: "qr-opened", orderId, scanId, liveId });
  if (!response.ok && response.status !== 404) throw new Error("Couldn’t confirm that the ticket was opened.");
}

export async function isPickupTicketOpened(orderId: string, scanId: string, liveId?: string) {
  const params = new URLSearchParams({ order: orderId, scan: scanId });
  if (liveId) params.set("id", liveId);
  const response = await fetch(`${ticketStatusEndpoint}?${params}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const { opened } = await response.json();
  return opened === true;
}
