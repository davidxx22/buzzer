"use client";

import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { readMenu } from "@/features/menu/menu-store";
import { formatPrice, type MenuProduct, type MenuSize } from "@/features/menu/model";
import { ProductThumbnail } from "@/features/menu/product-thumbnail";
import { isOrderDetails, orderLimits, priceSummary, type OrderDetails, type OrderItem, type PickupOrder } from "./model";
import { OrderItemFields, type OrderItemDraft } from "./order-item-fields";

const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base";

function blankItem(key: number): OrderItemDraft {
  return { key, choice: "", name: "", sizeId: "", quantity: "1" };
}

function resolveItem(field: OrderItemDraft, product?: MenuProduct, size?: MenuSize): OrderItem | undefined {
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
  const [items, setItems] = useState<OrderItemDraft[]>(() => order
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
  const [activeItemKey, setActiveItemKey] = useState<number | null>(order ? null : 0);
  const [validationError, setValidationError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const pendingFocus = useRef<number | null>(null);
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

  const focusItem = useCallback((key: number) => {
    const line = form.current?.querySelector<HTMLElement>(`[data-order-line="${key}"]`);
    line?.focus({ preventScroll: true });
    line?.scrollIntoView({ block: "nearest" });
  }, []);

  useEffect(() => {
    if (pendingFocus.current === null) return;
    focusItem(pendingFocus.current);
    pendingFocus.current = null;
  }, [activeItemKey, focusItem, items.length]);

  function openItem(key: number) {
    if (key === activeItemKey) {
      focusItem(key);
      return;
    }
    pendingFocus.current = key;
    setActiveItemKey(key);
  }

  function addItem() {
    const key = nextKey.current++;
    setValidationError("");
    setItems((current) => [...current, blankItem(key)]);
    openItem(key);
  }

  function closeItem(key: number) {
    pendingFocus.current = key;
    setActiveItemKey(null);
  }

  function removeItem(index: number) {
    const remaining = items.filter((_, position) => position !== index);
    setValidationError("");
    setItems(remaining);
    pendingFocus.current = remaining[Math.min(index, remaining.length - 1)].key;
    setActiveItemKey(null);
  }

  function editItem(key: number, value: Partial<Omit<OrderItemDraft, "key" | "saved">>) {
    setValidationError("");
    setItems((oldItems) => oldItems.map((item) => item.key === key ? { ...item, ...value } : item));
  }

  const rows = items.map((field) => {
    const product = products?.find(({ id }) => id === field.choice);
    const size = product?.sizes.find(({ id }) => id === field.sizeId);
    const saved = field.choice === "saved" ? field.saved : undefined;
    const image = saved ? products?.find(({ id }) => id === saved.menuPrice?.productId)?.image : product?.image;
    return { field, product, size, saved, image, item: resolveItem(field, product, size) };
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
      const firstIncomplete = rows.find(({ item }) => !item);
      if (firstIncomplete) openItem(firstIncomplete.field.key);
      return;
    }
    setValidationError("");
    orderId.current ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    onSave(orderId.current, details);
  }

  return (
    <form ref={form} onSubmit={submit} className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
        <fieldset disabled={busy} className="space-y-1">
          <legend className="sr-only">Order items</legend>
          {menuUnavailable && <p role="status" className="mb-2 text-sm text-muted-foreground">Saved products are unavailable. You can enter custom items.</p>}
          {rows.map(({ field, product, size, saved, image, item }, index) => {
            if (field.key === activeItemKey) {
              return (
                <OrderItemFields
                  key={field.key}
                  field={field}
                  index={index}
                  product={product}
                  products={products}
                  image={image}
                  item={item}
                  onEdit={(value) => editItem(field.key, value)}
                  onRemove={items.length > 1 ? () => removeItem(index) : undefined}
                  onDone={() => closeItem(field.key)}
                />
              );
            }

            const name = product?.name ?? saved?.name ?? (field.choice === "manual" ? field.name.trim() || "Custom item" : "Choose a product");
            const sizeName = size?.name ?? saved?.size;
            const summary = item ? [sizeName, `Qty ${item.quantity}`].filter(Boolean).join(" · ") : "Incomplete";
            const price = item?.menuPrice ? formatPrice(item.menuPrice.unitPriceMinor * item.quantity) : "";
            return (
              <button
                type="button"
                key={field.key}
                data-order-line={field.key}
                aria-label={[`Edit item ${index + 1}: ${name}`, summary, price].filter(Boolean).join(", ")}
                className="grid w-full cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg border-b border-border px-2 py-2 text-start transition-colors hover:bg-muted focus-visible:outline-offset-0"
                onClick={() => openItem(field.key)}
              >
                <ProductThumbnail image={image} size="compact" />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">{summary}</span>
                </span>
                <span className="text-sm font-medium tabular-nums">{price}</span>
                <ChevronRight size={18} strokeWidth={1.5} className="text-muted-foreground" aria-hidden="true" />
              </button>
            );
          })}
        </fieldset>
        <label className="grid gap-2 text-sm font-medium">
          <span>Notes <span className="font-normal text-muted-foreground">(optional)</span></span>
          <textarea className={`${fieldClass} resize-y py-2 leading-6`} rows={2} maxLength={orderLimits.notes} value={notes} disabled={busy} onChange={(event) => setNotes(event.target.value)} />
        </label>
      </div>
      <footer className="space-y-2 border-t border-border bg-card px-4 py-3 sm:px-6">
        {(validationError || error) && <p role="alert" className="rounded-lg bg-danger-surface px-2 py-1 text-sm text-danger">{validationError || error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="px-3" disabled={busy || items.length >= orderLimits.items} onClick={addItem}>
            Add item
          </Button>
          <div aria-live="polite" className="me-auto leading-tight">
            <p className="text-xs text-muted-foreground">{hasManualItems ? "Menu subtotal" : "Order total"}</p>
            <p className="text-base font-semibold tabular-nums">{hasPrices ? formatPrice(totalMinor) : "—"}</p>
          </div>
          {onCancel && <Button type="button" variant="ghost" className="px-2" disabled={busy} onClick={onCancel}>Cancel</Button>}
          <Button type="submit" className="ms-auto px-3" disabled={busy}>
            {busy ? (order ? "Saving…" : "Creating…") : order ? "Save changes" : "Create order"}
          </Button>
        </div>
        {hasManualItems && <p className="text-xs text-muted-foreground">Custom items have no saved price.</p>}
        {hasPrices && !hasManualItems && resolved.length !== items.length && <p className="text-xs text-muted-foreground">Complete each item to see the final total.</p>}
      </footer>
    </form>
  );
}
