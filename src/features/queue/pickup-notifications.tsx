"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { isOrderId } from "./model";
import { readTicketSnapshot } from "./ticket-link";
import { readPickupPushKey, subscribePickupPush } from "./ticket-status";

function isHomeScreenApp() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function OpenPickupLink() {
  const [error, setError] = useState("");

  function openTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = new FormData(event.currentTarget).get("pickupLink");
    let url: URL | undefined;
    try {
      if (typeof link === "string") url = new URL(link.trim());
    } catch {
      // Invalid links show the same message as links for another site.
    }
    const orderId = url?.searchParams.get("order");
    if (!url || url.origin !== window.location.origin || url.pathname !== "/ticket/" ||
        !isOrderId(orderId) || !isOrderId(url.searchParams.get("live")) ||
        !isOrderId(url.searchParams.get("scan")) || !readTicketSnapshot(orderId, url.searchParams.get("preview"))) {
      setError("Paste the pickup link you opened from your order’s QR code.");
      return;
    }
    window.location.assign(url.pathname + url.search);
  }

  return (
    <form onSubmit={openTicket} className="mt-4 grid gap-3">
      <label className="grid gap-2 text-sm font-semibold">
        Pickup link
        <input name="pickupLink" type="url" required autoCapitalize="none" autoComplete="off"
          className="min-h-11 min-w-0 rounded-lg border border-current/30 bg-card px-3 font-normal text-paper-ink" />
      </label>
      {error && <p role="alert" className="text-sm">{error}</p>}
      <Button type="submit">Open pickup ticket</Button>
    </form>
  );
}

type Setup = "hidden" | "unavailable" | { registration: ServiceWorkerRegistration; publicKey: string };

export function PickupNotifications({ orderId, liveId, scanId }: { orderId: string; liveId: string; scanId: string }) {
  const [setup, setSetup] = useState<Setup>("hidden");
  const [sending, setSending] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!window.isSecureContext || !navigator.userAgent.includes("iPhone") || !isHomeScreenApp()) return;
    let active = true;

    async function prepare() {
      const publicKey = await readPickupPushKey();
      if (!active || !publicKey) return;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setSetup("unavailable");
        return;
      }
      await navigator.serviceWorker.register("/ticket/pickup-worker.js");
      const registration = await navigator.serviceWorker.ready;
      if (active) setSetup({ publicKey, registration });
    }

    void prepare().catch(() => { if (active) setSetup("unavailable"); });
    return () => { active = false; };
  }, []);

  async function enable() {
    if (typeof setup === "string" || sending || enabled) return;
    const preview = new URLSearchParams(window.location.search).get("preview");
    if (!preview) return;
    setMessage("");
    setSending(true);
    try {
      const keyBytes = atob(setup.publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=");
      const subscription = await setup.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(keyBytes, (character) => character.charCodeAt(0)),
      });
      await subscribePickupPush(orderId, liveId, scanId, preview, subscription);
      setEnabled(true);
    } catch (error) {
      setMessage(typeof Notification !== "undefined" && Notification.permission === "denied"
        ? "Allow Buzzer notifications in iPhone Settings to use this alert."
        : error instanceof Error && !(error instanceof DOMException)
          ? error.message
          : "Couldn’t enable pickup notifications. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (setup === "hidden") return null;
  return (
    <div className="px-6 pb-3 text-center text-sm leading-relaxed sm:px-8">
      {setup === "unavailable" ? (
        <p>Pickup notifications are unavailable. You can keep this ticket open for the buzzer.</p>
      ) : enabled ? (
        <p role="status">Pickup notifications enabled for this order.</p>
      ) : (
        <button type="button" disabled={sending} className="min-h-11 cursor-pointer font-medium underline disabled:opacity-60" onClick={() => void enable()}>
          {sending ? "Enabling notifications…" : "Enable pickup notifications"}
        </button>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
