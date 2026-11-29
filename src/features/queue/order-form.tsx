"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { readMenu } from "@/features/menu/menu-store";
import { formatPrice, type MenuProduct, type MenuSize } from "@/features/menu/model";
import { isOrderDetails, orderItemLabel, orderLimits, priceSummary, type OrderDetails, type OrderItem, type PickupOrder } from "./model";

type ItemField = { key: number; choice: string; name: string; sizeId: string; quantity: string; saved?: OrderItem };
const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base";

function blankItem(key: number): ItemField {
  return { key, choice: "", name: "", sizeId: "", quantity: "1" };
}

function resolveItem(field: ItemField, product?: MenuProduct, size?: MenuSize): OrderItem | undefined {
  const quantity = Number(field.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > orderLimits.quantity) return;
  if (field.choice === "saved" && field.saved) return { ...field.saved, quantity };
  if (field.choice === "manual" && field.name.trim()) return { name: field.name.trim(), quantity };
  if (product && size) {
    return {
      name: product.name,
      size: size.name,
      quantity,
      menuPrice: { productId: product.id, sizeId: size.id, unitPriceMinor: size.priceMinor },
    };
  }
}

export function OrderForm({ busy, error, order, onSave, onCancel }: {
  busy: boolean;
  error: string;
  order?: PickupOrder;
  onSave: (id: string, details: OrderDetails) => void;
  onCancel?: () => void;
}) {
  const [items, setItems] = useState<ItemField[]>(() => order
    ? order.items.map((item, key) => ({
        ...blankItem(key),
        choice: item.menuPrice ? "saved" : "manual",
        name: item.name,
        quantity: String(item.quantity),
        saved: item.menuPrice ? item : undefined,
      }))
    : [blankItem(0)]);
  const [products, setProducts] = useState<MenuProduct[] | null>(null);
  const [menuUnavailable, setMenuUnavailable] = useState(false);
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [validationError, setValidationError] = useState("");
  const nextKey = useRef(items.length);
  const orderId = useRef<string | null>(order?.id ?? null);

  useEffect(() => {
    let active = true;
    readMenu().then((menu) => {
      if (active) setProducts(menu);
    }).catch(() => {
      if (!active) return;
      setProducts([]);
      setMenuUnavailable(true);
    });
    return () => { active = false; };
  }, []);

  function editItem(key: number, value: Partial<Omit<ItemField, "key" | "saved">>) {
    setValidationError("");
    setItems((oldItems) => oldItems.map((item) => item.key === key ? { ...item, ...value } : item));
  }

  const rows = items.map((field) => {
    const product = products?.find(({ id }) => id === field.choice);
    const size = product?.sizes.find(({ id }) => id === field.sizeId);
    return { field, product, size, item: resolveItem(field, product, size) };
  });
  const resolved = rows.flatMap(({ item }) => item ? [item] : []);
  const { totalMinor, hasPrices } = priceSummary(resolved);
  const hasManualItems = rows.some(({ field }) => field.choice === "manual");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const details = {
      items: resolved,
      notes: notes.trim(),
    };
    if (resolved.length !== items.length || !isOrderDetails(details)) {
      setValidationError("Choose a product and size or enter a custom item name. Use a whole quantity for each item.");
      return;
    }
    setValidationError("");
    orderId.current ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    onSave(orderId.current, details);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-3">
        <legend className="sr-only">Order items</legend>
        {menuUnavailable && <p role="status" className="text-sm text-muted-foreground">Saved products are unavailable. You can enter custom items.</p>}
        {rows.map(({ field: { key, choice, name, quantity, sizeId, saved }, product, item }, index) => {
          const showPicker = Boolean(products?.length || saved);
          const showName = choice === "manual" || !showPicker;
          return (
            <div key={key} className="space-y-2 rounded-xl border border-border p-3" role="group" aria-label={`Item ${index + 1}`}>
              {showPicker && (
                <label className="grid min-w-0 gap-2 text-sm font-medium">
                  Product
                  <select className={fieldClass} required value={choice} onChange={(event) => {
                    const choice = event.target.value;
                    const sizes = products?.find(({ id }) => id === choice)?.sizes;
                    editItem(key, { choice, sizeId: sizes?.length === 1 ? sizes[0].id : "" });
                  }}>
                    <option value="" disabled>Select a product</option>
                    {saved && <option value="saved">Saved item · {orderItemLabel(saved)}</option>}
                    {products?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                    <option value="manual">Custom item</option>
                  </select>
                </label>
              )}
              <div className="flex flex-wrap items-end gap-2">
                {showName && (
                  <label className="grid min-w-28 flex-1 gap-2 text-sm font-medium">
                    Item name
                    <input className={fieldClass} required maxLength={orderLimits.name} value={name} onChange={(event) => editItem(key, { choice: "manual", name: event.target.value })} />
                  </label>
                )}
                {product && (
                  <label className="grid min-w-32 flex-1 gap-2 text-sm font-medium">
                    Size
                    <select className={fieldClass} required value={sizeId} onChange={(event) => editItem(key, { sizeId: event.target.value })}>
                      <option value="" disabled>Select a size</option>
                      {product.sizes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {formatPrice(entry.priceMinor)}</option>)}
                    </select>
                  </label>
                )}
                <label className="grid w-[4.75rem] gap-2 text-sm font-medium">
                  Quantity
                  <input className={`${fieldClass} tabular-nums`} type="number" inputMode="numeric" required min={1} max={orderLimits.quantity} value={quantity} onChange={(event) => editItem(key, { quantity: event.target.value })} />
                </label>
                {items.length > 1 && (
                  <Button type="button" variant="ghost" className="ms-auto size-11 px-0" aria-label={`Remove item ${index + 1}`} onClick={() => setItems((oldItems) => oldItems.filter((entry) => entry.key !== key))}>
                    <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                )}
              </div>
              {item?.menuPrice && (
                <p className="text-sm text-muted-foreground">
                  {formatPrice(item.menuPrice.unitPriceMinor)} each <span className="mx-1">·</span> {formatPrice(item.menuPrice.unitPriceMinor * item.quantity)} for this item
                </p>
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          className="px-3"
          disabled={items.length >= orderLimits.items}
          onClick={() => {
            const key = nextKey.current++;
            setItems((oldItems) => [...oldItems, blankItem(key)]);
          }}
        >
          Add item
        </Button>
      </fieldset>
      <label className="grid gap-2 text-sm font-medium">
        <span>Notes <span className="font-normal text-muted-foreground">(optional)</span></span>
        <textarea className={`${fieldClass} resize-y py-2 leading-6`} rows={2} maxLength={orderLimits.notes} value={notes} disabled={busy} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <div aria-live="polite" className="rounded-lg bg-background px-3 py-2">
        <p className="flex items-center justify-between gap-3 text-sm font-semibold">
          <span>{hasManualItems ? "Menu subtotal" : "Order total"}</span>
          <span className="text-base tabular-nums">{hasPrices ? formatPrice(totalMinor) : "—"}</span>
        </p>
        {hasManualItems && <p className="mt-1 text-sm text-muted-foreground">Custom items have no saved price.</p>}
        {hasPrices && !hasManualItems && resolved.length !== items.length && <p className="mt-1 text-sm text-muted-foreground">Complete each item to see the final total.</p>}
      </div>
      {(validationError || error) && <p role="alert" className="rounded-lg bg-danger-surface p-3 text-sm text-danger">{validationError || error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        {onCancel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>}
        <Button type="submit" disabled={busy}>
          {busy ? (order ? "Saving…" : "Creating…") : order ? "Save changes" : "Create order"}
        </Button>
      </div>
    </form>
  );
}
