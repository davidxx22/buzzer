"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CoffeeShopLogo } from "@/components/brand-marks";
import { formatPrice } from "@/features/menu/model";
import { isOrderId, isPickupOrder, orderItemPrice, priceSummary, statusLabels, ticketStatuses, type OrderItem, type PickupOrder, type TicketStatus } from "./model";
import { QueueError } from "./queue-feedback";
import { readTicketSnapshot } from "./ticket-link";
import { readTicketStatus, reportPickupTicketOpened } from "./ticket-status";
import { useQueue } from "./use-queue";

function TicketShell({ children, tone }: { children: ReactNode; tone?: TicketStatus }) {
  return (
    <div className="pickup-ticket-frame mx-auto max-w-lg sm:px-4 sm:py-12">
      <article className="ticket-paper ticket-edge pickup-ticket-paper flex flex-col" data-tone={tone}>
        {children}
      </article>
    </div>
  );
}

function TicketHeader({ status }: { status?: string }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-current/20 pb-4">
      <div className="flex min-w-0 items-center gap-2">
        <div className="shrink-0 rounded-lg bg-[var(--paper-white)]"><CoffeeShopLogo /></div>
        <p className="text-sm font-semibold">Pickup ticket</p>
      </div>
      {status && (
        <p role="status" aria-atomic="true" className="rounded-md border border-current/40 px-2.5 py-1.5 text-end text-xs font-semibold">
          {status}
        </p>
      )}
    </header>
  );
}

