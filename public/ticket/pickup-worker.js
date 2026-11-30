self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let pickup;
  try {
    pickup = event.data?.json();
  } catch {
    return;
  }
  if (!pickup || !/^[a-f0-9]{32}$/.test(pickup.orderId) ||
      typeof pickup.ticket !== "string" || !pickup.ticket.startsWith("/ticket/?")) return;
  event.waitUntil(self.registration.showNotification("Your order is ready", {
    body: "Show your pickup ticket at the counter.",
    tag: `pickup-${pickup.orderId}`,
    data: { ticket: pickup.ticket },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const ticket = event.notification.data?.ticket;
  if (typeof ticket !== "string" || !ticket.startsWith("/ticket/?")) return;
  event.waitUntil(self.clients.openWindow(ticket));
});
