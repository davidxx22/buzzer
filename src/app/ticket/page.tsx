import type { Metadata } from "next";
import { Suspense } from "react";
import { PickupTicket, TicketLoading } from "@/features/queue/pickup-ticket";
import "@fontsource/barlow-condensed/latin-700.css";

export const metadata: Metadata = {
  title: "Pickup ticket",
  robots: { index: false, follow: false },
  manifest: "/pickup.webmanifest",
  icons: { apple: "/business-logo.png" },
};

export default function TicketPage() {
  return <Suspense fallback={<TicketLoading />}><PickupTicket /></Suspense>;
}