function TicketReceipt({ items }: { items: OrderItem[] }) {
  const { totalMinor, hasPrices, complete } = priceSummary(items);
  return (
    <table aria-label="Order items" className="pickup-receipt w-full table-fixed border-collapse text-sm">
      <colgroup>
        <col />
        <col className="w-11" />
        <col className="w-[min(8rem,42%)]" />
      </colgroup>
      <thead className="border-b border-current/20 text-xs">
        <tr>
          <th scope="col" className="pb-2 text-start font-semibold">Item</th>
          <th scope="col" className="pb-2 text-center font-semibold">Qty</th>
          <th scope="col" className="pb-2 text-end font-semibold">Amount</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => {
          const unitPrice = orderItemPrice(item);
          return (
            <tr key={index}>
              <th scope="row" className="py-2.5 pe-2 text-start align-top font-medium [overflow-wrap:anywhere]">
                {item.name}
                {item.size && <span className="mt-0.5 block text-xs font-normal">{item.size}</span>}
              </th>
              <td className="py-2.5 text-center align-top tabular-nums">{item.quantity}</td>
              <td className="py-2.5 text-end align-top tabular-nums">
                {unitPrice === undefined ? <span aria-label="Price unavailable">—</span> : formatPrice(unitPrice * item.quantity)}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot className="border-t border-current/30 font-semibold">
        <tr>
          <th scope="row" colSpan={2} className="pt-3 text-start">
            {hasPrices && !complete ? "Priced items subtotal" : "Total"}
          </th>
          <td className="pt-3 text-end tabular-nums min-[360px]:text-base">
            {hasPrices ? formatPrice(totalMinor) : <span aria-label="Total unavailable">—</span>}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

export function TicketLoading() {
  return (
    <TicketShell>
      <div className="pickup-ticket-content px-6 pb-6 sm:px-8">
        <TicketHeader />
        <p role="status" className="mt-6">Loading your ticket…</p>
      </div>
    </TicketShell>
  );
}

function TicketUnavailable() {
  return (
    <TicketShell>
      <div className="pickup-ticket-content px-6 pb-6 sm:px-8">
        <TicketHeader />
        <h1 className="mt-6 font-display text-4xl leading-none font-semibold">Pickup ticket unavailable</h1>
        <p className="mt-3 leading-6">Ask the cashier to show the QR for your order again.</p>
      </div>
    </TicketShell>
  );
}

export function PickupTicket() {
  const params = useSearchParams();
  const id = params.get("order");
  if (!isOrderId(id)) return <TicketUnavailable />;

  const liveId = params.get("live");
  const scanId = params.get("scan");
  return (
    <OrderTicket
      key={id}
      id={id}
      snapshot={params.get("preview")}
      liveId={isOrderId(liveId) ? liveId : undefined}
      scanId={isOrderId(scanId) ? scanId : undefined}
    />
  );
}

function OrderTicket({ id, snapshot, liveId, scanId }: {
  id: string;
  snapshot: string | null;
  liveId?: string;
  scanId?: string;
}) {
  const { state, refresh } = useQueue(id);

  if (state.kind === "loading") return <TicketLoading />;
  if (state.kind === "error") {
    return <div className="mx-auto max-w-lg px-4 py-6 sm:py-12"><QueueError onRetry={refresh} /></div>;
  }

  const saved = state.tickets.find(isPickupOrder);
  if (saved) {
    const canReport = state.source === "shared" || Boolean(liveId);
    return <TicketDetails order={saved} connection="live" liveId={liveId} scanId={canReport ? scanId : undefined} />;
  }

  const order = state.source === "browser" ? readTicketSnapshot(id, snapshot) : null;
  if (!order) return <TicketUnavailable />;

  return liveId
    ? <HostedTicket key={liveId} order={order} liveId={liveId} scanId={scanId} />
    : <TicketDetails order={order} connection="snapshot" />;
}

type TicketConnection = "live" | "snapshot" | "connecting" | "unavailable";

function HostedTicket({ order, liveId, scanId }: { order: PickupOrder; liveId: string; scanId?: string }) {
  const [result, setResult] = useState<{ status: TicketStatus; connection: TicketConnection; orderItems?: { revision: number; items: OrderItem[] } }>({
    status: order.status,
    connection: "connecting",
  });

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let collected = false;
    async function poll() {
      if (!active || document.hidden || inFlight || collected) return;
      inFlight = true;
      try {
        const { status, orderItems } = await readTicketStatus(order.id, liveId);
        if (!active) return;
        collected = status === "collected";
        setResult((previous) => ({
          status: ticketStatuses.indexOf(status) >= ticketStatuses.indexOf(previous.status) ? status : previous.status,
          orderItems: orderItems && orderItems.revision >= (previous.orderItems?.revision ?? -1) ? orderItems : previous.orderItems,
          connection: "live",
        }));
      } catch {
        if (active) setResult((previous) => ({ ...previous, connection: "unavailable" }));
      } finally {
        inFlight = false;
      }
    }

    void poll();
    const interval = window.setInterval(poll, 2500);
    document.addEventListener("visibilitychange", poll);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [liveId, order.id]);

  return <TicketDetails order={{ ...order, items: result.orderItems?.items ?? order.items, status: result.status }} connection={result.connection} liveId={liveId} scanId={scanId} />;
}

function TicketDetails({ order, connection, liveId, scanId }: {
  order: PickupOrder;
  connection: TicketConnection;
  liveId?: string;
  scanId?: string;
}) {
  useEffect(() => {
    if (!scanId || connection !== "live") return;
    const confirmationId = scanId;

    let active = true;
    let reporting = false;
    let reported = false;
    let attempts = 0;
    let retry: number;

    async function report() {
      if (!active || reporting || reported || document.visibilityState !== "visible" || attempts >= 3) return;

      reporting = true;
      attempts += 1;
      try {
        await reportPickupTicketOpened(order.id, confirmationId, liveId);
        reported = true;
      } catch {
        if (active && attempts < 3) retry = window.setTimeout(report, 1500);
      } finally {
        reporting = false;
      }
    }

    void report();
    document.addEventListener("visibilitychange", report);
    return () => {
      active = false;
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", report);
    };
  }, [connection, liveId, order.id, scanId]);

  const number = String(order.number).padStart(2, "0");
  const statusLabel = order.status === "ready" ? "Ready for pickup" : statusLabels[order.status];
  const headerStatus = connection === "live" ? statusLabel
    : connection === "connecting" ? "Checking status…" : `Last known · ${statusLabel}`;
  const showAlert = order.status === "ready" && connection === "live";

  let instructionTitle = "Keep this ticket open";
  let instruction = "A simulated pickup alert will appear here when your order is ready.";
  if (connection === "snapshot" || connection === "unavailable") {
    instructionTitle = connection === "snapshot" ? "Ticket snapshot" : "Live updates unavailable";
    instruction = "Ask staff to show the QR again for live updates.";
  } else if (connection === "connecting") {
    instructionTitle = "Checking your order";
    instruction = "Keep this ticket open while we check the pickup status.";
  } else if (showAlert) {
    instructionTitle = "Show this ticket at the pickup counter";
    instruction = "Simulated pickup alert";
  } else if (order.status === "collected") {
    instructionTitle = "Order picked up";
    instruction = "This ticket has been marked collected.";
  }

  return (
    <TicketShell tone={connection === "live" ? order.status : "waiting"}>
      <div className="pickup-ticket-content flex-1 px-6 pb-8 sm:px-8">
        <TicketHeader status={headerStatus} />
        <h1 className="mx-auto my-6 grid w-fit min-w-36 max-w-full justify-items-center gap-1 rounded-xl bg-paper-ink px-6 pt-3 pb-4 text-center text-[var(--paper-light-ink)] sm:my-8">
          <span className="text-sm font-semibold">No.</span>
          <span className="font-display text-[clamp(4.5rem,20vw,7rem)] leading-[0.86] font-semibold tabular-nums [overflow-wrap:anywhere]">{number}</span>
        </h1>
        <TicketReceipt items={order.items} />
      </div>
      <footer className="ticket-seam pickup-ticket-stub grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-4 px-6 pt-5 sm:px-8 sm:pt-6">
        <span aria-hidden="true" className="justify-self-center font-display text-[clamp(2.5rem,11vw,3.75rem)] leading-none font-semibold tabular-nums [writing-mode:vertical-rl] rotate-180">
          {number}
        </span>
        <div className="border-s border-current/20 ps-4" role={showAlert ? "alert" : undefined}>
          <p className="text-base leading-snug font-semibold">{instructionTitle}</p>
          <p className="mt-1 text-sm leading-relaxed">{instruction}</p>
        </div>
      </footer>
    </TicketShell>
  );
}
