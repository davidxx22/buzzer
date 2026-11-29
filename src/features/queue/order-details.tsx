import { Button } from "@/components/ui/button";
import { formatPrice } from "@/features/menu/model";
import { formatTicketNumber, orderItemLabel, priceSummary, statusLabels, type QueueTicket } from "./model";
import { OrderTicketHeader } from "./order-ticket-header";

export function OrderDetails({ ticket, error, onEdit }: { ticket: QueueTicket; error: string; onEdit?: () => void }) {
  const { totalMinor, hasPrices, complete } = priceSummary(ticket.items ?? []);
  return (
    <div className="space-y-4">
      <OrderTicketHeader number={formatTicketNumber(ticket)}>
        <p className="font-medium">{statusLabels[ticket.status]}</p>
      </OrderTicketHeader>
      {ticket.items ? (
        <ul aria-label="Order items" className="divide-y divide-border border-b border-border">
          {ticket.items.map((item, index) => (
            <li key={index} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-3 px-3 py-2 text-sm">
              <span className="text-end font-medium text-muted-foreground tabular-nums">{item.quantity} ×</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{orderItemLabel(item)}</span>
              {item.menuPrice && <span className="font-medium tabular-nums">{formatPrice(item.menuPrice.unitPriceMinor * item.quantity)}</span>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">No order items were saved with this ticket.</p>}
      {hasPrices && (
        <p className="flex justify-between gap-3 rounded-lg bg-background px-3 py-2 text-sm font-semibold">
          <span>{complete ? "Order total" : "Menu subtotal"}</span>
          <span className="tabular-nums">{formatPrice(totalMinor)}</span>
        </p>
      )}
      {ticket.notes && (
        <div className="text-sm">
          <h3 className="font-semibold">Notes</h3>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{ticket.notes}</p>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-danger-surface p-3 text-sm text-danger">{error}</p>}
      {onEdit && <div className="flex justify-end"><Button onClick={onEdit}>Edit order</Button></div>}
    </div>
  );
}
