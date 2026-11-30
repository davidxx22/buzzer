"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CoffeeShopLogo } from "@/components/brand-marks";
import { Button } from "@/components/ui/button";
import { isOrderId, isPickupOrder, ticketStatuses, type OrderItem, type PickupOrder, type TicketStatus } from "./model";
import { QueueError } from "./queue-feedback";
import { readTicketSnapshot } from "./ticket-link";
import { readTicketStatus, reportPickupTicketOpened } from "./ticket-status";
import { usePickupBuzz } from "./use-pickup-buzz";
import { useQueue } from "./use-queue";

function TicketShell({ children, tone = "waiting" }: { children: ReactNode; tone?: TicketStatus }) {
  return (
    <div className="pickup-ticket-frame mx-auto max-w-lg sm:px-4 sm:py-12">
      <article className="ticket-paper pickup-ticket-paper ticket-edge flex flex-col" data-tone={tone}>
        {children}
      </article>
    </div>
  );
}

function TicketHeader({ lightLogo }: { lightLogo?: boolean }) {
  return (
    <header className="flex items-center gap-2">
      <div className="shrink-0"><CoffeeShopLogo compact light={lightLogo} /></div>
      <p className="text-sm font-semibold">Cafe</p>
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

const waitingTitle = "Keep this ticket open";
const waitingInstruction = "Enable the alert to hear the buzzer when your order is ready.";
const readyTitle = "Your order is ready";
const readyInstruction = "Show this ticket at the pickup counter.";
const pickupButtonClass = "w-full bg-[var(--paper-light-ink)] text-paper-ink hover:bg-paper-cream";
const pickupInstructionClass = "text-sm leading-relaxed";

function TicketMessage({ collected = false }: { collected?: boolean }) {
  return (
    <div className="pickup-ticket-message @container mt-7 flex flex-col items-center justify-center text-center sm:mt-9">
      <h1 className="font-display text-[length:min(6.5rem,25cqi)] leading-[0.9] font-bold">
        <span className="block">{collected ? "Order" : "Your order"}</span>{" "}
        <span className="block">{collected ? "collected" : "is ready."}</span>
      </h1>
      <p className="mt-4 translate-y-1 text-base leading-snug font-semibold sm:text-lg">
        {collected ? "Thank you! Enjoy your order" : "Please pick it up at the counter"}
      </p>
    </div>
  );
}

function TicketNumber({ number }: { number: string }) {
  return (
    <h1 aria-label={`Your number ${number}`} className="mx-auto mt-7 grid w-fit max-w-full justify-items-center text-center sm:mt-9">
      <span className="translate-y-5 font-display text-[1.75rem] leading-none font-semibold">Your number</span>
      <span className="translate-y-2 scale-y-[1.6] font-display text-(length:--pickup-number-size) leading-[1.38] font-bold tabular-nums [overflow-wrap:anywhere]">{number}</span>
    </h1>
  );
}

function TicketStub({ number, title, instruction }: { number: string; title: string; instruction: string }) {
  return (
    <footer className="ticket-seam pickup-ticket-stub grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-4 px-6 pt-5 sm:px-8 sm:pt-6">
      <span aria-hidden="true" className="rotate-180 justify-self-center font-display text-[clamp(2.5rem,13vw,3.75rem)] leading-none font-bold tabular-nums [writing-mode:vertical-rl]">
        {number}
      </span>
      <div role="status" aria-atomic="true" className="border-s border-current/20 ps-4">
        <p className="text-base leading-snug font-semibold">{title}</p>
        <p className={`mt-1 ${pickupInstructionClass}`}>{instruction}</p>
      </div>
    </footer>
  );
}

function TicketAction({ children, confirmation }: { children: ReactNode; confirmation?: string }) {
  return (
    <div className="px-6 pb-5 sm:px-8 sm:pb-6">
      {!confirmation && children}
      <div role="status">
        {confirmation && (
          <p className={`flex min-h-12 items-center justify-center text-center ${pickupInstructionClass}`}>{confirmation}</p>
        )}
      </div>
    </div>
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
  const [outgoingTicket, setOutgoingTicket] = useState<{ status: "waiting" | "ready"; items: OrderItem[] } | null>(null);
  const [onMyWay, setOnMyWay] = useState(false);
  const liveStatus = connection === "live" ? order.status : null;
  const { permission, enableAlert, canVibrate, vibrationOnly, setVibrationOnly } =
    usePickupBuzz(liveStatus, Boolean(scanId), onMyWay);
  const previousTicket = useRef({ status: liveStatus, items: order.items });

  useLayoutEffect(() => {
    const previous = previousTicket.current;
    previousTicket.current = { status: liveStatus, items: order.items };
    if (liveStatus === previous.status) return;

    const from = previous.status;
    const advances = (from === "waiting" && liveStatus === "ready") || (from === "ready" && liveStatus === "collected");
    if (advances && !document.hidden && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      // If the order advances during a tear-off, show the newest ticket immediately.
      setOutgoingTicket((active) => active ? null : { ...previous, status: from });
    } else {
      setOutgoingTicket(null);
    }
  }, [liveStatus, order.items]);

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
  const tone = connection === "live" ? order.status : "waiting";
  const ready = tone === "ready";
  const collected = tone === "collected";
  const outgoingReady = outgoingTicket?.status === "ready";
  let waitingMessage = scanId ? waitingInstruction : "This ticket will update when your order is ready.";
  if (permission === "enabled") {
    waitingMessage = vibrationOnly ? "Set your phone to Vibrate to feel the pickup alert." : "We’ll buzz when your order is ready.";
  }
  if (permission === "unavailable") waitingMessage = "Your browser couldn’t enable the alert. This ticket will still update.";

  const alertButton = (
    <TicketAction confirmation={permission === "enabled" ? "Alert enabled" : undefined}>
      {canVibrate && (
        <fieldset aria-label="Alert mode" className="flex flex-wrap justify-center gap-x-4" disabled={permission === "enabling"}>
          {[
            { label: "Sound + vibration", vibrateOnly: false },
            { label: "Vibration only", vibrateOnly: true },
          ].map(({ label, vibrateOnly }) => (
            <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="pickup-alert-mode"
                className="size-4 accent-paper-ink"
                checked={vibrationOnly === vibrateOnly}
                onChange={() => setVibrationOnly(vibrateOnly)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      <Button
        type="button"
        size="large"
        aria-disabled={permission === "enabling"}
        className={`${pickupButtonClass} aria-disabled:cursor-default aria-disabled:hover:bg-[var(--paper-light-ink)]`}
        onClick={() => void enableAlert()}
      >
        {permission === "enabling" ? "Enabling alert…" : "Enable alert"}
      </Button>
    </TicketAction>
  );

  const readyAction = (
    <TicketAction confirmation={onMyWay ? "On my way" : undefined}>
      <Button type="button" size="large" className={pickupButtonClass} onClick={() => setOnMyWay(true)}>
        I’m coming
      </Button>
    </TicketAction>
  );

  let instructionTitle = waitingTitle;
  let instruction = waitingMessage;
  if (connection === "snapshot" || connection === "unavailable") {
    instructionTitle = connection === "snapshot" ? "Ticket snapshot" : "Live updates unavailable";
    instruction = "Ask staff to show the QR again for live updates.";
  } else if (connection === "connecting") {
    instructionTitle = "Checking your order";
    instruction = "Keep this ticket open while we check the pickup status.";
  } else if (ready) {
    instructionTitle = readyTitle;
    instruction = readyInstruction;
  } else if (collected) {
    instructionTitle = "Pickup complete";
    instruction = "See you next time!";
  }

  return (
    <TicketShell tone={tone}>
      <div className={`flex flex-1 flex-col ${outgoingTicket ? "pickup-ticket-reveal" : ""}`}>
        <div className="pickup-ticket-content flex flex-1 flex-col px-6 sm:px-8">
          <TicketHeader lightLogo={ready} />
          {ready || collected ? (
            <TicketMessage collected={collected} />
          ) : (
            <TicketNumber number={number} />
          )}
          <div className="flex flex-1 flex-col justify-center pt-3 pb-7">
            <TicketReceipt items={order.items} />
          </div>
        </div>
        {scanId && liveStatus === "waiting" && alertButton}
        {scanId && liveStatus === "ready" && readyAction}
        <TicketStub number={number} title={instructionTitle} instruction={instruction} />
      </div>
      {outgoingTicket && (
        <div aria-hidden="true" inert className="ticket-paper pickup-ticket-motion" data-tone={outgoingTicket.status}>
          <div className="pickup-ticket-motion-backdrop" onAnimationEnd={() => setOutgoingTicket(null)} />
          <div className="pickup-ticket-lift ticket-edge flex flex-1 flex-col">
            <div className="pickup-ticket-content flex flex-1 flex-col px-6 sm:px-8">
              <TicketHeader lightLogo={outgoingReady} />
              {outgoingReady ? <TicketMessage /> : <TicketNumber number={number} />}
              <div className="flex flex-1 flex-col justify-center pt-3 pb-7">
                <TicketReceipt items={outgoingTicket.items} />
              </div>
            </div>
            {scanId && (outgoingReady ? readyAction : alertButton)}
          </div>
          <div className="pickup-ticket-stub-fade">
            <TicketStub number={number} title={outgoingReady ? readyTitle : waitingTitle} instruction={outgoingReady ? readyInstruction : waitingMessage} />
          </div>
        </div>
      )}
    </TicketShell>
  );
}
