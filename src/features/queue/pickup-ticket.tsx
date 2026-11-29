"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CoffeeShopLogo } from "@/components/brand-marks";
import { Button } from "@/components/ui/button";
import { isOrderId, isPickupOrder, statusLabels, ticketStatuses, type OrderItem, type PickupOrder, type TicketStatus } from "./model";
import { QueueError } from "./queue-feedback";
import { readTicketSnapshot } from "./ticket-link";
import { readTicketStatus, reportPickupTicketOpened } from "./ticket-status";
import { useQueue } from "./use-queue";

function TicketShell({ children, tone = "waiting" }: { children: ReactNode; tone?: TicketStatus }) {
  return (
    <div className="pickup-ticket-frame mx-auto max-w-lg sm:px-4 sm:py-12">
      <article className="ticket-paper ticket-edge pickup-ticket-paper flex flex-col" data-tone={tone}>
        {children}
      </article>
    </div>
  );
}

const statusDotClasses: Record<TicketStatus, string> = {
  waiting: "bg-[#a4161a]",
  ready: "bg-[#052e16] ring-1 ring-[#daf5e6]",
  collected: "bg-[#343139]",
};

function TicketHeader({ status, tone }: { status?: string; tone?: TicketStatus }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <div className="shrink-0"><CoffeeShopLogo compact /></div>
        <p className="text-sm font-semibold">Cafe</p>
      </div>
      {status && (
        <p role="status" aria-atomic="true" className="flex items-center justify-end gap-1.5 text-end text-xs font-semibold">
          {tone && <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${statusDotClasses[tone]}`} />}
          <span>{status}</span>
        </p>
      )}
    </header>
  );
}

const standardSizes = new Map([
  ["extra small", "XS"], ["small", "S"], ["medium", "M"], ["large", "L"],
  ["extra large", "XL"], ["regular", "R"],
]);

function sizeAbbreviation(size: string) {
  const words = size.trim().split(/[\s-]+/).filter(Boolean);
  const name = words.join(" ").toLowerCase();
  return standardSizes.get(name) ?? (words.length > 1
    ? words.map((word) => Array.from(word)[0]).join("").toUpperCase()
    : Array.from(words[0] ?? "").slice(0, 3).join("").toUpperCase());
}

function TicketReceipt({ items }: { items: OrderItem[] }) {
  return (
    <table aria-label="Order items" className="mx-auto w-full max-w-72 table-fixed border-collapse text-sm">
      <colgroup>
        <col />
        <col className="w-12" />
        <col className="w-10" />
      </colgroup>
      <thead className="sr-only">
        <tr>
          <th scope="col">Item</th>
          <th scope="col">Size</th>
          <th scope="col">Quantity</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={index}>
            <th scope="row" className="py-1 pe-2 text-start align-top font-medium [overflow-wrap:anywhere]">{item.name}</th>
            <td className="py-1 text-center align-top [overflow-wrap:anywhere]">
              {item.size && (
                <>
                  <abbr aria-hidden="true" title={item.size} className="no-underline">{sizeAbbreviation(item.size)}</abbr>
                  <span className="sr-only">{item.size}</span>
                </>
              )}
            </td>
            <td className="py-1 text-end align-top tabular-nums">{item.quantity}</td>
          </tr>
        ))}
      </tbody>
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
  const ready = order.status === "ready" && connection === "live";
  const [acknowledged, setAcknowledged] = useState(false);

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

  if (ready) {
    return (
      <TicketShell tone="ready">
        <div className="pickup-ticket-content flex flex-1 flex-col px-6 sm:px-8">
          <TicketHeader status={statusLabel} tone="ready" />
          <div className="mt-8 sm:mt-10">
            <h1 className="max-w-[9ch] font-display text-[clamp(3.5rem,14vw,5.5rem)] leading-[0.9] font-bold">
              Your order is ready.
            </h1>
            <p className="mt-4 text-base leading-snug font-semibold sm:text-lg">Please pick it up at the counter</p>
            <p className="mt-2 text-sm font-medium tabular-nums">Ticket {number}</p>
          </div>
          <div className="mt-5 [&_table]:ms-0">
            <TicketReceipt items={order.items} />
          </div>
          <div className="pickup-ticket-stub mt-auto pt-6">
            <Button
              type="button"
              size="large"
              aria-disabled={acknowledged}
              className="w-full bg-[var(--paper-light-ink)] text-paper-ink hover:bg-paper-cream aria-disabled:cursor-default aria-disabled:hover:bg-[var(--paper-light-ink)]"
              onClick={() => {
                if (!acknowledged) setAcknowledged(true);
              }}
            >
              {acknowledged ? "On my way" : "I’m coming"}
            </Button>
            <span role="status" className="sr-only">{acknowledged ? "Pickup acknowledged." : ""}</span>
          </div>
        </div>
      </TicketShell>
    );
  }

  let instructionTitle = "Keep this ticket open";
  let instruction = "We'll buzz your phone when your order is ready.";
  if (connection === "snapshot" || connection === "unavailable") {
    instructionTitle = connection === "snapshot" ? "Ticket snapshot" : "Live updates unavailable";
    instruction = "Ask staff to show the QR again for live updates.";
  } else if (connection === "connecting") {
    instructionTitle = "Checking your order";
    instruction = "Keep this ticket open while we check the pickup status.";
  } else if (order.status === "collected") {
    instructionTitle = "Order picked up";
    instruction = "This ticket has been marked collected.";
  }

  return (
    <TicketShell tone={connection === "live" ? order.status : "waiting"}>
      <div className="pickup-ticket-content flex flex-1 flex-col px-6 sm:px-8">
        <TicketHeader status={headerStatus} tone={connection === "connecting" ? undefined : order.status} />
        <h1 aria-label={`Your number ${number}`} className="mx-auto mt-7 grid w-fit max-w-full justify-items-center text-center sm:mt-9">
          <span className="translate-y-5 font-display text-[1.75rem] leading-none font-semibold">Your number</span>
          <span className="translate-y-2 scale-y-[1.6] font-display text-[clamp(7.5rem,42vw,11rem)] leading-[1.38] font-bold tabular-nums [overflow-wrap:anywhere]">{number}</span>
        </h1>
        <div className="flex flex-1 flex-col justify-center pt-3 pb-7">
          <TicketReceipt items={order.items} />
        </div>
      </div>
      <footer className="ticket-seam pickup-ticket-stub grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-4 px-6 pt-5 sm:px-8 sm:pt-6">
        <span aria-hidden="true" className="rotate-180 justify-self-center font-display text-[clamp(2.5rem,13vw,3.75rem)] leading-none font-bold tabular-nums [writing-mode:vertical-rl]">
          {number}
        </span>
        <div className="border-s border-current/20 ps-4">
          <p className="text-base leading-snug font-semibold">{instructionTitle}</p>
          <p className="mt-1 text-sm leading-relaxed">{instruction}</p>
        </div>
      </footer>
    </TicketShell>
  );
}
